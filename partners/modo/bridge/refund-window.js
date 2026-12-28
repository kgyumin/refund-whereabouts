// The refund request MODO Running shares with other agent sites, through its action
// bridge. bridge-actions.js registers it.
//
// A partner's write runs in a window on this site that the visitor sees, not in the
// partner's page: the visitor checks the order and types their address and phone here,
// and the calling assistant gets back only the reference and the amount. The address
// and phone never reach an agent, a prompt or a log.
import {
  ORDER_IDS,
  checkRefundDetails,
  expectedRefund,
  findOrder,
  makeRefundReceipt,
  refundProblem,
} from "../js/data.js";

export class RefundWindow {
  // The site allowed to request a refund through this window: the shopper's desk.
  static CALLERS = ["https://kgyumin.github.io"];

  static SITE_NAME = "MODO Running";
  static CONFIRM_LABEL = "Send refund request";

  static FIELDS = [
    { name: "address", label: "Address", type: "text", autocomplete: "street-address", maxLength: 200 },
    { name: "phone", label: "Phone", type: "tel", autocomplete: "tel", maxLength: 24 },
  ];

  static definition() {
    return {
      name: "request_refund",
      description:
        "Request a refund for one MODO Running demo order that has no cancellation slip yet. Call it only when the visitor asks to request the refund from the store. First call get_refund_slip and use its order id. A window opens on MODO Running's own site, where the visitor checks the order and types their own address and phone, so never ask for or send those. It returns only once the visitor has sent or cancelled there: with ok true, the request was received and returns its reference and amount, or ok false with the site's reason.",
      effect: "irreversible",
      availability: "bridge",
      callerOrigins: RefundWindow.CALLERS,
      confirmsInWindow: true,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["orderId"],
        properties: {
          orderId: {
            type: "string",
            enum: [...ORDER_IDS],
            description: "Order id from get_order or get_refund_slip.",
          },
        },
      },
      execute: RefundWindow.start,
    };
  }

  static start(args) {
    const order = findOrder(args.orderId);
    const problem = refundProblem(order);
    if (problem) {
      return { ok: false, reason: problem };
    }
    return new Promise((resolve) => {
      RefundWindow.showForm({ order, resolve, done: false });
    });
  }

  static showForm(state) {
    document.title = "MODO Running — Refund request";
    RefundWindow.addStyles();
    const form = RefundWindow.element("form");
    form.noValidate = true;
    const messages = {};
    const fieldset = RefundWindow.element("fieldset");
    fieldset.append(RefundWindow.element("legend", "Your details (stay on this page)"));
    for (const field of RefundWindow.FIELDS) {
      const id = `mrw-${field.name}`;
      const wrap = RefundWindow.element("div", "", "field");
      const label = RefundWindow.element("label", field.label);
      label.htmlFor = id;
      const input = document.createElement("input");
      input.id = id;
      input.name = field.name;
      input.type = field.type;
      input.autocomplete = field.autocomplete;
      input.maxLength = field.maxLength;
      input.required = true;
      const error = RefundWindow.element("p", "", "field-error");
      error.id = `mrw-${field.name}-error`;
      error.hidden = true;
      messages[field.name] = error;
      input.setAttribute("aria-describedby", error.id);
      wrap.append(label, input, error);
      fieldset.append(wrap);
    }
    const requestError = RefundWindow.element("p", "", "field-error");
    requestError.setAttribute("role", "alert");
    requestError.hidden = true;
    const actions = RefundWindow.element("div", "", "actions");
    const confirm = RefundWindow.element("button", RefundWindow.CONFIRM_LABEL, "btn primary");
    confirm.type = "submit";
    const cancel = RefundWindow.element("button", "Cancel", "btn ghost");
    cancel.type = "button";
    actions.append(confirm, cancel);
    form.append(requestError, fieldset, actions);

    const box = RefundWindow.element("main", "", "refund-window");
    box.append(
      RefundWindow.intro(),
      RefundWindow.summary(state.order),
      form,
    );
    document.body.replaceChildren(RefundWindow.header(), box);

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (state.done) {
        return;
      }
      const details = {
        address: form.elements.address.value,
        phone: form.elements.phone.value,
      };
      const errors = checkRefundDetails(state.order, details);
      for (const name of Object.keys(messages)) {
        const text = errors[name] || "";
        messages[name].textContent = text;
        messages[name].hidden = !text;
        form.elements[name].setAttribute("aria-invalid", text ? "true" : "false");
      }
      if (Object.keys(errors).length) {
        const first = form.elements[Object.keys(errors)[0]];
        first?.focus();
        return;
      }
      state.done = true;
      const receipt = makeRefundReceipt(state.order);
      box.replaceChildren(RefundWindow.confirmation(receipt));
      state.resolve({
        ok: true,
        status: receipt.status,
        reference: receipt.reference,
        orderId: receipt.orderId,
        amountKrw: receipt.amountKrw,
        requestedAt: receipt.requestedAt,
        nextStep: receipt.nextStep,
        note: "Done. The visitor checked the order and typed their address and phone in MODO Running's own window; those details were not sent to the assistant.",
      });
    });
    cancel.addEventListener("click", () => {
      if (state.done) {
        return;
      }
      state.done = true;
      box.replaceChildren(
        RefundWindow.element("h2", "Cancelled"),
        RefundWindow.element("p", "Nothing was sent. This window can be closed, and the chat carries on."),
      );
      state.resolve({ ok: false, reason: "The visitor cancelled in MODO Running's window. Nothing was sent." });
    });
  }

  static addStyles() {
    const sheet = document.createElement("link");
    sheet.rel = "stylesheet";
    sheet.href = new URL("../styles.css", import.meta.url).href;
    document.head.append(sheet);
  }

  static header() {
    const header = RefundWindow.element("header", "", "rw-header");
    header.append(RefundWindow.element("span", `${RefundWindow.SITE_NAME} · Merchant refund desk`, "rw-brand"));
    return header;
  }

  static intro() {
    const wrap = RefundWindow.element("section", "", "rw-intro");
    wrap.append(
      RefundWindow.element("h1", "Request a refund"),
      RefundWindow.element("p", "The assistant on the shopper's desk asked us to open this request. Check the order below, then type your address and phone here — not in the chat. When you send it, the chat gets only the reference and amount."),
    );
    return wrap;
  }

  static summary(order) {
    const card = RefundWindow.element("section", "", "rw-card");
    const fee = order.amountKrw - expectedRefund(order);
    const lines = [
      `Order ${order.orderId} · ${order.item}`,
      `Refund ${RefundWindow.money(expectedRefund(order))}${fee ? ` (${RefundWindow.money(order.amountKrw)} − ${RefundWindow.money(fee)} return-shipping fee under §4)` : ""}`,
      `Return received ${order.returnReceivedDate}`,
      "MODO Running will inspect the returned item and send the cancellation slip to HANBIT Pay within 5 business days of the return.",
    ];
    for (const line of lines) {
      card.append(RefundWindow.element("p", line));
    }
    return card;
  }

  static confirmation(receipt) {
    const box = RefundWindow.element("section", "", "rw-card");
    box.append(
      RefundWindow.element("h2", "Refund request received"),
      RefundWindow.element("p", `Your reference is ${receipt.reference}.`),
      RefundWindow.element("p", `Order ${receipt.orderId} · refund ${RefundWindow.money(receipt.amountKrw)}.`),
      RefundWindow.element("p", receipt.nextStep),
      RefundWindow.element("p", "The chat gets the reference and amount only, not your address or phone. You can close this window."),
    );
    return box;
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
