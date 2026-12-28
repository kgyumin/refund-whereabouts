// HANBIT Pay acquirer settlement console — page controller.
// Shows the acquirer's own view of cancellation slips (received and forwarded times) and
// its rules. Works without the assistant; the same reads are wrapped in site-actions.js.

import { ACQUIRER_RULES, CANCEL_SLIPS, DEMO_TODAY, ORDER_IDS, acquirerRuleResult, slipStatusResult } from "./data.js";
import { MAIN_SITE, SIBLING_DESKS } from "./config.js";

export class App {
  static page = null;
}

function esc(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function timeLabel(iso) {
  if (!iso) {
    return "—";
  }
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Seoul",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(iso));
}

function money(krw) {
  return typeof krw === "number" ? "₩" + new Intl.NumberFormat("en-US").format(krw) : "—";
}

export class HanbitPage {
  constructor(doc) {
    this.doc = doc;
    this.orderId = ORDER_IDS[0];
  }

  init() {
    if (!this.doc) {
      return;
    }
    this.doc.querySelector("#slips")?.addEventListener("click", (event) => {
      const row = event.target.closest?.("[data-order-id]");
      if (row) {
        this.selectOrder(row.getAttribute("data-order-id"));
      }
    });
    this.render();
  }

  // --- Operations wrapped by site-actions.js --------------------------------

  getCancelSlipStatus(orderId) {
    return slipStatusResult(orderId || this.orderId);
  }

  getAcquirerRule() {
    return acquirerRuleResult();
  }

  // --- Page behaviour -------------------------------------------------------

  selectOrder(orderId) {
    if (Object.hasOwn(CANCEL_SLIPS, orderId)) {
      this.orderId = orderId;
      this.render();
    }
  }

  render() {
    if (!this.doc) {
      return;
    }
    this.renderLinks();
    this.renderSlips();
    this.renderDetail();
    this.renderRules();
  }

  renderLinks() {
    for (const [key, href] of Object.entries({ shopper: MAIN_SITE, modo: SIBLING_DESKS.modo, mori: SIBLING_DESKS.mori })) {
      const link = this.doc.querySelector(`[data-link="${key}"]`);
      if (link) {
        link.setAttribute("href", href);
      }
    }
    const date = this.doc.querySelector("#demo-date");
    if (date) {
      date.textContent = new Intl.DateTimeFormat("en-US", {
        timeZone: "UTC",
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric",
      }).format(new Date(`${DEMO_TODAY}T00:00:00Z`));
    }
  }

  renderSlips() {
    const list = this.doc.querySelector("#slips");
    if (!list) {
      return;
    }
    list.innerHTML = ORDER_IDS.map((id) => {
      const entry = CANCEL_SLIPS[id];
      const active = id === this.orderId;
      const badge = entry.status === "forwarded" ? ["Forwarded", "done"] : ["No slip", "warn"];
      return `
        <li>
          <button type="button" class="slip-row ${active ? "active" : ""}" data-order-id="${esc(id)}" aria-pressed="${active}">
            <span class="mono">${esc(id)}</span>
            <span class="muted">${entry.slipNo ? esc(entry.slipNo) : "—"}</span>
            <span>${esc(timeLabel(entry.receivedAt))}</span>
            <span>${esc(timeLabel(entry.forwardedAt))}</span>
            <span class="badge st-${badge[1]}">${badge[0]}</span>
          </button>
        </li>`;
    }).join("");
  }

  renderDetail() {
    const node = this.doc.querySelector("#slip-detail");
    if (!node) {
      return;
    }
    const entry = CANCEL_SLIPS[this.orderId];
    node.innerHTML = `
      <dl class="detail-grid">
        <div><dt>Order</dt><dd>${esc(entry.orderId)}</dd></div>
        <div><dt>Merchant</dt><dd>${esc(entry.merchant)}</dd></div>
        <div><dt>Cancellation slip</dt><dd>${entry.slipNo ? esc(entry.slipNo) : "None received"}</dd></div>
        <div><dt>Amount</dt><dd>${esc(money(entry.amountKrw))}</dd></div>
        <div><dt>Received from store</dt><dd>${esc(timeLabel(entry.receivedAt))}</dd></div>
        <div><dt>Forwarded to issuer</dt><dd>${esc(timeLabel(entry.forwardedAt))}</dd></div>
        <div><dt>Status</dt><dd>${esc(entry.status === "forwarded" ? "Forwarded" : "No slip received")}</dd></div>
      </dl>
      <p class="detail-note">${esc(entry.note)}</p>
      <p class="detail-note">What HANBIT Pay cannot see: whether the card issuer has posted the cancellation. That is visible only at MORI Card.</p>`;
  }

  renderRules() {
    const node = this.doc.querySelector("#rules-panel");
    if (!node) {
      return;
    }
    node.innerHTML = ACQUIRER_RULES.map((rule) => `
      <details class="rule" open>
        <summary><span class="rule-id">${esc(rule.id)}</span> ${esc(rule.title)}</summary>
        <p>${esc(rule.text)}</p>
      </details>`).join("");
  }
}

if (typeof document !== "undefined" && document.querySelector("#hanbit-app")) {
  App.page = new HanbitPage(document);
  App.page.init();
}
