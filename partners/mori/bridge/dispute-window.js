// The dispute MORI Card shares with other agent sites, through its action bridge.
// bridge-actions.js registers it.
//
// A dispute is a write, so the runtime runs it in a window on MORI Card's own origin that
// the visitor sees. The visitor checks the order, amount and reason there and confirms;
// the case reference goes back as private context (sly_data), so the visitor's chat shows
// it to them and no model sees it.
import { DISPUTE_REASONS, ORDER_IDS, POSTINGS, disputeProblem, makeDisputeReceipt, reasonLabel } from "../js/data.js";

export class DisputeWindow {
  // The site allowed to file a dispute through this window: the shopper's desk.
  static CALLERS = ["https://kgyumin.github.io"];

  static SITE_NAME = "MORI Card";
  static CONFIRM_LABEL = "File dispute";

  static definition() {
    return {
      name: "request_dispute",
      description:
        "File a cardholder dispute for one MORI Card demo order whose cancellation slip was forwarded but whose posting window has passed without a posting. Call it only when the visitor asks to file a dispute. First call get_posting_status and use its order id. A window opens on MORI Card's own site, where the visitor checks the order, amount and reason and confirms. Returns, once the visitor has filed or cancelled there, with ok true the status and amount, or ok false with the site's reason. The case reference is private context: the visitor's chat shows it to them, so never ask for it or invent one.",
      effect: "irreversible",
      availability: "bridge",
      callerOrigins: DisputeWindow.CALLERS,
      confirmsInWindow: true,
      slyData: {
        writes: ["dispute_ref"],
      },
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["orderId", "reason"],
        properties: {
          orderId: {
            type: "string",
            enum: [...ORDER_IDS],
            description: "Order id from get_posting_status.",
          },
          reason: {
            type: "string",
            enum: DISPUTE_REASONS.map((entry) => entry.value),
            description: "Why the cardholder disputes the posting: cancel_not_posted (default), short_amount or other.",
          },
        },
      },
      execute: DisputeWindow.start,
    };
  }

  static start(args) {
    const problem = disputeProblem(args.orderId);
    if (problem) {
      return { ok: false, reason: problem };
    }
    const reason = DISPUTE_REASONS.some((entry) => entry.value === args.reason) ? args.reason : "cancel_not_posted";
    return new Promise((resolve) => {
      DisputeWindow.showWindow({ order: POSTINGS[args.orderId], reason, resolve, done: false });
    });
  }

  static showWindow(state) {
    document.title = "MORI Card — Dispute";
    DisputeWindow.addStyles();
    const box = DisputeWindow.element("main", "", "dispute-window");
    const card = DisputeWindow.element("section", "", "rw-card");
    for (const line of [
      `Order ${state.order.orderId} · ${state.order.merchant}`,
      `Disputed amount ${DisputeWindow.money(state.order.amountKrw)}`,
      `Original charge ${DisputeWindow.money(state.order.amountKrw)} · ${state.order.capturedAt.slice(0, 10)}`,
      `Reason: ${reasonLabel(state.reason)}`,
      state.order.statementCharged ? "The statement for this purchase was already charged." : "The statement for this purchase was not charged.",
      "The case reference will appear in the shopper's chat privately — no chat assistant sees it.",
    ]) {
      card.append(DisputeWindow.element("p", line));
    }
    const error = DisputeWindow.element("p", "", "field-error");
    error.setAttribute("role", "alert");
    error.hidden = true;
    const actions = DisputeWindow.element("div", "", "actions");
    const confirm = DisputeWindow.element("button", DisputeWindow.CONFIRM_LABEL, "btn primary");
    confirm.type = "button";
    const cancel = DisputeWindow.element("button", "Cancel", "btn ghost");
    cancel.type = "button";
    actions.append(confirm, cancel);
    box.append(
      DisputeWindow.element("h1", "File a cardholder dispute"),
      DisputeWindow.element("p", "MORI Card's own window. The assistant on the shopper's desk asked us to open this for you; nothing is filed until you confirm here."),
      card,
      error,
      actions,
    );
    document.body.replaceChildren(DisputeWindow.header(), box);

    confirm.addEventListener("click", () => {
      if (state.done) {
        return;
      }
      state.done = true;
      const receipt = makeDisputeReceipt(state.order.orderId, state.reason);
      const done = DisputeWindow.element("section", "", "rw-card");
      done.append(
        DisputeWindow.element("h2", "Dispute filed"),
        DisputeWindow.element("p", `Case ${receipt.caseRef} · order ${receipt.orderId} · ${DisputeWindow.money(receipt.amountKrw)}.`),
        DisputeWindow.element("p", receipt.nextStep),
        DisputeWindow.element("p", "The case reference was sent to your chat privately. You can close this window."),
      );
      box.replaceChildren(done);
      state.resolve({
        ok: true,
        status: receipt.status,
        orderId: receipt.orderId,
        amountKrw: receipt.amountKrw,
        reason: receipt.reason,
        filedAt: receipt.filedAt,
        note: "Done. The cardholder confirmed the dispute in MORI Card's own window. The case reference is private context: the visitor sees it in their chat, not you.",
        sly_data: { dispute_ref: receipt.caseRef },
      });
    });
    cancel.addEventListener("click", () => {
      if (state.done) {
        return;
      }
      state.done = true;
      box.replaceChildren(
        DisputeWindow.element("h2", "Cancelled"),
        DisputeWindow.element("p", "No dispute was filed. This window can be closed, and the chat carries on."),
      );
      state.resolve({ ok: false, reason: "The visitor cancelled in MORI Card's window. No dispute was filed." });
    });
  }

  static addStyles() {
    const sheet = document.createElement("link");
    sheet.rel = "stylesheet";
    sheet.href = new URL("../styles.css", import.meta.url).href;
    document.head.append(sheet);
  }

  static header() {
    const header = DisputeWindow.element("header", "", "rw-header");
    header.append(DisputeWindow.element("span", `${DisputeWindow.SITE_NAME} · Cardholder desk`, "rw-brand"));
    return header;
  }

  static money(krw) {
    return "₩" + new Intl.NumberFormat("en-US").format(krw);
  }

  static element(tag, text, className = "") {
    const element = document.createElement(tag);
    if (text !== undefined) {
      element.textContent = text;
    }
    if (className) {
      element.className = className;
    }
    return element;
  }
}
