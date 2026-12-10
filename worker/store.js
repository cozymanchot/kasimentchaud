export const schema = `CREATE TABLE IF NOT EXISTS contact_submissions (
 id TEXT PRIMARY KEY,
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 email TEXT NOT NULL,
 subject TEXT NOT NULL,
 message TEXT NOT NULL,
 notification_status TEXT NOT NULL DEFAULT 'pending',
 provider_message_id TEXT,
 notification_error TEXT
)`;
const initializations = new WeakMap();
export async function saveSubmission(db, submission) {
  if (!initializations.has(db)) {
    initializations.set(
      db,
      db
        .prepare(schema)
        .run()
        .catch((error) => {
          initializations.delete(db);
          throw error;
        }),
    );
  }
  await initializations.get(db);
  const { id, email, subject, message } = submission;
  const result = await db
    .prepare(
      "INSERT OR IGNORE INTO contact_submissions (id,email,subject,message) VALUES (?,?,?,?)",
    )
    .bind(id, email, subject, message)
    .run();
  if (result.success !== true) throw new Error("Submission was not saved");
  return result.meta.changes > 0;
}
export async function notifySubmission(env, submission) {
  if (!env.CONTACT_EMAIL) return;
  const { id, email, subject, message } = submission;
  let messageId = null;
  let errorCode = null;
  try {
    const result = await env.CONTACT_EMAIL.send({
      to: "cozymanchot@gmail.com",
      from: { email: "contact@cozymanchot.shop", name: "Cozy Manchot" },
      replyTo: email,
      subject: `[Cozy Manchot] ${subject}`,
      text: `Référence / Reference: ${id}\nAdresse de réponse / Reply address: ${email}\n\n${message}`,
    });
    messageId = result?.messageId || null;
    if (!messageId) errorCode = "NO_ACCEPTANCE_ID";
  } catch (error) {
    errorCode =
      typeof error?.code === "string" && /^[A-Z_]{1,80}$/.test(error.code)
        ? error.code
        : "UNKNOWN";
  }
  // An acceptance ID means queued by the service, not delivered to Gmail.
  await env.CONTACT_DB.prepare(
    "UPDATE contact_submissions SET notification_status=?,provider_message_id=?,notification_error=? WHERE id=?",
  )
    .bind(
      messageId ? "email-accepted" : "email-failed",
      messageId,
      errorCode,
      id,
    )
    .run();
}
