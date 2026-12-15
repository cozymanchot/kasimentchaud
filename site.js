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

const contactForm = document.querySelector("[data-feedback-form]");
const contactStatus = document.querySelector("[data-feedback-status]");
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
contactForm?.addEventListener("input", () => {
  if (contactRequestId) contactRequestId.value = "";
});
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
const copyEmailButton = document.querySelector("[data-copy-email]");
const copyEmailStatus = document.querySelector("[data-copy-email-status]");
let copyEmailState = "";
let copyEmailTimeout;
function updateCopyEmailLanguage() {
  if (copyEmailStatus && copyEmailState) {
    copyEmailStatus.textContent = copyEmailStatus.getAttribute(
      `data-${copyEmailState}-${language}`,
    );
  }
}
languageUpdates.push(updateCopyEmailLanguage);

function copyEmailFallback(address) {
  const previousFocus = document.activeElement;
  const field = document.createElement("textarea");
  field.value = address;
  field.readOnly = true;
  field.setAttribute("aria-hidden", "true");
  field.style.position = "fixed";
  field.style.left = "-9999px";
  field.style.top = "0";
  document.body.append(field);
  try {
    field.select();
    field.setSelectionRange(0, address.length);
    return document.execCommand("copy");
  } finally {
    field.remove();
    previousFocus?.focus({ preventScroll: true });
  }
}

copyEmailButton?.addEventListener("click", async () => {
  if (copyEmailButton.disabled || visualEditing) return;
  clearTimeout(copyEmailTimeout);
  copyEmailButton.disabled = true;
  if (copyEmailStatus) copyEmailStatus.hidden = true;
  let copied = false;
  try {
    await navigator.clipboard.writeText("cozymanchot@gmail.com");
    copied = true;
  } catch {
    try {
      copied = copyEmailFallback("cozymanchot@gmail.com");
    } catch {
      // Both browser copy methods failed; leave the visible address selectable.
    }
  } finally {
    copyEmailButton.disabled = false;
  }
  copyEmailState = copied ? "success" : "error";
  if (copyEmailStatus) {
    copyEmailStatus.dataset.state = copyEmailState;
    copyEmailStatus.hidden = false;
    updateCopyEmailLanguage();
    if (copied) {
      copyEmailTimeout = setTimeout(() => {
        copyEmailStatus.hidden = true;
        copyEmailStatus.textContent = "";
        copyEmailState = "";
      }, 5000);
    }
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
  const sizeButtons = Array.from(productPage.querySelectorAll("[data-size]"));
  let selectedSize = sizeButtons[0]?.dataset.size || "";

  function updateProduct() {
    for (const button of sizeButtons) {
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.size === selectedSize),
      );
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

// Native horizontal scrolling remains available without JavaScript.
for (const carousel of document.querySelectorAll("[data-video-carousel]")) {
  const track = carousel.querySelector(".promo-video-track");
  const dots = [...carousel.querySelectorAll("[data-video-dot]")];
  const videos = [...track.querySelectorAll("video")];
  // Autoplay only after two continuous seconds of at least half visibility.
  const visibleVideos = new Set();
  const autoplayTimers = new Map();
  const stopAutoplay = (video) => {
    clearTimeout(autoplayTimers.get(video));
    autoplayTimers.delete(video);
  };
  videos.forEach((video) => {
    const slide = video.parentElement;
    if (!slide) return;
    const playButton = slide.querySelector(".promo-video-start");
    const updatePlayButton = () => {
      playButton.hidden = !video.paused || video.currentTime > 0;
    };
    const playImmediately = () => {
      stopAutoplay(video);
      video.play().catch(updatePlayButton);
    };
    slide.addEventListener("pointerenter", playImmediately);
    playButton.addEventListener("click", playImmediately);
    for (const event of ["play", "pause", "timeupdate", "loadedmetadata"])
      video.addEventListener(event, updatePlayButton);
    updatePlayButton();
  });
  const scheduleAutoplay = (video) => {
    stopAutoplay(video);
    if (document.visibilityState !== "visible") return;
    autoplayTimers.set(
      video,
      setTimeout(() => {
        autoplayTimers.delete(video);
        if (!visibleVideos.has(video) || document.visibilityState !== "visible")
          return;
        video.play().catch(() => {
          /* Native controls remain available if blocked. */
        });
      }, 2000),
    );
  };
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const video = entry.target;
          if (entry.isIntersecting && entry.intersectionRatio >= 0.5) {
            visibleVideos.add(video);
            scheduleAutoplay(video);
          } else {
            visibleVideos.delete(video);
            stopAutoplay(video);
            video.pause();
          }
        }
      },
      { threshold: [0, 0.5] },
    );
    videos.forEach((video) => observer.observe(video));
    document.addEventListener("visibilitychange", () => {
      videos.forEach((video) => {
        stopAutoplay(video);
        if (document.hidden) video.pause();
      });
      if (!document.hidden) visibleVideos.forEach(scheduleAutoplay);
    });
  }
  const selectVideo = (index) =>
    track.scrollTo({
      left: index * track.clientWidth,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  const previous = carousel.querySelector("[data-video-previous]");
  const next = carousel.querySelector("[data-video-next]");
  previous.addEventListener("click", () => selectVideo(0));
  next.addEventListener("click", () => selectVideo(1));
  dots.forEach((dot, index) =>
    dot.addEventListener("click", () => selectVideo(index)),
  );
  track.addEventListener("keydown", (event) => {
    if (
      event.target !== track ||
      !["ArrowLeft", "ArrowRight"].includes(event.key)
    )
      return;
    event.preventDefault();
    const index = Math.round(track.scrollLeft / track.clientWidth);
    selectVideo(
      Math.max(
        0,
        Math.min(
          dots.length - 1,
          index + (event.key === "ArrowRight" ? 1 : -1),
        ),
      ),
    );
  });
  track.addEventListener(
    "scroll",
    () => {
      const index = Math.round(track.scrollLeft / track.clientWidth);
      previous.hidden = index === 0;
      next.hidden = index === videos.length - 1;
      dots.forEach((dot, i) =>
        dot.setAttribute("aria-pressed", String(i === index)),
      );
      videos.forEach((video, i) => {
        if (i !== index && !video.paused) video.pause();
      });
    },
    { passive: true },
  );
}
