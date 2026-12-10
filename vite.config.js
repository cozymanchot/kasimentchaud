import { globSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "vite";

const pages = globSync("**/*.html", {
  cwd: import.meta.dirname,
  exclude: [
    "node_modules/**",
    "dist/**",
    ".output/**",
    "_pgbackup/**",
    "_pginfo/**",
  ],
});

export default defineConfig({
  appType: "mpa",
  plugins: [
    {
      name: "pinegrow-public-asset-paths",
      transformIndexHtml: {
        order: "pre",
        // Pinegrow serves files from the repository root; Vite serves public/ at /.
        handler: (html) => html.replace(/((?:src|href)=")\/public\//g, "$1/"),
      },
    },
  ],
  server: { host: "0.0.0.0" },
  build: {
    rolldownOptions: {
      input: pages.map((page) => resolve(import.meta.dirname, page)),
    },
  },
});
