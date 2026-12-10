# Cozy Manchot


## Local development

Use Node.js 22.17+ and Bun.

```sh
bun install --frozen-lockfile
bun run dev
bun run check
bun run test
bun run build
bun run preview
```

Vite is only the local preview and build tool. The output is static HTML, CSS, and JavaScript. Deploy the whole `dist` directory to a static host with directory index URLs and a custom `404.html` page.

## Public hosting with Cloudflare Pages

In Cloudflare, open **Workers & Pages → Create application → Continue to Pages**, then import the GitHub repository `cozymanchot/kasimentchaud`. Use these build settings:

- Production branch: `main`
- Framework preset: `None` (plain Vite, no React)
- Root directory: leave blank (repository root)
- Build command: `bun install --frozen-lockfile && bun run build`
- Build output directory: `dist`

After the first deployment works at its `pages.dev` address, open the project's **Custom domains → Set up a custom domain** and add `cozymanchot.shop`, then `www.cozymanchot.shop`. With the domain active in the same Cloudflare account, Pages creates the DNS records. Associate each domain through Pages before adding any manual DNS record. Do not point the domain at localhost or a home-computer IP address.

Cloudflare serves the deployed files, so the editing computer can be off. Future pushes to `main` rebuild the public site automatically. See the official [Git integration](https://developers.cloudflare.com/pages/get-started/git-integration/) and [custom domain](https://developers.cloudflare.com/pages/configuration/custom-domains/) guides.

Product enquiries go through the contact page; there is no cart or checkout. The contact form opens an email draft in the visitor’s email app; the recipient is configured in `data-contact-email` in `contact/index.html`. The website does not send email itself. The newsletter is not connected to a backend.
