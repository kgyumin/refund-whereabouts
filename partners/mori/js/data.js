// MORI Card — fictional card issuer (cardholder desk). Sample data for the four demo
// cases. No real cardholder, card or statement data.

export const DEMO_TODAY = "2026-12-28";

export const ORDER_IDS = ["MODO-4821", "MODO-4707", "MODO-4829", "MODO-4802"];

export const POSTINGS = {
  "MODO-4821": {
    orderId: "MODO-4821",
    merchant: "MODO Running",
    amountKrw: 89000,
    capturedAt: "2026-12-18T18:00:00+09:00",
    slipReceived: true,
    status: "posting_pending",
    cancelPosted: false,
    cancelPostedAt: null,
    postedAmountKrw: null,
    statementCharged: false,
    accountRefunded: false,
    note: "The acquirer forwarded a cancellation slip. No posting yet.",
  },
  "MODO-4707": {
    orderId: "MODO-4707",
    merchant: "MODO Running",
    amountKrw: 120000,
    capturedAt: "2026-12-08T19:00:00+09:00",
    slipReceived: true,
    status: "posting_pending",
    cancelPosted: false,
    cancelPostedAt: null,
    postedAmountKrw: null,
    statementCharged: true,
    accountRefunded: false,
    note: "No cancellation posted. The statement for this purchase was already charged.",
  },
  "MODO-4829": {
    orderId: "MODO-4829",
    merchant: "MODO Running",
    amountKrw: 45000,
    capturedAt: "2026-12-12T21:00:00+09:00",
    slipReceived: false,
    status: "no_slip_received",
    cancelPosted: false,
    cancelPostedAt: null,
    postedAmountKrw: null,
    statementCharged: false,
    accountRefunded: false,
    note: "No cancellation slip has been received from the acquirer.",
  },
  "MODO-4802": {
    orderId: "MODO-4802",
    merchant: "MODO Running",
    amountKrw: 62000,
    capturedAt: "2026-12-14T18:30:00+09:00",
    slipReceived: true,
    status: "posted",
    cancelPosted: true,
    cancelPostedAt: "2026-12-24T09:10:00+09:00",
    postedAmountKrw: 59000,
    statementCharged: false,
    accountRefunded: false,
    note: "Partial cancellation posted: ₩59,000 of ₩62,000.",
  },
};

export const CARD_RULES = [
  {
    id: "C1",
    title: "Posting window: 3 business days",
    text: "A cancellation slip forwarded by the acquirer is posted within 3 business days, counted from the next business day after forwarding. Business days are Monday–Friday, excluding Korean public holidays. The due time is 18:00 on the due date.",
  },
  {
    id: "C2",
    title: "What is posted",
    text: "A full cancellation reverses the original charge. A partial cancellation posts only the amount on the cancellation slip — for example, the order amount minus a return-shipping fee the store's policy states.",
  },
  {
    id: "C3",
    title: "Refund after the statement is charged",
    text: "If the card bill for the purchase was already charged when the cancellation is posted, the posted amount is refunded to the linked bank account within 2 business days after posting.",
  },
  {
    id: "C4",
    title: "Disputes",
    text: "A cardholder can file a dispute when a cancellation slip has been forwarded and the posting window has passed without a posting. The dispute is filed in MORI Card's own window, where the cardholder confirms the amount and reason. MORI Card returns a case reference.",
  },
];

export const DISPUTE_REFS = {
  "MODO-4821": "MORI-D-20261228-0416",
  "MODO-4707": "MORI-D-20261228-0417",
  "MODO-4829": "MORI-D-20261228-0418",
  "MODO-4802": "MORI-D-20261228-0419",
};

export const DISPUTE_REASONS = [
  { value: "cancel_not_posted", label: "Cancellation not posted after the posting window" },
  { value: "short_amount", label: "Posted amount is lower than expected" },
  { value: "other", label: "Other" },
];

function labelTime(iso) {
  if (!iso) {
    return null;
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

export function postingStatusResult(orderId) {
  const entry = Object.hasOwn(POSTINGS, orderId) ? POSTINGS[orderId] : null;
  if (!entry) {
    return { ok: false, reason: `Unknown order id "${orderId}". Known orders: ${ORDER_IDS.join(", ")}.` };
  }
  return {
    ok: true,
    desk: "MORI Card",
    today: DEMO_TODAY,
    orderId: entry.orderId,
    merchant: entry.merchant,
    amountKrw: entry.amountKrw,
    capturedAt: entry.capturedAt,
    capturedAtLabel: labelTime(entry.capturedAt),
    slipReceived: entry.slipReceived,
    status: entry.status,
    cancelPosted: entry.cancelPosted,
    cancelPostedAt: entry.cancelPostedAt,
    cancelPostedAtLabel: labelTime(entry.cancelPostedAt),
    postedAmountKrw: entry.postedAmountKrw,
    statementCharged: entry.statementCharged,
    accountRefunded: entry.accountRefunded,
    note: entry.note,
  };
}

export function cardRuleResult() {
  return {
    ok: true,
    desk: "MORI Card",
    rules: CARD_RULES.map((rule) => ({ ...rule })),
    note: "Demo card-issuer rules. The shopper's desk public rulebook also states them as R2 and R6.",
  };
}

export function disputeProblem(orderId) {
  const entry = Object.hasOwn(POSTINGS, orderId) ? POSTINGS[orderId] : null;
  if (!entry) {
    return `Unknown order id "${orderId}". Known orders: ${ORDER_IDS.join(", ")}.`;
  }
  if (entry.cancelPosted) {
    return "The cancellation is already posted for this order. No dispute is needed.";
  }
  if (!entry.slipReceived) {
    return "MORI Card has not received a cancellation slip for this order. Ask the store to send the slip first.";
  }
  return null;
}

export function reasonLabel(reason) {
  return DISPUTE_REASONS.find((entry) => entry.value === reason)?.label || "Cancellation not posted after the posting window";
}

export function makeDisputeReceipt(orderId, reason) {
  const entry = POSTINGS[orderId];
  return {
    caseRef: DISPUTE_REFS[orderId] || "MORI-D-20261228-0499",
    orderId,
    merchant: entry.merchant,
    amountKrw: entry.amountKrw,
    reason: reason || "cancel_not_posted",
    reasonLabel: reasonLabel(reason),
    status: "dispute_received",
    filedAt: "2026-12-28T14:30:00+09:00",
    nextStep: "MORI Card opens a dispute case and contacts the acquirer. Keep the evidence pack sealed on the shopper's desk.",
  };
}
