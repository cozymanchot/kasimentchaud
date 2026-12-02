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

Product enquiries go through the contact page; there is no cart or checkout. The contact form opens an email draft in the visitor’s email app; change `data-contact-email` in `contact/index.html` from the example address before using it for real enquiries. The website does not send email itself. The newsletter is not connected to a backend.
