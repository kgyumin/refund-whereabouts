// MODO Running merchant refund console — page controller.
// The page works without the assistant: order list, order detail, policy clauses and the
// store's own refund-request form (address and phone are typed here and never given to an
// agent). The same read methods are wrapped as site actions in site-actions.js.

import {
  DEMO_TODAY,
  ORDER_IDS,
  POLICY_CLAUSES,
  checkRefundDetails,
  expectedRefund,
  findOrder,
  makeRefundReceipt,
  orderResult,
  policyFeefor,
  policyResult,
  refundProblem,
  slipResult,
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
  return "₩" + new Intl.NumberFormat("en-US").format(krw);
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

export class ModoPage {
  constructor(doc) {
    this.doc = doc;
    this.orderId = ORDER_IDS[0];
    this.requests = [];
  }

  init() {
    if (!this.doc) {
      return;
    }
    this.doc.querySelector("#orders")?.addEventListener("click", (event) => {
      const row = event.target.closest?.("[data-order-id]");
      if (row) {
        this.selectOrder(row.getAttribute("data-order-id"));
      }
    });
    this.doc.querySelector("#refund-form")?.addEventListener("submit", (event) => {
      event.preventDefault();
      this.submitRefundForm();
    });
    this.render();
  }

  currentOrder() {
    return findOrder(this.orderId) || findOrder(ORDER_IDS[0]);
  }

  // --- Operations wrapped by site-actions.js --------------------------------

  getOrder(orderId) {
    return orderResult(orderId || this.orderId);
  }

  getPolicy() {
    return policyResult();
  }

  getRefundSlip(orderId) {
    return slipResult(orderId);
  }

  // --- Page behaviour -------------------------------------------------------

  selectOrder(orderId) {
    if (findOrder(orderId)) {
      this.orderId = orderId;
      this.render();
    }
  }

  submitRefundForm() {
    const order = this.currentOrder();
    const form = this.doc.querySelector("#refund-form");
    const address = form.elements.address.value;
    const phone = form.elements.phone.value;
    const message = this.doc.querySelector("#refund-message");
    const problem = refundProblem(order);
    if (problem) {
      message.textContent = problem;
      message.hidden = false;
      return { ok: false, reason: problem };
    }
    const errors = checkRefundDetails(order, { address, phone });
    for (const name of ["address", "phone"]) {
      const line = this.doc.querySelector(`#err-${name}`);
      if (line) {
        line.textContent = errors[name] || "";
        line.hidden = !errors[name];
      }
    }
    if (Object.keys(errors).length) {
      message.textContent = "Check the fields above. Nothing was sent.";
      message.hidden = false;
      return { ok: false, reason: Object.values(errors).join(" ") };
    }
    const receipt = makeRefundReceipt(order);
    this.requests.unshift(receipt);
    message.hidden = true;
    this.renderReceipt();
    return { ok: true, receipt };
  }

  render() {
    if (!this.doc) {
      return;
    }
    this.renderOrders();
    this.renderDetail();
    this.renderPolicy();
    this.renderReceipt();
    this.renderLinks();
  }

  renderLinks() {
    for (const [key, href] of Object.entries({ shopper: MAIN_SITE, hanbit: SIBLING_DESKS.hanbit, mori: SIBLING_DESKS.mori })) {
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

  renderOrders() {
    const list = this.doc.querySelector("#orders");
    if (!list) {
      return;
    }
    list.innerHTML = ORDER_IDS.map((id) => {
      const order = findOrder(id);
      const active = id === this.orderId;
      const badge = order.slip ? ["Slip issued", "done"] : ["In progress", "active"];
      return `
        <li>
          <button type="button" class="order-row ${active ? "active" : ""}" data-order-id="${esc(id)}" aria-pressed="${active}">
            <span class="order-id">${esc(id)}</span>
            <span class="order-item">${esc(order.item)}</span>
            <span class="order-amount">${esc(money(order.amountKrw))}</span>
            <span class="badge st-${badge[1]}">${badge[0]}</span>
          </button>
        </li>`;
    }).join("");
  }

  renderDetail() {
    const node = this.doc.querySelector("#order-detail");
    if (!node) {
      return;
    }
    const order = this.currentOrder();
    const slip = order.slip;
    node.innerHTML = `
      <dl class="detail-grid">
        <div><dt>Order</dt><dd>${esc(order.orderId)}</dd></div>
        <div><dt>Item</dt><dd>${esc(order.item)}</dd></div>
        <div><dt>Paid</dt><dd>${esc(order.paidDate)}</dd></div>
        <div><dt>Amount</dt><dd>${esc(money(order.amountKrw))}</dd></div>
        <div><dt>Return received</dt><dd>${esc(order.returnReceivedDate)}</dd></div>
        <div><dt>Refund status</dt><dd>${order.slip ? "Cancellation slip issued" : "Refund in progress — no slip yet"}</dd></div>
        <div><dt>Refund amount</dt><dd>${esc(money(expectedRefund(order)))}${policyFeefor(order) ? ` (${esc(money(order.amountKrw))} − ${esc(money(policyFeefor(order)))} under §4)` : ""}</dd></div>
        <div><dt>Cancellation slip</dt><dd>${slip ? `${esc(slip.slipNo)} · ${esc(timeLabel(slip.issuedAt))}` : "None"}</dd></div>
      </dl>
      <p class="detail-note">${esc(order.note)}</p>`;
  }

  renderPolicy() {
    const node = this.doc.querySelector("#policy-panel");
    if (!node) {
      return;
    }
    node.innerHTML = POLICY_CLAUSES.map((clause) => `
      <details class="clause" ${clause.code ? "open" : ""}>
        <summary><span class="clause-id">${esc(clause.clauseId)}</span> ${esc(clause.title)}${clause.feeKrw ? ` · ${esc(money(clause.feeKrw))}` : ""}</summary>
        <p>${esc(clause.text)}</p>
      </details>`).join("");
  }

  renderReceipt() {
    const node = this.doc.querySelector("#refund-panel");
    if (!node) {
      return;
    }
    const order = this.currentOrder();
    const problem = refundProblem(order);
    const latest = this.requests.find((entry) => entry.orderId === order.orderId);
    if (problem) {
      node.innerHTML = `
        <p class="refund-note">${esc(problem)}</p>
        ${latest ? this.receiptHtml(latest) : ""}`;
      return;
    }
    node.innerHTML = `
      <p class="refund-note">No cancellation slip has been issued yet. Fill in your details on this MODO Running page — an assistant on another site never sees them.</p>
      <form id="refund-form" novalidate>
        <label for="refund-address">Address</label>
        <input id="refund-address" name="address" type="text" autocomplete="street-address" maxlength="200" required>
        <p class="field-error" id="err-address" hidden></p>
        <label for="refund-phone">Phone</label>
        <input id="refund-phone" name="phone" type="tel" autocomplete="tel" maxlength="24" required>
        <p class="field-error" id="err-phone" hidden></p>
        <p class="field-error" id="refund-message" role="alert" hidden></p>
        <button type="submit" class="btn primary">Request refund</button>
      </form>
      ${latest ? this.receiptHtml(latest) : ""}`;
    // The submit listener was on the form replaced above: bind the fresh form.
    this.doc.querySelector("#refund-form")?.addEventListener("submit", (event) => {
      event.preventDefault();
      this.submitRefundForm();
    });
  }

  receiptHtml(receipt) {
    return `
      <div class="receipt">
        <p class="receipt-title">Refund request received</p>
        <dl class="detail-grid">
          <div><dt>Reference</dt><dd>${esc(receipt.reference)}</dd></div>
          <div><dt>Order</dt><dd>${esc(receipt.orderId)}</dd></div>
          <div><dt>Refund</dt><dd>${esc(money(receipt.amountKrw))}</dd></div>
          <div><dt>Status</dt><dd>${esc(receipt.status.replaceAll("_", " "))}</dd></div>
        </dl>
        <p class="detail-note">${esc(receipt.nextStep)}</p>
      </div>`;
  }
}

if (typeof document !== "undefined" && document.querySelector("#modo-app")) {
  App.page = new ModoPage(document);
  App.page.init();
}
