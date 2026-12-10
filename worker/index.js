import { saveSubmission, notifySubmission } from "./store.js";
const recipient = "cozymanchot@gmail.com";
const maxBytes = 32768;

function reply(request, status, data) {
  const headers = {
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  };
  if (status === 429) headers["Retry-After"] = "60";
  if (request.headers.get("Accept")?.includes("application/json")) {
    return Response.json(data, { status, headers });
  }
  // Native form submissions still work when JavaScript is unavailable.
  headers["Content-Type"] = "text/plain; charset=utf-8";
  return new Response(
    data.ok
      ? "Message reçu / Message received. Merci!"
      : `Envoi non confirmé / Sending not confirmed. Contact : ${recipient}`,
    { status, headers },
  );
}

async function readForm(request) {
  if (Number(request.headers.get("Content-Length")) > maxBytes) return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return new Response(new Blob(chunks), {
    headers: { "Content-Type": request.headers.get("Content-Type") },
  }).formData();
}

export default {
  async fetch(request, env, context) {
    const url = new URL(request.url);
    if (url.pathname !== "/api/contact") return env.ASSETS.fetch(request);
    if (request.method !== "POST") {
      return new Response("Method not allowed", {
        status: 405,
        headers: { Allow: "POST" },
      });
    }
    // Only this site's forms may submit; recipients and sender are fixed server-side.
    const origin = request.headers.get("Origin");
    if (
      origin !== url.origin ||
      request.headers.get("Sec-Fetch-Site") === "cross-site"
    ) {
      return reply(request, 403, { ok: false });
    }
    if (
      !/^(multipart\/form-data|application\/x-www-form-urlencoded)(?:;|$)/i.test(
        request.headers.get("Content-Type") || "",
      )
    ) {
      return reply(request, 415, { ok: false });
    }
    let form;
    try {
      form = await readForm(request);
    } catch {
      return reply(request, 400, { ok: false });
    }
    if (!form) return reply(request, 413, { ok: false });
    const field = (name) =>
      typeof form.get(name) === "string" ? form.get(name).trim() : "";
    const email = field("email");
    const subject = field("subject");
    const message = field("message");
    if (
      field("website") ||
      !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email) ||
      email.length > 254 ||
      /[\r\n]/.test(email) ||
      !subject ||
      subject.length > 160 ||
      /[\r\n]/.test(subject) ||
      !message ||
      message.length > 5000
    ) {
      return reply(request, 400, { ok: false });
    }
    if (!env.CONTACT_DB || !env.CONTACT_LIMITER)
      return reply(request, 503, { ok: false });
    try {
      const { success } = await env.CONTACT_LIMITER.limit({
        key: `contact:${request.headers.get("CF-Connecting-IP") || "unknown"}`,
      });
      if (!success) return reply(request, 429, { ok: false });
      const suppliedId = field("request_id");
      const id = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(
        suppliedId,
      )
        ? suppliedId
        : crypto.randomUUID();
      const submission = { id, email, subject, message };
      const created = await saveSubmission(env.CONTACT_DB, submission);
      if (created) {
        const notification = notifySubmission(env, submission).catch(() =>
          console.error("Contact notification status update failed"),
        );
        if (context?.waitUntil) context.waitUntil(notification);
        else await notification;
      }
      return reply(request, 202, { ok: true, receiptId: id });
    } catch (error) {
      // Never log message content, email addresses, or provider error messages.
      console.error(
        "Contact storage failed",
        typeof error?.code === "string" ? error.code : "UNKNOWN",
      );
      return reply(request, 503, { ok: false });
    }
  },
};
