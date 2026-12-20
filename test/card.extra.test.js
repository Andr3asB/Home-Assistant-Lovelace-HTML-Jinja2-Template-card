// Additional tests for dist/html-template-card.js: lifecycle edge cases,
// morphing details and backward compatibility (run with: npm test)
const { test } = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const { JSDOM } = require("jsdom");

const CARD = process.env.CARD_FILE || path.join(__dirname, "..", "dist", "html-template-card.js");
const code = fs.readFileSync(CARD, "utf8");

// Fake HA connection. With `manual: true` subscriptions stay pending until
// resolve()/reject() is called, to test races.
function setup({ manual = false } = {}) {
  const dom = new JSDOM("<!DOCTYPE html><body></body>", { runScripts: "outside-only" });
  const w = dom.window;
  const logs = [];
  w.console.info = (...args) => logs.push(args.join(" "));
  w.customElements.define("ha-card", class extends w.HTMLElement {});
  w.eval(code);

  const subs = [];
  const env = {
    w,
    logs,
    subs,
    rejectWith: null,
    unsubResult: () => undefined,
    connection: {
      subscribeMessage(cb, msg) {
        const sub = { cb, msg, active: false, closed: false };
        subs.push(sub);
        const unsub = () => { sub.active = false; sub.closed = true; return env.unsubResult(); };
        return new Promise((resolve, reject) => {
          sub.resolve = () => { sub.active = !sub.closed; resolve(unsub); };
          sub.reject = (err) => reject(err);
          if (!manual) {
            if (env.rejectWith) sub.reject(env.rejectWith);
            else sub.resolve();
          }
        });
      },
    },
    active: () => subs.filter((s) => s.active),
    push: (html) => subs.filter((s) => s.active).forEach((s) => s.cb({ result: html })),
  };
  return env;
}

const tick = () => new Promise((r) => setTimeout(r, 0));

async function mount(env, config = { content: "x", ignore_line_breaks: true }) {
  const card = env.w.document.createElement("html-template-card");
  card.setConfig(config);
  card.hass = { connection: env.connection, states: {} };
  env.w.document.body.appendChild(card);
  await tick();
  return card;
}

test("keeps rendering when setConfig is called again with an equal config object", async () => {
  const env = setup();
  const card = await mount(env);
  card.setConfig({ content: "x", ignore_line_breaks: true });
  await tick();
  env.push("<span>after</span>");
  assert.strictEqual(env.subs.length, 1);
  assert.match(card.textContent, /after/);
});

test("does not retry a failing template on every hass update", async () => {
  const env = setup();
  env.rejectWith = { code: "template_error", message: "boom" };
  const card = await mount(env);
  for (let i = 0; i < 20; i++) card.hass = { connection: env.connection, states: {} };
  await tick();
  assert.strictEqual(env.subs.length, 1);
  assert.match(card.textContent, /boom/);
});

test("subscribes again after an error once the config changes", async () => {
  const env = setup();
  env.rejectWith = { message: "boom" };
  const card = await mount(env);
  env.rejectWith = null;
  card.setConfig({ content: "fixed", ignore_line_breaks: true });
  await tick();
  env.push("<b>fine</b>");
  assert.strictEqual(env.active().length, 1);
  assert.doesNotMatch(card.textContent, /boom/);
  assert.match(card.textContent, /fine/);
});

test("a late error of a replaced subscription neither shows nor blocks the new one", async () => {
  const env = setup({ manual: true });
  const card = await mount(env);
  card.setConfig({ content: "y", ignore_line_breaks: true });
  env.subs[0].reject({ message: "old error" });
  env.subs[1].resolve();
  await tick();
  env.push("<i>new</i>");
  assert.doesNotMatch(card.textContent, /old error/);
  assert.match(card.textContent, /new/);
  assert.strictEqual(env.active().length, 1);
});

test("closes a subscription that resolves after the card was removed", async () => {
  const env = setup({ manual: true });
  const card = await mount(env);
  card.remove();
  env.subs[0].resolve();
  await tick();
  assert.strictEqual(env.active().length, 0);
  assert.strictEqual(env.subs[0].closed, true);
});

test("ignores results of a replaced subscription", async () => {
  const env = setup({ manual: true });
  const card = await mount(env);
  const oldSub = env.subs[0];
  oldSub.resolve();
  await tick();
  card.setConfig({ content: "y", ignore_line_breaks: true });
  oldSub.cb({ result: "<b>stale</b>" });
  assert.doesNotMatch(card.textContent, /stale/);
});

test("swallows a rejected async unsubscribe (connection already lost)", async () => {
  const env = setup();
  env.unsubResult = () => Promise.reject(new Error("Connection lost"));
  const unhandled = [];
  const onUnhandled = (err) => unhandled.push(err);
  process.on("unhandledRejection", onUnhandled);
  try {
    const card = await mount(env);
    card.remove();
    await tick();
    await tick();
  } finally {
    process.off("unhandledRejection", onUnhandled);
  }
  assert.deepStrictEqual(unhandled, []);
});

test("does not touch the DOM when the HTML is identical", async () => {
  const env = setup();
  const card = await mount(env);
  env.push("<div class='a'><span>1</span></div>");
  const mutations = [];
  const observer = new env.w.MutationObserver((m) => mutations.push(...m));
  observer.observe(card, { subtree: true, childList: true, attributes: true, characterData: true });
  env.push("<div class='a'><span>1</span></div>");
  await tick();
  assert.strictEqual(mutations.length, 0);
});

test("keeps following nodes when a conditional element disappears", async () => {
  const env = setup();
  const card = await mount(env);
  env.push(`<div class="warn">hot</div>\n<svg><circle r="1"/></svg>\n<p>x</p>`);
  const svg = card.querySelector("svg");
  const p = card.querySelector("p");
  env.push(`\n<svg><circle r="2"/></svg>\n<p>x</p>`);
  assert.strictEqual(card.querySelector(".warn"), null);
  assert.strictEqual(card.querySelector("svg"), svg);
  assert.strictEqual(card.querySelector("p"), p);
  assert.strictEqual(svg.querySelector("circle").getAttribute("r"), "2");
});

test("keeps following nodes when a conditional element appears", async () => {
  const env = setup();
  const card = await mount(env);
  env.push(`<svg><circle r="1"/></svg><p>x</p>`);
  const svg = card.querySelector("svg");
  env.push(`<div class="warn">hot</div><svg><circle r="1"/></svg><p>x</p>`);
  assert.ok(card.querySelector(".warn"));
  assert.strictEqual(card.querySelector("svg"), svg);
});

test("recognises elements with an id after they moved", async () => {
  const env = setup();
  const card = await mount(env);
  env.push(`<div id="a">A</div><div id="b">B</div><div id="c">C</div>`);
  const [a, b, c] = ["#a", "#b", "#c"].map((s) => card.querySelector(s));
  env.push(`<div id="c">C</div><div id="a">A</div><div id="b">B</div>`);
  assert.strictEqual(card.querySelector("#a"), a);
  assert.strictEqual(card.querySelector("#b"), b);
  assert.strictEqual(card.querySelector("#c"), c);
  assert.strictEqual(card.textContent, "CAB");
});

test("removes attributes that are no longer present and handles xlink attributes", async () => {
  const env = setup();
  const card = await mount(env);
  env.push(`<svg><use id="u" xlink:href="#one" class="on"/></svg>`);
  const use = card.querySelector("#u");
  env.push(`<svg><use id="u" xlink:href="#two"/></svg>`);
  assert.strictEqual(card.querySelector("#u"), use);
  assert.strictEqual(use.hasAttribute("class"), false);
  assert.strictEqual(use.getAttributeNS("http://www.w3.org/1999/xlink", "href"), "#two");
});

test("do_not_parse renders the content without a subscription", async () => {
  const env = setup();
  const card = await mount(env, { content: "<b>{{ raw }}</b>", do_not_parse: true, ignore_line_breaks: true });
  assert.strictEqual(env.subs.length, 0);
  assert.strictEqual(card.querySelector("b").textContent, "{{ raw }}");
});

test("accepts always_update and entities without extra subscriptions", async () => {
  const env = setup();
  const card = await mount(env, { content: "x", always_update: true, entities: ["sensor.a"] });
  for (let i = 0; i < 10; i++) card.hass = { connection: env.connection, states: { i } };
  await tick();
  assert.strictEqual(env.subs.length, 1);
});

test("converts line breaks unless ignore_line_breaks is set", async () => {
  const env = setup();
  await mount(env, { content: "a\nb" });
  assert.strictEqual(env.subs[0].msg.template, "a</br>b");
});

test("renders title and wraps content in ha-card", async () => {
  const env = setup();
  const card = await mount(env, { content: "x", title: "Heating", ignore_line_breaks: true });
  env.push("<span>v</span>");
  assert.strictEqual(card.firstElementChild.localName, "ha-card");
  assert.strictEqual(card.querySelector(".card-header .name").textContent, "Heating");
});

test("switches the root element when picture_elements_mode changes", async () => {
  const env = setup();
  const card = await mount(env);
  env.push("<span>v</span>");
  card.setConfig({ content: "x", ignore_line_breaks: true, picture_elements_mode: true });
  await tick();
  env.push("<span>v</span>");
  assert.strictEqual(card.children.length, 1);
  assert.strictEqual(card.firstElementChild.localName, "div");
  assert.strictEqual(card.querySelector("span").textContent, "v");
  assert.strictEqual(env.active().length, 1);
});

test("throws when content is missing", () => {
  const env = setup();
  const card = env.w.document.createElement("html-template-card");
  assert.throws(() => card.setConfig({}), /content/);
});

test("logs a version banner", () => {
  const env = setup();
  assert.ok(env.logs.some((l) => /HTML-TEMPLATE-CARD.*\d+\.\d+\.\d+/.test(l)));
});

test("ignores clicks outside a data-entity element", async () => {
  const env = setup();
  const card = await mount(env);
  env.push(`<span id="plain">x</span>`);
  let fired = false;
  card.addEventListener("hass-more-info", () => { fired = true; });
  card.querySelector("#plain").dispatchEvent(new env.w.MouseEvent("click", { bubbles: true, composed: true }));
  assert.strictEqual(fired, false);
});
