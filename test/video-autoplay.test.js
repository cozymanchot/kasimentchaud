import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import test from "node:test";
const source = readFileSync(new URL("../site.js", import.meta.url), "utf8");
function setup() {
  let observe,
    now = 0,
    id = 0;
  const timers = new Map(),
    events = {};
  const videos = [0, 1].map(() => ({
    paused: true,
    muted: false,
    plays: 0,
    pause() {
      this.paused = true;
    },
    play() {
      this.plays++;
      this.paused = false;
      return Promise.resolve();
    },
  }));
  const track = {
    clientWidth: 300,
    scrollLeft: 0,
    querySelectorAll: () => videos,
    addEventListener() {},
  };
  const button = () => ({ addEventListener() {}, setAttribute() {} });
  const carousel = {
    querySelector: (s) => (s === ".promo-video-track" ? track : button()),
    querySelectorAll: () => [button(), button()],
  };
  const document = {
    visibilityState: "visible",
    hidden: false,
    documentElement: {},
    querySelector: () => null,
    querySelectorAll: (s) => (s === "[data-video-carousel]" ? [carousel] : []),
    addEventListener: (n, f) => (events[n] = f),
  };
  class Observer {
    constructor(cb) {
      observe = cb;
    }
    observe() {}
  }
  vm.runInNewContext(source, {
    URLSearchParams,
    document,
    window: { location: { search: "" }, IntersectionObserver: Observer },
    IntersectionObserver: Observer,
    setTimeout: (f, d) => {
      timers.set(++id, { f, due: now + d });
      return id;
    },
    clearTimeout: (i) => timers.delete(i),
  });
  return {
    videos,
    document,
    visibility: () => events.visibilitychange(),
    see: (i, ratio) =>
      observe([
        {
          target: videos[i],
          isIntersecting: ratio > 0,
          intersectionRatio: ratio,
        },
      ]),
    advance(ms) {
      now += ms;
      for (const [i, t] of timers) {
        if (t.due <= now) {
          timers.delete(i);
          t.f();
        }
      }
    },
  };
}
test("autoplay requires two continuous seconds of half visibility and retains sound", () => {
  const p = setup();
  p.see(0, 0.49);
  p.advance(3000);
  assert.equal(p.videos[0].plays, 0);
  p.see(0, 0.5);
  p.advance(1999);
  assert.equal(p.videos[0].plays, 0);
  p.advance(1);
  assert.equal(p.videos[0].plays, 1);
  assert.equal(p.videos[0].muted, false);
  p.see(0, 0.49);
  assert.equal(p.videos[0].paused, true);
  p.see(0, 0.8);
  p.advance(1000);
  p.see(0, 0.2);
  p.advance(2000);
  assert.equal(p.videos[0].plays, 1);
});
test("hidden tabs cancel playback and restart the visibility delay when returning", () => {
  const p = setup();
  p.see(0, 0.8);
  p.advance(1000);
  p.document.hidden = true;
  p.document.visibilityState = "hidden";
  p.visibility();
  p.advance(3000);
  assert.equal(p.videos[0].plays, 0);
  p.document.hidden = false;
  p.document.visibilityState = "visible";
  p.visibility();
  p.advance(1999);
  assert.equal(p.videos[0].plays, 0);
  p.advance(1);
  assert.equal(p.videos[0].plays, 1);
  p.see(0, 0);
  p.see(1, 0.8);
  p.advance(2000);
  assert.equal(p.videos[0].paused, true);
  assert.equal(p.videos[1].plays, 1);
});
