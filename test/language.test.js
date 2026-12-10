import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import vm from "node:vm";
import test from "node:test";

const source = readFileSync(new URL("../site.js", import.meta.url), "utf8");
const contactHtml = readFileSync(
  new URL("../contact/index.html", import.meta.url),
  "utf8",
);

function initialize({
  primary = "fr-CA",
  saved = null,
  blocked = false,
  search = "",
  contact = null,
} = {}) {
  const heading = {
    textContent: "Qui sommes-nous",
    dataset: { en: "Who we are" },
  };
  const label = {
    attributes: {
      "aria-label": "Navigation principale",
      "data-en-aria-label": "Main navigation",
    },
    getAttribute(name) {
      return this.attributes[name];
    },
    setAttribute(name, value) {
      this.attributes[name] = value;
    },
  };
  const description = {
    attributes: {
      content: "Réduire le gaspillage textile, un câlin à la fois.",
      "data-en-content": "Reducing textile waste, one hug at a time.",
    },
    getAttribute(name) {
      return this.attributes[name];
    },
    setAttribute(name, value) {
      this.attributes[name] = value;
    },
  };
  const buttons = ["fr", "en"].map((language) => ({
    dataset: { language },
    setAttribute(name, value) {
      this[name] = value;
    },
    addEventListener(_event, callback) {
      this.click = callback;
    },
  }));
  const switcher = { hidden: true };
  const root = { lang: "fr" };
  const storage = {
    getItem() {
      if (blocked) throw new Error("Storage blocked");
      return saved;
    },
    setItem(key, value) {
      if (blocked) throw new Error("Storage blocked");
      this.saved = [key, value];
    },
  };
  if (contact) {
    contact.getAttribute = (name) =>
      contactHtml.match(new RegExp(`${name}="([^"]*)"`))?.[1];
  }
  vm.runInNewContext(source, {
    URLSearchParams,
    window: {
      location: { search },
      navigator: { languages: [primary, "en"] },
      localStorage: storage,
    },
    document: {
      documentElement: root,
      querySelector(selector) {
        return (
          {
            "[data-language-switch]": switcher,
            "[data-contact-form]": contact,
          }[selector] ?? null
        );
      },
      querySelectorAll(selector) {
        return (
          {
            "[data-en]": [heading],
            "[data-en-aria-label]": [label],
            "[data-en-content]": [description],
            "[data-language]": buttons,
          }[selector] ?? []
        );
      },
    },
  });
  return { root, heading, label, description, buttons, switcher, storage };
}

test("French is the default for every browser language", () => {
  for (const primary of ["en", "en-CA", "EN-gb"]) {
    assert.equal(initialize({ primary }).root.lang, "fr");
  }
  for (const primary of ["fr", "fr-CA", "fr-FR", "de-DE", "es", ""]) {
    const page = initialize({ primary });
    assert.equal(page.root.lang, "fr", primary);
    assert.equal(page.heading.textContent, "Qui sommes-nous");
    assert.equal(page.switcher.hidden, false);
  }
});

test("a remembered language wins over browser preferences; invalid values are ignored", () => {
  assert.equal(initialize({ primary: "en-US", saved: "fr" }).root.lang, "fr");
  assert.equal(initialize({ primary: "fr-CA", saved: "en" }).root.lang, "en");
  assert.equal(initialize({ primary: "fr-CA", saved: "es" }).root.lang, "fr");
});

test("switching languages updates text, metadata and accessibility labels and remembers the choice", () => {
  const page = initialize();
  page.buttons[1].click();
  assert.equal(page.root.lang, "en");
  assert.equal(page.heading.textContent, "Who we are");
  assert.equal(page.label.attributes["aria-label"], "Main navigation");
  assert.equal(
    page.description.attributes.content,
    "Reducing textile waste, one hug at a time.",
  );
  assert.equal(page.buttons[1]["aria-pressed"], "true");
  assert.equal(page.buttons[0]["aria-pressed"], "false");
  assert.deepEqual(page.storage.saved, ["cozy-manchot-language", "en"]);
  page.buttons[0].click();
  assert.equal(page.heading.textContent, "Qui sommes-nous");
  assert.equal(page.label.attributes["aria-label"], "Navigation principale");
  assert.equal(
    page.description.attributes.content,
    "Réduire le gaspillage textile, un câlin à la fois.",
  );
});

test("blocking browser storage keeps French default and manual switching available", () => {
  const page = initialize({ primary: "en-CA", blocked: true });
  assert.equal(page.root.lang, "fr");
  page.buttons[1].click();
  assert.equal(page.root.lang, "en");
});

test("Pinegrow and authoring previews keep the editable French source intact", () => {
  for (const search of ["?pgedit=1&pgpvid=1", "?edit"]) {
    const page = initialize({ primary: "en-CA", saved: "en", search });
    assert.equal(page.root.lang, "fr");
    assert.equal(page.heading.textContent, "Qui sommes-nous");
    assert.equal(page.switcher.hidden, false);
    assert.equal(page.buttons[0].disabled, true);
    assert.equal(page.buttons[1].disabled, true);
  }
});

test("generated enquiries follow the chosen language without translating a visitor's written message", () => {
  for (const size of ["L", ""]) {
    const message = { value: "" };
    const contact = {
      querySelector: (selector) =>
        selector === '[name="message"]' ? message : null,
      addEventListener() {},
    };
    const query = new URLSearchParams({ produit: "Le Câlin Caramel" });
    if (size) query.set("taille", size);
    const page = initialize({
      primary: "en-CA",
      saved: "en",
      search: "?" + query,
      contact,
    });
    assert.equal(
      message.value,
      `Hello! I would like to order Le Câlin Caramel${size ? ", size L" : ""}. Is it available?`,
    );
    page.buttons[0].click();
    assert.equal(
      message.value,
      `Bonjour! Je souhaite commander Le Câlin Caramel${size ? ", taille L" : ""}. Est-ce disponible?`,
    );
    message.value =
      "My own message <strong>must stay text</strong> & keep my words.";
    page.buttons[1].click();
    assert.equal(
      message.value,
      "My own message <strong>must stay text</strong> & keep my words.",
    );
  }
});

test("every published page includes both language choices, a French fallback and inline English copy", () => {
  const pages = globSync("**/*.html", {
    cwd: new URL("..", import.meta.url),
    exclude: ["node_modules/**", "dist/**", "_pgbackup/**", "_pginfo/**"],
  });
  assert.equal(pages.length, 7);
  for (const file of pages) {
    const html = readFileSync(new URL("../" + file, import.meta.url), "utf8");
    assert.ok(html.includes('<html lang="fr">'), file);
    assert.equal(
      (html.match(/data-language-switch=""/g) ?? []).length,
      1,
      file,
    );
    for (const language of ["fr", "en"]) {
      assert.equal(
        (html.match(new RegExp(`data-language="${language}"`, "g")) ?? [])
          .length,
        1,
        file,
      );
    }
    assert.ok(html.includes('data-en="'), file);
    assert.ok(html.includes('data-en-aria-label="Main navigation"'), file);
  }
});
