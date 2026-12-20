// Tests for dist/html-template-card.js (run with: npm test)
const { test } = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const { JSDOM } = require("jsdom");

const CARD = process.env.CARD_FILE || path.join(__dirname, "..", "dist", "html-template-card.js");
const code = fs.readFileSync(CARD, "utf8");

function setup() {
  const dom = new JSDOM("<!DOCTYPE html><body></body>", { runScripts: "outside-only" });
  const w = dom.window;
  w.console.info = () => {};
  w.customElements.define("ha-card", class extends w.HTMLElement {});
  w.eval(code);

  const subs = [];
  let reject = null;
  const connection = {
    subscribeMessage(cb, msg) {
      if (reject) return Promise.reject(reject);
      const sub = { cb, msg, active: true };
      subs.push(sub);
      return Promise.resolve(() => { sub.active = false; });
    },
  };
  return {
    w,
    subs,
    connection,
    active: () => subs.filter((s) => s.active),
    push: (html) => subs.filter((s) => s.active).forEach((s) => s.cb({ result: html })),
    failNext: (err) => { reject = err; },
  };
}

const tick = () => new Promise((r) => setTimeout(r, 0));

async function mount(env, config = { content: "x", ignore_line_breaks: true }, states = {}) {
  const card = env.w.document.createElement("html-template-card");
  card.setConfig(config);
  card.hass = { connection: env.connection, states };
  env.w.document.body.appendChild(card);
  await tick();
  return card;
}

const sample = (value, cls) =>
  `<style>.a{color:red}</style>` +
  `<svg viewBox="0 0 10 10"><path id="flow" class="${cls}" d="M0 0L10 10"/></svg>` +
  `<div data-entity="sensor.t"><span id="t">${value}</span></div>`;

test("opens exactly one subscription, even after many state changes", async () => {
  const env = setup();
  const initial = { "sensor.a": { entity_id: "sensor.a", state: "start", attributes: {} } };
  const card = await mount(env, { content: "{{ states('sensor.a') }}", ignore_line_breaks: true }, initial);
  for (let i = 0; i < 50; i++) {
    const state = { entity_id: "sensor.a", state: String(i), attributes: {} };
    card.hass = { connection: env.connection, states: { "sensor.a": state } };
  }
  await tick();
  assert.strictEqual(env.subs.length, 1);
  assert.strictEqual(env.active().length, 1);
});

test("closes the subscription when removed and opens one again when re-attached", async () => {
  const env = setup();
  const card = await mount(env);
  card.remove();
  assert.strictEqual(env.active().length, 0);
  env.w.document.body.appendChild(card);
  await tick();
  assert.strictEqual(env.active().length, 1);
});

test("replaces the subscription when the content changes", async () => {
  const env = setup();
  const card = await mount(env);
  card.setConfig({ content: "y", ignore_line_breaks: true });
  await tick();
  const active = env.active();
  assert.strictEqual(active.length, 1);
  assert.strictEqual(active[0].msg.template, "y");
});

test("keeps existing nodes and only updates text and attributes", async () => {
  const env = setup();
  const card = await mount(env);
  env.push(sample("20.1", "on"));
  const path1 = card.querySelector("#flow");
  const span1 = card.querySelector("#t");
  env.push(sample("20.4", "off"));
  assert.strictEqual(card.querySelector("#flow"), path1);
  assert.strictEqual(card.querySelector("#t"), span1);
  assert.strictEqual(span1.textContent, "20.4");
  assert.strictEqual(path1.getAttribute("class"), "off");
});

test("renders SVG in the SVG namespace", async () => {
  const env = setup();
  const card = await mount(env);
  env.push(sample("1", "on"));
  assert.strictEqual(card.querySelector("#flow").namespaceURI, "http://www.w3.org/2000/svg");
});

test("fires hass-more-info for a click on a child of data-entity", async () => {
  const env = setup();
  const card = await mount(env);
  env.push(sample("1", "on"));
  let entityId = null;
  card.addEventListener("hass-more-info", (e) => { entityId = e.detail.entityId; });
  card.querySelector("#t").dispatchEvent(new env.w.MouseEvent("click", { bubbles: true, composed: true }));
  assert.strictEqual(entityId, "sensor.t");
});

test("shows an escaped error message when the subscription fails", async () => {
  const env = setup();
  env.failNext({ code: "template_error", message: "unexpected '<b>'" });
  const card = await mount(env);
  const text = card.textContent;
  assert.match(text, /unexpected '<b>'/);
  assert.strictEqual(card.querySelector("b"), null);
});

test("does not execute <script> from the template", async () => {
  const env = setup();
  const card = await mount(env);
  env.w.hacked = false;
  env.push(`<script>window.hacked = true</script><span>ok</span>`);
  assert.strictEqual(env.w.hacked, false);
  assert.match(card.textContent, /ok/);
});
