import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import test from "node:test";

const source = readFileSync(new URL("../site.js", import.meta.url), "utf8");
const html = readFileSync(
  new URL("../contact/index.html", import.meta.url),
  "utf8",
);
const copyMarkup = html.match(/<span class="contact-copy-status"[^>]+>/)[0];

function initialize({ writeText, legacy = () => true } = {}) {
  let now = 0;
  let nextTimer = 0;
  const timers = new Map();
  const calls = { clipboard: [], legacy: [], fields: [], restored: 0 };
  let click;
  const button = {
    disabled: false,
    addEventListener(_event, handler) {
      click = handler;
    },
    focus() {
      calls.restored++;
    },
  };
  const status = {
    hidden: true,
    dataset: {},
    textContent: "",
    getAttribute(name) {
      return copyMarkup.match(new RegExp(`${name}="([^"]*)"`))?.[1];
    },
  };
  const feedbackStatus = {
    hidden: false,
    textContent: "Feedback already received",
  };
  const languages = ["fr", "en"].map((language) => ({
    dataset: { language },
    setAttribute() {},
    addEventListener(_event, handler) {
      this.click = handler;
    },
  }));
  vm.runInNewContext(source, {
    URLSearchParams,
    setTimeout(callback, delay) {
      timers.set(++nextTimer, { callback, due: now + delay });
      return nextTimer;
    },
    clearTimeout(id) {
      timers.delete(id);
    },
    navigator: {
      clipboard: writeText && {
        writeText(address) {
          calls.clipboard.push(address);
          return writeText(address);
        },
      },
    },
    window: { location: { search: "" } },
    document: {
      documentElement: { lang: "fr" },
      activeElement: button,
      querySelector: (selector) =>
        ({
          "[data-copy-email]": button,
          "[data-copy-email-status]": status,
          "[data-feedback-status]": feedbackStatus,
        })[selector] ?? null,
      querySelectorAll: (selector) =>
        selector === "[data-language]" ? languages : [],
      createElement(tag) {
        assert.equal(tag, "textarea");
        const field = {
          style: {},
          setAttribute() {},
          select() {
            this.selected = true;
          },
          setSelectionRange(start, end) {
            this.range = [start, end];
          },
          remove() {
            this.removed = true;
          },
        };
        calls.fields.push(field);
        return field;
      },
      body: {
        append(field) {
          field.appended = true;
        },
      },
      execCommand(command) {
        calls.legacy.push(command);
        return legacy();
      },
    },
  });
  return {
    advance(ms) {
      now += ms;
      for (const [id, timer] of timers) {
        if (timer.due <= now) {
          timers.delete(id);
          timer.callback();
        }
      }
    },
    click: () => click(),
    button,
    status,
    feedbackStatus,
    calls,
    languages,
  };
}

const denied = async () => {
  throw new Error("Clipboard denied");
};

test("copy uses Clipboard API first and shows its own success beside the button", async () => {
  const page = initialize({ writeText: async () => {} });
  await page.click();
  assert.deepEqual(page.calls.clipboard, ["cozymanchot@gmail.com"]);
  assert.deepEqual(page.calls.legacy, []);
  assert.equal(page.status.dataset.state, "success");
  assert.equal(page.status.textContent, "Adresse courriel copiée.");
  assert.equal(page.status.hidden, false);
  assert.equal(page.feedbackStatus.textContent, "Feedback already received");
  assert.equal(page.button.disabled, false);
  page.languages[1].click();
  assert.equal(page.status.textContent, "Email address copied.");
  assert.equal(page.calls.clipboard.length, 1);
});

test("copy confirmation expires five seconds after the latest copy without hiding errors", async () => {
  let fail = false;
  const page = initialize({
    writeText: async () => {
      if (fail) throw new Error("denied");
    },
    legacy: () => false,
  });
  await page.click();
  page.advance(4999);
  assert.equal(page.status.hidden, false);
  await page.click();
  page.advance(1);
  assert.equal(page.status.hidden, false);
  page.advance(4999);
  assert.equal(page.status.hidden, true);
  assert.equal(page.status.textContent, "");
  page.languages[1].click();
  assert.equal(page.status.textContent, "");
  assert.equal(page.feedbackStatus.textContent, "Feedback already received");
  await page.click();
  fail = true;
  await page.click();
  page.advance(5000);
  assert.equal(page.status.hidden, false);
  assert.equal(page.status.dataset.state, "error");
});

test("denied or unavailable Clipboard API falls back to selected text and legacy copy", async () => {
  for (const writeText of [denied, undefined]) {
    const page = initialize({ writeText });
    await page.click();
    assert.deepEqual(page.calls.legacy, ["copy"]);
    assert.equal(page.status.dataset.state, "success");
    const field = page.calls.fields[0];
    assert.equal(field.value, "cozymanchot@gmail.com");
    assert.equal(field.selected, true);
    assert.equal(field.readOnly, true);
    assert.deepEqual(field.range, [0, field.value.length]);
    assert.equal(field.removed, true);
    assert.equal(page.calls.restored, 1);
  }
});

test("when both methods fail the inline error gives manual-copy instructions", async () => {
  for (const legacy of [
    () => false,
    () => {
      throw new Error("Copy unsupported");
    },
  ]) {
    const page = initialize({ writeText: denied, legacy });
    await page.click();
    assert.equal(page.status.dataset.state, "error");
    assert.match(page.status.textContent, /Impossible de copier.*manuellement/);
    assert.equal(page.calls.fields[0].removed, true);
    assert.equal(page.button.disabled, false);
    assert.equal(page.feedbackStatus.textContent, "Feedback already received");
    page.languages[1].click();
    assert.match(page.status.textContent, /Can't copy.*select.*manually/);
  }
});

test("repeated clicks are ignored while the browser copy request is pending", async () => {
  let resolve;
  const page = initialize({
    writeText: () =>
      new Promise((done) => {
        resolve = done;
      }),
  });
  const pending = page.click();
  assert.equal(page.button.disabled, true);
  await page.click();
  assert.equal(page.calls.clipboard.length, 1);
  resolve();
  await pending;
  assert.equal(page.button.disabled, false);
  assert.equal(page.status.dataset.state, "success");
});
