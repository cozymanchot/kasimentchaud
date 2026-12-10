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

The live site uses the Cloudflare Worker `kasimentchaud` at `cozymanchot.shop` and `www.cozymanchot.shop`, connected to `cozymanchot/kasimentchaud` on GitHub. Production branch: `main`; root: repository root; build: `bun install --frozen-lockfile && bun run build`; deploy: `npx wrangler deploy`. `wrangler.jsonc` defines the static `dist` assets and the `/api/contact` handler. An editing computer does not need to stay on.

## Contact submissions

The intended recipient is `cozymanchot@gmail.com`. The website accepts messages through its own Worker rather than relying on a configured desktop email app. It requires a reply email, subject and message, validates lengths, rejects cross-origin submissions and header injection, and rate-limits submissions. A private D1 record is written before confirming receipt. Submitted text is not rendered as HTML or written to Worker logs.

See `worker/store.js` for the private inbox schema. Read submissions in **Cloudflare → Storage & databases → D1 → cozy-manchot-contact → Studio**, using:

```sql
SELECT id, created_at, email, subject, message, notification_status, provider_message_id
FROM contact_submissions ORDER BY created_at DESC;
```

No public endpoint exposes saved submissions. Delete handled messages through D1 when no longer needed. The database intentionally retains submissions if email notification fails; `notification_status` never labels a provider-accepted message as delivered.

Email notification remains disabled until the owner of `cozymanchot@gmail.com` verifies it as a Cloudflare destination address. The form's receipt means the submission was saved, not that Gmail received it. Visitors also have a Gmail compose link (prefilled with their message), a visible email address and a copy button.

To enable direct email notifications later:

1. In Cloudflare **Compute → Email Service → Email Sending**, onboard `cozymanchot.shop` and review the SPF/DKIM/bounce DNS records. This is outbound sending, not Email Routing forwarding. Do not replace existing mail-provider records blindly.
2. In **Email Routing → Destination addresses**, add `cozymanchot@gmail.com`; its owner must open Cloudflare's verification email.
3. Add a `send_email` binding named `CONTACT_EMAIL`, restricted with `destination_address: "cozymanchot@gmail.com"`, to `wrangler.jsonc` and redeploy. Use the existing code's sender `contact@cozymanchot.shop` and visitor email only as Reply-To.
4. Submit an identifiable test. Match `provider_message_id` against **Email Sending → Activity log**. `Sent` means queued; require `Delivered` and inspect Gmail's SMTP `250` response. Check the actual inbox/spam folder with its owner; a provider acceptance ID alone is not evidence of inbox placement. For failure inspect the SMTP response/bounce reason, including IP reputation errors.

Cloudflare docs: [sending bindings](https://developers.cloudflare.com/email-service/configuration/send-bindings/), [destination verification](https://developers.cloudflare.com/email-service/configuration/destination-addresses/), [delivery statuses](https://developers.cloudflare.com/email-service/observability/logs/).

## Logo assets

`public/logo.jpeg` is the untouched original. `public/logo-cropped.png` is a tight crop; `public/logo-transparent.png` removes the paper background using deterministic pixel matting and is used throughout the site. Neither derivative uses generative AI. Both contain pixel data only, without inherited metadata. Reproduce with Pillow: `python tools/prepare-logo.py`.
