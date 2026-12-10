// Shared behavior only. All page content and markup live in the HTML files.
const editing = new URLSearchParams(window.location.search).has("edit");
const visualEditing =
  editing || new URLSearchParams(window.location.search).has("pgedit");
const languagePreferenceKey = "cozy-manchot-language";
const languageUpdates = [];
const languageButtons = document.querySelectorAll("[data-language]");
const translations = Array.from(
  document.querySelectorAll("[data-en]"),
  (element) => ({
    element,
    french: element.textContent,
    english: element.dataset.en,
  }),
);
const translatedAttributes = [];
for (const attribute of [
  "aria-label",
  "alt",
  "placeholder",
  "title",
  "content",
]) {
  for (const element of document.querySelectorAll(`[data-en-${attribute}]`)) {
    translatedAttributes.push({
      element,
      attribute,
      french: element.getAttribute(attribute),
      english: element.getAttribute(`data-en-${attribute}`),
    });
  }
}

// French is the editable HTML source. English translations stay beside it in data-en.
// Keep the source language in Pinegrow so saving a preview cannot overwrite that source.
let language = "fr";
if (!visualEditing) {
  try {
    const saved = window.localStorage.getItem(languagePreferenceKey);
    if (saved === "fr" || saved === "en") language = saved;
  } catch {
    // Browser privacy settings may block storage; the switch still works on this page.
  }
}

function setLanguage(nextLanguage) {
  language = nextLanguage;
  document.documentElement.lang = language;
  for (const { element, french, english } of translations) {
    element.textContent = language === "en" ? english : french;
  }
  for (const { element, attribute, french, english } of translatedAttributes) {
    element.setAttribute(attribute, language === "en" ? english : french);
  }
  for (const button of languageButtons) {
    button.setAttribute(
      "aria-pressed",
      String(button.dataset.language === language),
    );
  }
  for (const update of languageUpdates) update();
}

setLanguage(language);
const languageSwitch = document.querySelector("[data-language-switch]");
if (languageSwitch) languageSwitch.hidden = false;
for (const button of languageButtons) button.disabled = visualEditing;
if (!visualEditing) {
  for (const button of languageButtons) {
    button.addEventListener("click", () => {
      const selected = button.dataset.language;
      if (selected !== "en" && selected !== "fr") return;
      setLanguage(selected);
      try {
        window.localStorage.setItem(languagePreferenceKey, selected);
      } catch {
        // Keep the current selection even when storage is unavailable.
      }
    });
  }
}

for (const year of document.querySelectorAll("[data-year]")) {
  year.textContent = String(new Date().getFullYear());
}

const menuButton = document.querySelector("[data-menu-toggle]");
const mobileNavigation = document.querySelector("#mobile-navigation");
menuButton?.addEventListener("click", () => {
  mobileNavigation.hidden = !mobileNavigation.hidden;
  menuButton.setAttribute("aria-expanded", String(!mobileNavigation.hidden));
});

const newsletterForm = document.querySelector("[data-newsletter-form]");
newsletterForm?.addEventListener("submit", (event) => {
  event.preventDefault();
  newsletterForm.hidden = true;
  document.querySelector("[data-newsletter-success]").hidden = false;
});

const contactForm = document.querySelector("[data-contact-form]");
const contactStatus = document.querySelector("[data-contact-status]");
const gmailLink = document.querySelector("[data-gmail-link]");
const contactRequestId = contactForm?.querySelector('[name="request_id"]');
const contactLanguage = contactForm?.querySelector('[name="language"]');
let contactState = "";
function updateContactLanguage() {
  if (contactLanguage) contactLanguage.value = language;
  if (contactStatus && contactState) {
    contactStatus.textContent = contactStatus.getAttribute(
      `data-${contactState}-${language}`,
    );
  }
}
languageUpdates.push(updateContactLanguage);
updateContactLanguage();
function updateGmailLink() {
  if (!gmailLink || !contactForm) return;
  const subject = contactForm.querySelector('[name="subject"]')?.value || "";
  const body = contactForm.querySelector('[name="message"]')?.value || "";
  gmailLink.href = `https://mail.google.com/mail/?${new URLSearchParams({
    view: "cm",
    fs: "1",
    to: "cozymanchot@gmail.com",
    su: subject,
    body,
  })}`;
}
contactForm?.addEventListener("input", () => {
  if (contactRequestId) contactRequestId.value = "";
  updateGmailLink();
});
const enquiry = new URLSearchParams(window.location.search);
const message = contactForm?.querySelector('[name="message"]');
let generatedMessage = "";
function updateEnquiryLanguage() {
  if (!message || !enquiry.get("produit")) return;
  if (message.value && message.value !== generatedMessage) return;
  const size = enquiry.get("taille");
  const template = contactForm.getAttribute(
    `data-enquiry-${size ? "size-" : ""}template-${language}`,
  );
  generatedMessage = template.replace(/\{(product|size)\}/g, (_match, field) =>
    field === "product" ? enquiry.get("produit") : size,
  );
  message.value = generatedMessage;
  updateGmailLink();
}
languageUpdates.push(updateEnquiryLanguage);
updateEnquiryLanguage();
updateGmailLink();
let contactSubmitting = false;
contactForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (visualEditing || contactSubmitting || !contactForm.reportValidity())
    return;
  if (contactRequestId && !contactRequestId.value)
    contactRequestId.value = crypto.randomUUID();
  contactSubmitting = true;
  const button = contactForm.querySelector('[type="submit"]');
  button.disabled = true;
  contactForm.setAttribute("aria-busy", "true");
  contactState = "sending";
  contactStatus.hidden = false;
  updateContactLanguage();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch(contactForm.action, {
      method: "POST",
      body: new FormData(contactForm),
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    const result = await response.json();
    if (!response.ok || result.ok !== true || !result.receiptId) {
      contactState = response.status === 429 ? "limited" : "error";
      return;
    }
    contactState = "success";
    contactForm.hidden = true;
  } catch {
    contactState = "error";
  } finally {
    clearTimeout(timeout);
    contactSubmitting = false;
    button.disabled = false;
    contactForm.setAttribute("aria-busy", "false");
    updateContactLanguage();
  }
});
document
  .querySelector("[data-copy-email]")
  ?.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText("cozymanchot@gmail.com");
      contactState = "copied";
    } catch {
      contactState = "copy-error";
    }
    if (contactStatus) {
      contactStatus.hidden = false;
      updateContactLanguage();
    }
  });

const shop = document.querySelector("[data-shop]");
if (shop) {
  const cards = Array.from(shop.querySelectorAll("[data-product-card]"));
  const grid = shop.querySelector("[data-products]");
  const sort = shop.querySelector("[data-sort]");
  let category = shop.dataset.category;
  let size = "all";
  let color = "all";

  function updateShop() {
    const categoryCards = cards.filter(
      (card) => category === "all" || card.dataset.category === category,
    );
    const sizes = new Set(
      categoryCards.flatMap((card) => card.dataset.sizes.split("|")),
    );
    const colors = new Set(categoryCards.map((card) => card.dataset.color));
    for (const button of shop.querySelectorAll("[data-filter] button")) {
      const filter = button.parentElement.dataset.filter;
      const value = button.dataset.value;
      const selected = { category, size, color }[filter];
      button.setAttribute("aria-pressed", String(value === selected));
      button.hidden =
        value !== "all" &&
        ((filter === "size" && !sizes.has(value)) ||
          (filter === "color" && !colors.has(value)));
    }

    let visibleCount = 0;
    for (const card of cards) {
      const matches =
        categoryCards.includes(card) &&
        (size === "all" || card.dataset.sizes.split("|").includes(size)) &&
        (color === "all" || card.dataset.color === color);
      card.hidden = !matches;
      if (matches) visibleCount++;
    }
    const ordered = [...cards];
    if (sort?.value === "asc") {
      ordered.sort(
        (first, second) =>
          Number(first.dataset.price) - Number(second.dataset.price),
      );
    }
    if (sort?.value === "desc") {
      ordered.sort(
        (first, second) =>
          Number(second.dataset.price) - Number(first.dataset.price),
      );
    }
    grid.append(...ordered);
    shop.querySelector("[data-shop-empty]").hidden = visibleCount > 0;
  }

  shop.addEventListener("click", (event) => {
    const button = event.target.closest("[data-filter] button");
    if (!button) return;
    const filter = button.parentElement.dataset.filter;
    if (filter === "category") {
      category = button.dataset.value;
      size = "all";
      color = "all";
    }
    if (filter === "size") size = button.dataset.value;
    if (filter === "color") color = button.dataset.value;
    updateShop();
  });
  sort?.addEventListener("change", updateShop);
  updateShop();
}

const productPage = document.querySelector("[data-product]");
if (productPage) {
  const orderLink = productPage.querySelector("[data-order-link]");
  const sizeButtons = Array.from(productPage.querySelectorAll("[data-size]"));
  let selectedSize = sizeButtons[0]?.dataset.size || "";

  function updateProduct() {
    for (const button of sizeButtons) {
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.size === selectedSize),
      );
    }
    if (orderLink) {
      const query = new URLSearchParams({
        produit: productPage
          .querySelector("[data-product-name]")
          .textContent.trim(),
      });
      if (selectedSize) query.set("taille", selectedSize);
      orderLink.href = `/contact/?${query}#message`;
    }
  }

  for (const button of sizeButtons) {
    button.addEventListener("click", () => {
      selectedSize = button.dataset.size;
      updateProduct();
    });
  }
  for (const thumbnail of productPage.querySelectorAll("[data-product-view]")) {
    thumbnail.addEventListener("click", () => {
      const visual = productPage.querySelector("[data-main-visual]");
      const artwork = thumbnail.querySelector("svg").cloneNode(true);
      const pattern = artwork.querySelector("pattern");
      const previousId = pattern.id;
      pattern.id = previousId + "-main";
      for (const shape of artwork.querySelectorAll(
        `[fill="url(#${previousId})"]`,
      )) {
        shape.setAttribute("fill", `url(#${pattern.id})`);
      }
      visual.replaceChildren(...artwork.childNodes);
      for (const button of productPage.querySelectorAll(
        "[data-product-view]",
      )) {
        button.setAttribute("aria-pressed", String(button === thumbnail));
      }
    });
  }
  updateProduct();
}

// Authoring view shows normally conditional content for visual selection.
if (editing) {
  for (const details of document.querySelectorAll("details"))
    details.open = true;
  for (const state of document.querySelectorAll(
    "[data-newsletter-success], [data-contact-success], [data-shop-empty]",
  )) {
    state.hidden = false;
  }
}
