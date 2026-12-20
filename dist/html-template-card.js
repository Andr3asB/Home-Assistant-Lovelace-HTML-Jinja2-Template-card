// HTML Jinja2 Template card
// Original: Piotr Machowski (MIT), https://github.com/PiotrMachowski/Home-Assistant-Lovelace-HTML-Jinja2-Template-card
// Fork changes (Andr3asB):
// - one render_template subscription per card instead of a new one on every state change
// - the subscription is closed when the card leaves the page and reopened when it returns
// - the DOM is patched in place (morph) instead of replaced, so CSS animations keep running
// - elements with data-entity="<entity_id>" open the more-info dialog on click
// - a failing template shows an error message instead of an empty card

const HTC_VERSION = "1.1.0";

// Config keys that change what is rendered; a change opens a new subscription.
const HTC_RENDER_KEYS = ["content", "ignore_line_breaks", "do_not_parse", "title", "picture_elements_mode"];

class HtmlTemplateCard extends HTMLElement {
    constructor() {
        super();
        this._config = null;
        this._hass = null;
        this._rootElement = null;
        this._connected = false;
        this._active = false;      // subscription open, pending, failed, or static content shown
        this._generation = 0;      // bumped on every stop, so late results of old subscriptions are ignored
        this._unsub = null;
        this._lastHtml = null;
        this._onClick = this._onClick.bind(this);
    }

    // --- Lovelace API ---------------------------------------------------------

    setConfig(config) {
        if (!config || !config.content) {
            throw new Error("You need to define 'content' in your configuration.");
        }
        const old = this._config;
        this._config = config;
        // `always_update` and `entities` are accepted but unused: the server-side
        // subscription tracks every entity the template uses by itself.
        if (old && HTC_RENDER_KEYS.every((key) => old[key] === config[key])) return;

        this._stopRendering();
        if (!old || !!old.picture_elements_mode !== !!config.picture_elements_mode) {
            this._replaceRoot();
        }
        this._startRendering();
    }

    set hass(hass) {
        this._hass = hass;
        // No-op while a subscription exists; it only starts one if hass was missing before.
        this._startRendering();
    }

    get hass() {
        return this._hass;
    }

    connectedCallback() {
        this._connected = true;
        if (this._rootElement && this._rootElement.parentNode !== this) {
            this.appendChild(this._rootElement);
        }
        this._startRendering();
    }

    disconnectedCallback() {
        this._connected = false;
        this._stopRendering();
    }

    getCardSize() {
        return 1;
    }

    // --- Subscription ---------------------------------------------------------

    _startRendering() {
        if (!this._config || !this._connected || this._active) return;
        if (this._config.do_not_parse) {
            this._active = true;
            this._render(this._content());
            return;
        }
        if (!this._hass || !this._hass.connection) return;

        this._active = true;
        const generation = ++this._generation;
        const isCurrent = () => generation === this._generation;
        let subscription;
        try {
            subscription = this._hass.connection.subscribeMessage(
                (msg) => { if (isCurrent()) this._onMessage(msg); },
                { type: "render_template", template: this._content() }
            );
        } catch (err) {
            subscription = Promise.reject(err);
        }
        subscription.then(
            (unsub) => {
                if (isCurrent()) this._unsub = unsub;
                else HtmlTemplateCard._callUnsub(unsub);
            },
            (err) => {
                // Stay "active" so hass updates do not retry a broken template
                // over and over; a config change or re-attach tries again.
                if (isCurrent()) this._renderError(err);
            }
        );
    }

    _stopRendering() {
        this._generation++;
        this._active = false;
        if (this._unsub) {
            HtmlTemplateCard._callUnsub(this._unsub);
            this._unsub = null;
        }
    }

    static _callUnsub(unsub) {
        // The unsubscribe function is async and rejects if the connection is gone.
        try {
            Promise.resolve(unsub()).catch(() => {});
        } catch (e) { /* connection already gone */ }
    }

    _onMessage(msg) {
        if (msg && "result" in msg) {
            this._render(msg.result == null ? "" : String(msg.result));
        }
    }

    _content() {
        let content = this._config.content;
        if (!this._config.ignore_line_breaks) {
            content = content.replace(/\r?\n|\r/g, "</br>");
        }
        return content;
    }

    // --- Rendering ------------------------------------------------------------

    _replaceRoot() {
        if (this._rootElement) {
            this._rootElement.removeEventListener("click", this._onClick);
            this._rootElement.remove();
        }
        if (this._config.picture_elements_mode) {
            this._rootElement = document.createElement("div");
        } else {
            this._rootElement = document.createElement("ha-card");
            this._rootElement.style.padding = "16px";
        }
        this._rootElement.addEventListener("click", this._onClick);
        this._lastHtml = null;
        this.appendChild(this._rootElement);
    }

    _render(content) {
        let html = content;
        if (!this._config.picture_elements_mode) {
            const header = this._config.title
                ? `<div class="card-header" style="padding: 8px 0 16px 0;"><div class="name">${this._config.title}</div></div>`
                : "";
            html = `${header}<div>${content}</div>`;
        }
        if (html === this._lastHtml) return;
        this._lastHtml = html;
        const template = document.createElement("template");
        template.innerHTML = html;
        HtmlTemplateCard.morphChildren(this._rootElement, template.content);
    }

    _renderError(err) {
        const text = (err && (err.message || err.code)) || String(err);
        this._render(`<div class="htc-error" style="color: var(--error-color);">Template error: ${HtmlTemplateCard._escape(text)}</div>`);
    }

    static _escape(text) {
        return String(text).replace(/[&<>"']/g, (c) => ({
            "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
        })[c]);
    }

    // --- Clicks ---------------------------------------------------------------

    _onClick(ev) {
        const path = ev.composedPath ? ev.composedPath() : [ev.target];
        for (const el of path) {
            if (el === this._rootElement) return;
            if (el && el.nodeType === 1 && el.hasAttribute("data-entity")) {
                const entityId = el.getAttribute("data-entity");
                if (!entityId) return;
                ev.stopPropagation();
                // Same shape as HA's fireEvent(): plain Event with a detail property.
                const event = new Event("hass-more-info", { bubbles: true, composed: true });
                event.detail = { entityId };
                this.dispatchEvent(event);
                return;
            }
        }
    }

    // --- DOM morphing ---------------------------------------------------------
    // Brings the children of `fromParent` in line with those of `toParent`,
    // keeping existing nodes wherever possible so that running CSS animations
    // and transitions are not restarted. Elements are matched by tag name and id.

    static morphChildren(fromParent, toParent) {
        let fromChild = fromParent.firstChild;
        let toChild = toParent.firstChild;
        while (toChild) {
            if (fromChild && HtmlTemplateCard._sameNode(fromChild, toChild)) {
                HtmlTemplateCard._morphNode(fromChild, toChild);
                fromChild = fromChild.nextSibling;
                toChild = toChild.nextSibling;
                continue;
            }
            const later = fromChild && HtmlTemplateCard._findSame(fromChild.nextSibling, toChild);
            if (later && HtmlTemplateCard._hasId(toChild)) {
                // Element with an id moved: reuse it.
                HtmlTemplateCard._moveBefore(fromParent, later, fromChild);
                HtmlTemplateCard._morphNode(later, toChild);
                toChild = toChild.nextSibling;
                continue;
            }
            if (later && HtmlTemplateCard._isRemoved(fromChild, toChild)) {
                // e.g. a {% if %} block disappeared: drop it, keep what follows.
                const next = fromChild.nextSibling;
                fromParent.removeChild(fromChild);
                fromChild = next;
                continue;
            }
            fromParent.insertBefore(fromParent.ownerDocument.importNode(toChild, true), fromChild);
            toChild = toChild.nextSibling;
        }
        while (fromChild) {
            const next = fromChild.nextSibling;
            fromParent.removeChild(fromChild);
            fromChild = next;
        }
    }

    // True if `fromChild` has no counterpart among the remaining new nodes.
    // Text nodes are cheap to recreate, so they always count as removed.
    static _isRemoved(fromChild, toChild) {
        return fromChild.nodeType !== 1 || !HtmlTemplateCard._findSame(toChild.nextSibling, fromChild);
    }

    static _findSame(start, target) {
        for (let node = start; node; node = node.nextSibling) {
            if (HtmlTemplateCard._sameNode(node, target)) return node;
        }
        return null;
    }

    static _hasId(node) {
        return node.nodeType === 1 && !!node.getAttribute("id");
    }

    static _sameNode(a, b) {
        if (a.nodeType !== b.nodeType) return false;
        if (a.nodeType !== 1) return true;
        return a.nodeName === b.nodeName && (a.getAttribute("id") || "") === (b.getAttribute("id") || "");
    }

    static _moveBefore(parent, node, ref) {
        // moveBefore() (Chrome 133+) keeps animations running; insertBefore() restarts them.
        if (typeof parent.moveBefore === "function" && parent.isConnected) {
            try {
                parent.moveBefore(node, ref);
                return;
            } catch (e) { /* fall back below */ }
        }
        parent.insertBefore(node, ref);
    }

    static _morphNode(from, to) {
        if (from.nodeType === 1) {
            HtmlTemplateCard._morphAttributes(from, to);
            HtmlTemplateCard.morphChildren(from, to);
        } else if (from.nodeValue !== to.nodeValue) {
            from.nodeValue = to.nodeValue;
        }
    }

    static _morphAttributes(from, to) {
        for (const attr of Array.from(to.attributes)) {
            if (attr.namespaceURI) {
                if (from.getAttributeNS(attr.namespaceURI, attr.localName) !== attr.value) {
                    from.setAttributeNS(attr.namespaceURI, attr.name, attr.value);
                }
            } else if (from.getAttribute(attr.name) !== attr.value) {
                from.setAttribute(attr.name, attr.value);
            }
        }
        for (const attr of Array.from(from.attributes)) {
            if (attr.namespaceURI) {
                if (!to.hasAttributeNS(attr.namespaceURI, attr.localName)) {
                    from.removeAttributeNS(attr.namespaceURI, attr.localName);
                }
            } else if (!to.hasAttribute(attr.name)) {
                from.removeAttribute(attr.name);
            }
        }
    }
}

if (!customElements.get("html-template-card")) {
    customElements.define("html-template-card", HtmlTemplateCard);
}

console.info(
    `%c HTML-TEMPLATE-CARD %c ${HTC_VERSION} (morph) `,
    "color: white; background: #03a9f4; font-weight: 700;",
    "color: #03a9f4; background: white; font-weight: 700;"
);
