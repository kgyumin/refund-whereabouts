// MORI Card cardholder posting console — page controller.
// Shows the issuer's own view: original charge, cancellation posting status, statement
// and bank refund. Its own dispute form files a dispute on this page and shows the case
// reference. Works without the assistant; the same reads are wrapped in site-actions.js.

import {
  CARD_RULES,
  DEMO_TODAY,
  DISPUTE_REASONS,
  ORDER_IDS,
  POSTINGS,
  cardRuleResult,
  disputeProblem,
  makeDisputeReceipt,
  postingStatusResult,
} from "./data.js";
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

function money(krw) {
  return typeof krw === "number" ? "₩" + new Intl.NumberFormat("en-US").format(krw) : "—";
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

export class MoriPage {
  constructor(doc) {
    this.doc = doc;
    this.orderId = ORDER_IDS[0];
    this.disputes = [];
  }

  init() {
    if (!this.doc) {
      return;
    }
    this.doc.querySelector("#postings")?.addEventListener("click", (event) => {
      const row = event.target.closest?.("[data-order-id]");
      if (row) {
        this.selectOrder(row.getAttribute("data-order-id"));
      }
    });
    this.render();
  }

  // --- Operations wrapped by site-actions.js --------------------------------

  getPostingStatus(orderId) {
    return postingStatusResult(orderId || this.orderId);
  }

  getCardRule() {
    return cardRuleResult();
  }

  // --- Page behaviour -------------------------------------------------------

  selectOrder(orderId) {
    if (Object.hasOwn(POSTINGS, orderId)) {
      this.orderId = orderId;
      this.render();
    }
  }

  submitDisputeForm() {
    const orderId = this.orderId;
    const select = this.doc.querySelector("#dispute-reason");
    const reason = select ? select.value : "cancel_not_posted";
    const problem = disputeProblem(orderId);
    const message = this.doc.querySelector("#dispute-message");
    if (problem) {
      if (message) {
        message.textContent = problem;
        message.hidden = false;
      }
      return { ok: false, reason: problem };
    }
    const receipt = makeDisputeReceipt(orderId, reason);
    this.disputes.unshift(receipt);
    this.renderDisputePanel();
    return { ok: true, receipt };
  }

  render() {
    if (!this.doc) {
      return;
    }
    this.renderLinks();
    this.renderPostings();
    this.renderDetail();
    this.renderRules();
    this.renderDisputePanel();
  }

  renderLinks() {
    for (const [key, href] of Object.entries({ shopper: MAIN_SITE, modo: SIBLING_DESKS.modo, hanbit: SIBLING_DESKS.hanbit })) {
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

  renderPostings() {
    const list = this.doc.querySelector("#postings");
    if (!list) {
      return;
    }
    list.innerHTML = ORDER_IDS.map((id) => {
      const entry = POSTINGS[id];
      const active = id === this.orderId;
      const posted = entry.cancelPosted;
      const badge = posted ? ["Posted", "done"] : entry.slipReceived ? ["Not posted", "warn"] : ["No slip", "idle"];
      return `
        <li>
          <button type="button" class="posting-row ${active ? "active" : ""}" data-order-id="${esc(id)}" aria-pressed="${active}">
            <span class="mono">${esc(id)}</span>
            <span>${esc(money(entry.amountKrw))}</span>
            <span>${posted ? esc(money(entry.postedAmountKrw)) : "—"}</span>
            <span>${entry.statementCharged ? "Charged" : "Not charged"}</span>
            <span class="badge st-${badge[1]}">${badge[0]}</span>
          </button>
        </li>`;
    }).join("");
  }

  renderDetail() {
    const node = this.doc.querySelector("#posting-detail");
    if (!node) {
      return;
    }
    const entry = POSTINGS[this.orderId];
    node.innerHTML = `
      <dl class="detail-grid">
        <div><dt>Order</dt><dd>${esc(entry.orderId)}</dd></div>
        <div><dt>Merchant</dt><dd>${esc(entry.merchant)}</dd></div>
        <div><dt>Original charge</dt><dd>${esc(money(entry.amountKrw))} · ${esc(timeLabel(entry.capturedAt))}</dd></div>
        <div><dt>Cancellation slip received</dt><dd>${entry.slipReceived ? "Yes — from the acquirer" : "No"}</dd></div>
        <div><dt>Cancellation posted</dt><dd>${entry.cancelPosted ? `${esc(money(entry.postedAmountKrw))} · ${esc(timeLabel(entry.cancelPostedAt))}` : "Not posted yet"}</dd></div>
        <div><dt>Statement charged</dt><dd>${entry.statementCharged ? "Yes" : "No"}</dd></div>
        <div><dt>Bank account refund</dt><dd>${entry.accountRefunded ? "Credited" : "Not needed yet"}</dd></div>
      </dl>
      <p class="detail-note">${esc(entry.note)}</p>`;
  }

  renderRules() {
    const node = this.doc.querySelector("#card-rules");
    if (!node) {
      return;
    }
    node.innerHTML = CARD_RULES.map((rule) => `
      <details class="rule" open>
        <summary><span class="rule-id">${esc(rule.id)}</span> ${esc(rule.title)}</summary>
        <p>${esc(rule.text)}</p>
      </details>`).join("");
  }

  renderDisputePanel() {
    const node = this.doc.querySelector("#dispute-panel");
    if (!node) {
      return;
    }
    const orderId = this.orderId;
    const problem = disputeProblem(orderId);
    const latest = this.disputes.find((entry) => entry.orderId === orderId);
    if (problem) {
      node.innerHTML = `
        <p class="dispute-note">${esc(problem)}</p>
        ${latest ? this.receiptHtml(latest) : ""}`;
      return;
    }
    const entry = POSTINGS[orderId];
    const options = DISPUTE_REASONS.map((reason) => `<option value="${esc(reason.value)}">${esc(reason.label)}</option>`).join("");
    node.innerHTML = `
      <p class="dispute-note">This is MORI Card's own window for a cardholder dispute. Check the order and amount, choose a reason, then confirm — the case reference appears here and goes to the shopper's chat privately.</p>
      <form id="dispute-form" novalidate>
        <dl class="dispute-summary">
          <div><dt>Order</dt><dd>${esc(entry.orderId)} · ${esc(entry.merchant)}</dd></div>
          <div><dt>Amount in dispute</dt><dd>${esc(money(entry.amountKrw))}</dd></div>
        </dl>
        <label for="dispute-reason">Reason</label>
        <select id="dispute-reason" name="reason">${options}</select>
        <p class="field-error" id="dispute-message" role="alert" hidden></p>
        <button type="submit" class="btn primary">File dispute</button>
      </form>
      ${latest ? this.receiptHtml(latest) : ""}`;
    this.doc.querySelector("#dispute-form")?.addEventListener("submit", (event) => {
      event.preventDefault();
      this.submitDisputeForm();
    });
  }

  receiptHtml(receipt) {
    return `
      <div class="receipt">
        <p class="receipt-title">Dispute received</p>
        <dl class="detail-grid">
          <div><dt>Case reference</dt><dd>${esc(receipt.caseRef)}</dd></div>
          <div><dt>Order</dt><dd>${esc(receipt.orderId)}</dd></div>
          <div><dt>Amount</dt><dd>${esc(money(receipt.amountKrw))}</dd></div>
          <div><dt>Reason</dt><dd>${esc(receipt.reasonLabel)}</dd></div>
        </dl>
        <p class="detail-note">${esc(receipt.nextStep)}</p>
      </div>`;
  }
}

if (typeof document !== "undefined" && document.querySelector("#mori-app")) {
  App.page = new MoriPage(document);
  App.page.init();
}
