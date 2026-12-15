# Cozy Manchot

## Local development

Use Node.js 22.17+ and Bun.

```sh
bun install --frozen-lockfile
bun run dev
bun run check
bun run test
bun run build
```

Vite previews and builds the ordinary HTML, CSS and JavaScript pages. French is the default regardless of browser language. Only a visitor's explicit FR / EN selection is remembered.

## Public hosting

The live site uses the Cloudflare Worker `kasimentchaud` at `cozymanchot.shop` and `www.cozymanchot.shop`, connected to `cozymanchot/kasimentchaud` on GitHub. Production branch: `main`; root: repository root; build: `bun install --frozen-lockfile && bun run build`; deploy: `npx wrangler deploy`. `wrangler.jsonc` defines the static `dist` assets and the `/api/feedback` handler. An editing computer does not need to stay on.

## One-way feedback and direct contact

The website form is only for feedback. It has one editable message field, with no visitor email/name field, account or reply address. The title is fixed server-side to `Commentaires du site — Cozy Manchot`; any subject/title injected through browser HTML or JavaScript is ignored. `/api/feedback` ignores injected identity/recipient fields and stores only the feedback, a random receipt ID, time and notification status. Visitor IP addresses are used transiently for rate limiting, not stored in the inbox or added to notifications. Visitors can still choose to include personal information in the message text themselves; the website does not infer or add their identity.

Orders and conversations happen outside the form. The contact page displays `cozymanchot@gmail.com` and a copy button so visitors can write independently from their own mail app. Product links point to that direct-contact section. Legacy order query parameters never prefill feedback, and the old `/api/contact` endpoint is retired.

The Worker validates lengths, rejects cross-origin submissions/header injection, rate-limits requests and saves feedback in private D1 before confirming receipt. Submitted text is not rendered as HTML or written to Worker logs. Feedback is read in **Cloudflare → Storage & databases → D1 → cozy-manchot-contact → Studio → feedback_submissions**:

```sql
SELECT id, created_at, subject, message, notification_status, provider_message_id
FROM feedback_submissions ORDER BY created_at DESC;
```

The feedback table has no email, name or IP column. The earlier `contact_submissions` table is historical and is not used or copied into the feedback flow. No public endpoint exposes either inbox. The durable saved copy remains available if a notification is rejected.

Feedback notifications go only to `cozymanchot@gmail.com`, from `noreply@cozymanchot.shop`. They contain no visitor `Reply-To`, sender address or automatic response. A provider acceptance ID means queued, not delivered. Check **Email Sending → Activity log** for `Delivered` with Gmail's SMTP `250` response and check the inbox/spam folder with its owner. For failure, inspect the SMTP response/bounce reason, including IP reputation errors.

Cloudflare email prerequisites:

1. Onboard `cozymanchot.shop` under **Compute → Email Service → Email Sending**, reviewing its SPF/DKIM/bounce DNS records.
2. Verify `cozymanchot@gmail.com` under **Email Routing → Destination addresses** using the email sent to that inbox.
3. Configure `CONTACT_EMAIL` as a `send_email` binding restricted to `destination_address: "cozymanchot@gmail.com"` and redeploy. Notifications remain disabled until this binding is configured; saved feedback works independently.

Cloudflare docs: [sending bindings](https://developers.cloudflare.com/email-service/configuration/send-bindings/), [destination verification](https://developers.cloudflare.com/email-service/configuration/destination-addresses/), [delivery statuses](https://developers.cloudflare.com/email-service/observability/logs/).

## Logo assets

`public/logo.jpeg` is the untouched original. `public/logo-cropped.png` is a tight crop; `public/logo-transparent.png` removes the paper background using deterministic pixel matting and is used throughout the site. Neither derivative uses generative AI. Both contain pixel data only, without inherited metadata. Reproduce with Pillow: `python tools/prepare-logo.py`.

## Search discovery

See [SEO.md](SEO.md) for the metadata, structured data, image sitemap, Search Console setup and French/English topic brainstorm. Keep structured data factual and the sitemap aligned with public navigation pages.
