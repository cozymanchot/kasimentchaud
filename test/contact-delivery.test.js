import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { DatabaseSync } from "node:sqlite";
import worker from "../worker/index.js";

const url = "https://cozymanchot.shop/api/feedback";
function request(fields = {}, options = {}) {
  return new Request(url, {
    method: "POST",
    headers: {
      Origin: "https://cozymanchot.shop",
      Accept: "application/json",
      "CF-Connecting-IP": "192.0.2.1",
      ...options.headers,
    },
    body: new URLSearchParams({
      message: "Bonjour <script>test</script>\nMerci!",
      ...fields,
    }),
  });
}
function environment(overrides = {}) {
  const messages = [];
  const database = new DatabaseSync(":memory:");
  const CONTACT_DB = {
    prepare(sql) {
      let values = [];
      return {
        bind(...params) {
          values = params;
          return this;
        },
        async run() {
          const result = database.prepare(sql).run(...values);
          return { success: true, meta: { changes: Number(result.changes) } };
        },
      };
    },
  };
  return {
    messages,
    database,
    CONTACT_DB,
    CONTACT_EMAIL: {
      async send(message) {
        messages.push(message);
        return { messageId: "accepted-123" };
      },
    },
    CONTACT_LIMITER: {
      async limit() {
        return { success: true };
      },
    },
    ...overrides,
  };
}

test("one-way feedback sends only to Cozy Manchot and never stores or forwards supplied identity fields", async () => {
  const env = environment();
  const response = await worker.fetch(
    request({
      to: "attacker@example.com",
      from: "attacker@example.com",
      email: "visitor@example.com",
      replyTo: "visitor@example.com",
    }),
    env,
  );
  assert.equal(response.status, 202);
  const { receiptId } = await response.json();
  const stored = env.database
    .prepare("SELECT * FROM feedback_submissions WHERE id=?")
    .get(receiptId);
  assert.equal(stored.email, undefined);
  assert.equal(stored.ip, undefined);
  assert.ok(!JSON.stringify(stored).includes("visitor@example.com"));
  assert.equal(stored.notification_status, "email-accepted");
  assert.equal(stored.provider_message_id, "accepted-123");
  assert.equal(env.messages[0].to, "cozymanchot@gmail.com");
  assert.equal(env.messages[0].from.email, "noreply@cozymanchot.shop");
  assert.equal(env.messages[0].replyTo, undefined);
  assert.ok(!JSON.stringify(env.messages[0]).includes("visitor@example.com"));
  assert.equal(env.messages[0].subject, "Commentaires du site — Cozy Manchot");
  assert.ok(env.messages[0].text.includes("<script>test</script>"));
  assert.equal(env.messages[0].html, undefined);
});
test("Worker rejects cross-origin submissions, header injection, bots and oversized fields", async () => {
  for (const req of [
    request({}, { headers: { Origin: "https://attacker.example" } }),
    request({ website: "https://spam.example" }),
    request({ message: "x".repeat(5001) }),
  ]) {
    const env = environment();
    const response = await worker.fetch(req, env);
    assert.ok(response.status >= 400);
    assert.equal(env.messages.length, 0);
  }
  const env = environment();
  const response = await worker.fetch(
    new Request(url, {
      method: "POST",
      headers: {
        Origin: "https://cozymanchot.shop",
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: "message=" + "x".repeat(33000),
    }),
    env,
  );
  assert.equal(response.status, 413);
  assert.equal(env.messages.length, 0);
});
test("Worker rejects unsupported methods and content types and serves ordinary static pages", async () => {
  assert.equal((await worker.fetch(new Request(url), {})).status, 405);
  assert.equal(
    (
      await worker.fetch(
        new Request(url, {
          method: "POST",
          headers: {
            Origin: "https://cozymanchot.shop",
            "Content-Type": "application/json",
          },
          body: "{}",
        }),
        {},
      )
    ).status,
    415,
  );
  const response = await worker.fetch(
    new Request("https://cozymanchot.shop/contact/"),
    { ASSETS: { fetch: () => new Response("static page") } },
  );
  assert.equal(await response.text(), "static page");
});
test("message receipt survives missing email configuration and provider rejection without claiming delivery", async () => {
  for (const CONTACT_EMAIL of [
    undefined,
    {
      async send() {
        return {};
      },
    },
    {
      async send() {
        throw Object.assign(new Error("private provider detail"), {
          code: "E_DELIVERY_FAILED",
        });
      },
    },
  ]) {
    const env = environment({ CONTACT_EMAIL });
    const response = await worker.fetch(request(), env);
    assert.equal(response.status, 202);
    const { receiptId } = await response.json();
    const row = env.database
      .prepare("SELECT * FROM feedback_submissions WHERE id=?")
      .get(receiptId);
    assert.ok(row.message.includes("Bonjour"));
    assert.equal(row.provider_message_id, null);
    assert.equal(
      row.notification_status,
      CONTACT_EMAIL ? "email-failed" : "pending",
    );
  }
});
test("rate limiting refuses mail without sending and provides retry timing", async () => {
  const env = environment({
    CONTACT_LIMITER: {
      async limit() {
        return { success: false };
      },
    },
  });
  const response = await worker.fetch(request(), env);
  assert.equal(response.status, 429);
  assert.equal(response.headers.get("Retry-After"), "60");
  assert.equal(env.messages.length, 0);
});
test("native forms without JavaScript receive a real success or failure response", async () => {
  const env = environment();
  const req = request({}, { headers: { Accept: "text/html" } });
  const response = await worker.fetch(req, env);
  assert.equal(response.status, 202);
  assert.match(await response.text(), /Commentaires reçus/);
});

function initializeContact(fetchImpl) {
  const fields = {
    subject: { value: "Café & couverture" },
    message: { value: "Ma question & mes mots" },
    language: { value: "fr" },
  };
  const button = { disabled: false };
  const attrs = {};
  const status = { hidden: true, getAttribute: (key) => key };
  const listeners = {};
  const form = {
    action: url,
    hidden: false,
    querySelector: (selector) =>
      selector === '[type="submit"]'
        ? button
        : (fields[selector.match(/name="([^"]+)"/)?.[1]] ?? null),
    getAttribute: () => null,
    setAttribute: (key, value) => {
      attrs[key] = value;
    },
    reportValidity: () => true,
    addEventListener: (type, handler) => {
      listeners[type] = handler;
    },
  };
  vm.runInNewContext(
    readFileSync(new URL("../site.js", import.meta.url), "utf8"),
    {
      URLSearchParams,
      AbortController,
      setTimeout,
      clearTimeout,
      fetch: fetchImpl,
      FormData: class {},
      window: { location: { search: "" } },
      document: {
        documentElement: { lang: "fr" },
        querySelector: (selector) =>
          ({
            "[data-feedback-form]": form,
            "[data-feedback-status]": status,
          })[selector] ?? null,
        querySelectorAll: () => [],
      },
    },
  );
  return { fields, button, attrs, status, form, listeners };
}
test("form shows pending status, prevents duplicate sends and only confirms a successful server response", async () => {
  let resolve,
    calls = 0;
  const pending = new Promise((r) => {
    resolve = r;
  });
  const page = initializeContact(() => {
    calls++;
    return pending;
  });
  const event = { preventDefault() {} };
  const submission = page.listeners.submit(event);
  assert.equal(page.button.disabled, true);
  assert.equal(page.status.textContent, "data-sending-fr");
  assert.equal(page.form.hidden, false);
  await page.listeners.submit(event);
  assert.equal(calls, 1);
  resolve(Response.json({ ok: true, receiptId: "received-123" }));
  await submission;
  assert.equal(page.form.hidden, true);
  assert.equal(page.status.textContent, "data-success-fr");
  assert.equal(page.button.disabled, false);
  assert.equal(page.fields.message.value, "Ma question & mes mots");
});
test("form preserves the message for network errors, invalid success responses and rate limits", async () => {
  for (const fetchImpl of [
    async () => {
      throw new Error("offline");
    },
    async () => new Response("<html>not an API</html>"),
    async () => Response.json({ ok: true }),
    async () => Response.json({ ok: false }, { status: 429 }),
  ]) {
    const page = initializeContact(fetchImpl);
    await page.listeners.submit({ preventDefault() {} });
    assert.equal(page.form.hidden, false);
    assert.equal(page.button.disabled, false);
    assert.match(page.status.textContent, /data-(error|limited)-fr/);
    assert.equal(page.fields.message.value, "Ma question & mes mots");
  }
});

test("storage failure never claims receipt and does not send email", async () => {
  const env = environment({
    CONTACT_DB: {
      prepare() {
        return {
          async run() {
            throw new Error("Storage unavailable");
          },
        };
      },
    },
  });
  const response = await worker.fetch(request(), env);
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { ok: false });
  assert.equal(env.messages.length, 0);
});
test("retries with the same request ID save and notify only once", async () => {
  const env = environment();
  const id = crypto.randomUUID();
  const first = await worker.fetch(request({ request_id: id }), env);
  const second = await worker.fetch(request({ request_id: id }), env);
  assert.equal((await first.json()).receiptId, id);
  assert.equal((await second.json()).receiptId, id);
  assert.equal(env.messages.length, 1);
  assert.equal(
    env.database
      .prepare("SELECT count(*) AS total FROM feedback_submissions")
      .get().total,
    1,
  );
});

test("the retired order/contact endpoint refuses cached forms without storing their email", async () => {
  const env = environment();
  const old = request({ email: "visitor@example.com" });
  const response = await worker.fetch(
    new Request("https://cozymanchot.shop/api/contact", old),
    env,
  );
  assert.equal(response.status, 410);
  assert.equal(env.messages.length, 0);
  assert.equal(
    env.database
      .prepare("SELECT count(*) AS total FROM sqlite_master WHERE type='table'")
      .get().total,
    0,
  );
});

test("feedback title is fixed on the server even when the browser submits a forged title", async () => {
  const env = environment();
  const response = await worker.fetch(
    request({
      subject: "Hacked subject\r\nBcc: attacker@example.com",
      title: "Forged title",
    }),
    env,
  );
  assert.equal(response.status, 202);
  const { receiptId } = await response.json();
  assert.equal(
    env.database
      .prepare("SELECT subject FROM feedback_submissions WHERE id=?")
      .get(receiptId).subject,
    "Commentaires du site — Cozy Manchot",
  );
  assert.equal(env.messages[0].subject, "Commentaires du site — Cozy Manchot");
  assert.equal(env.messages[0].replyTo, undefined);
});
