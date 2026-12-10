import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import test from "node:test";

const root = new URL("../", import.meta.url);
const files = globSync("**/*.html", {
  cwd: root,
  exclude: ["node_modules/**", "dist/**", "_pgbackup/**", "_pginfo/**"],
});
const pages = files.map((file) => ({
  file,
  html: readFileSync(new URL(file, root), "utf8"),
}));
const stylesheet = readFileSync(new URL("styles.css", root), "utf8");
const profiles = [
  ["Instagram", "https://www.instagram.com/cozy_manchot/"],
  ["LinkedIn", "https://www.linkedin.com/in/cozy-manchot-864ba1448/"],
  ["TikTok", "https://www.tiktok.com/@cozy.manchot"],
];

test("every footer and the contact section use each real social profile once", () => {
  for (const { file, html } of pages) {
    const groups = [
      ...html.matchAll(
        /<div class="(?:social-links|contact-social-links)">([\s\S]*?)<\/div>/g,
      ),
    ];
    assert.equal(groups.length, file === "contact/index.html" ? 2 : 1, file);
    for (const [, group] of groups) {
      assert.equal((group.match(/<a\b/g) ?? []).length, 3, file);
      for (const [name, url] of profiles) {
        assert.equal(
          group.split(`href="${url}"`).length - 1,
          1,
          `${file}: ${name}`,
        );
        assert.ok(group.includes(`>${name}</a>`), file);
      }
    }
  }
});

test("the same new logo is used for site branding and the browser icon on every page", () => {
  for (const { file, html } of pages) {
    assert.ok(
      html.includes(
        'rel="icon" href="/public/logo-transparent.png" type="image/png"',
      ),
      file,
    );
    const logos =
      html.match(
        /<img\b[^>]*class="(?:logo-penguin|footer-penguin|story-penguin|success-penguin|shop-empty-penguin|hero-penguin)"[^>]*>/g,
      ) ?? [];
    assert.ok(logos.length >= 2, file);
    for (const logo of logos)
      assert.ok(logo.includes('src="/public/logo-transparent.png"'), file);
    assert.doesNotMatch(
      html,
      /<svg\b[^>]*class="(?:logo-penguin|footer-penguin|story-penguin|success-penguin|shop-empty-penguin)"/,
    );
  }
});

test("all seven real gallery photos have bilingual descriptions and full-size links", () => {
  const html = pages.find(
    (page) => page.file === "past_pieces/index.html",
  ).html;
  const photos = globSync("public/gallery/*.jpeg", { cwd: root });
  assert.equal(photos.length, 7);
  assert.equal((html.match(/<figure class="gallery-card">/g) ?? []).length, 7);
  assert.equal(
    (html.match(/data-en-title="[^"]+"/g) ?? [])
      .length,
    7,
  );
  assert.doesNotMatch(html, /<figcaption/);
  for (const photo of photos) {
    const url = "/" + photo;
    assert.ok(html.includes(`href="${url}"`), url);
    assert.ok(html.includes(`src="${url}"`), url);
  }
  assert.doesNotMatch(html, /data-product-card|data-price|data-sizes/);
});

test("the latest copy keeps the brand name, gallery link and direct contact behavior intact", () => {
  const home = pages.find((page) => page.file === "index.html").html;
  const contact = pages.find((page) => page.file === "contact/index.html").html;
  assert.match(home, /<h1 class="hero-title">COZY MANCHOT<\/h1>/);
  assert.doesNotMatch(contact, /\[https:\/\/\]|PLAÇER/);
  assert.ok(contact.includes('id="contact-direct"'));
  assert.ok(contact.includes('action="/api/feedback"'));
  assert.ok(contact.includes('data-en="Send feedback"'));
  assert.ok(
    contact.includes('class="contact-email-address">cozymanchot@gmail.com'),
  );
  assert.doesNotMatch(
    contact,
    /type="email"|name="email"|name="subject"|data-enquiry|data-gmail-link|mailto:/,
  );
  for (const page of pages)
    assert.doesNotMatch(page.html, /data-order-link|\/contact\/\?produit=/);
});

function luminance(hex) {
  const rgb = hex
    .match(/[\da-f]{2}/gi)
    .map((value) => parseInt(value, 16) / 255);
  const linear = rgb.map((value) =>
    value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4,
  );
  return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
}
function contrast(a, b) {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (light + 0.05) / (dark + 0.05);
}

test("the pale blue palette retains readable text and distinct input borders", () => {
  const variables = Object.fromEntries(
    [...stylesheet.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(
      ([, key, value]) => [key, value],
    ),
  );
  const color = (key) =>
    variables[key].startsWith("var(")
      ? color(variables[key].slice(4, -1))
      : variables[key];
  for (const [foreground, background] of [
    ["--foreground", "--background"],
    ["--primary-foreground", "--primary"],
    ["--muted-foreground", "--background"],
    ["--accent", "--background"],
  ]) {
    assert.ok(
      contrast(color(foreground), color(background)) >= 4.5,
      foreground,
    );
  }
  assert.ok(contrast(color("--input"), color("--card")) >= 3);
});

test("published source has no unresolved merge markers", () => {
  for (const { file, html } of pages)
    assert.doesNotMatch(html, /^(?:<{7}|={7}|>{7})/m, file);
  assert.doesNotMatch(stylesheet, /^(?:<{7}|={7}|>{7})/m);
});
