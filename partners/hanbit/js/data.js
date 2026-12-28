// HANBIT Pay — fictional acquirer (PG) settlement desk. Sample data for the four demo
// cases. No real merchant, card or settlement data.

export const DEMO_TODAY = "2026-12-28";

export const ORDER_IDS = ["MODO-4821", "MODO-4707", "MODO-4829", "MODO-4802"];

export const CANCEL_SLIPS = {
  "MODO-4821": {
    orderId: "MODO-4821",
    merchant: "MODO Running",
    slipNo: "C-20261223-7781",
    amountKrw: 89000,
    receivedAt: "2026-12-23T15:10:00+09:00",
    forwardedAt: "2026-12-23T17:40:00+09:00",
    status: "forwarded",
    note: "Received from the store and forwarded to the card issuer.",
  },
  "MODO-4707": {
    orderId: "MODO-4707",
    merchant: "MODO Running",
    slipNo: "C-20261215-1092",
    amountKrw: 120000,
    receivedAt: "2026-12-15T11:05:00+09:00",
    forwardedAt: "2026-12-15T16:20:00+09:00",
    status: "forwarded",
    note: "Received from the store and forwarded to the card issuer.",
  },
  "MODO-4829": {
    orderId: "MODO-4829",
    merchant: "MODO Running",
    slipNo: null,
    amountKrw: null,
    receivedAt: null,
    forwardedAt: null,
    status: "no_slip",
    note: "No cancellation slip has arrived from the store.",
  },
  "MODO-4802": {
    orderId: "MODO-4802",
    merchant: "MODO Running",
    slipNo: "C-20261221-4407",
    amountKrw: 59000,
    receivedAt: "2026-12-21T10:20:00+09:00",
    forwardedAt: "2026-12-21T14:05:00+09:00",
    status: "forwarded",
    note: "Received from the store and forwarded to the card issuer.",
  },
};

export const ACQUIRER_RULES = [
  {
    id: "A1",
    title: "Forward by the next business day",
    text: "A cancellation slip received from a merchant by 18:00 is forwarded to the card issuer on the same business day; a slip received later is forwarded by the next business day.",
  },
  {
    id: "A2",
    title: "Posting window after forwarding",
    text: "Once HANBIT Pay forwards a cancellation slip, the card issuer's posting window is 3 business days, counted from the next business day after forwarding, excluding weekends and Korean public holidays.",
  },
  {
    id: "A3",
    title: "What the acquirer can see",
    text: "HANBIT Pay records when a cancellation slip was received and when it was forwarded. Whether the card issuer has posted the cancellation is visible only at the card issuer.",
  },
  {
    id: "A4",
    title: "No slip received",
    text: "If no cancellation slip has arrived from the store, HANBIT Pay has nothing to forward. The shopper should ask the store to issue and send it.",
  },
];

export function slipStatusResult(orderId) {
  const entry = Object.hasOwn(CANCEL_SLIPS, orderId) ? CANCEL_SLIPS[orderId] : null;
  if (!entry) {
    return { ok: false, reason: `Unknown order id "${orderId}". Known orders: ${ORDER_IDS.join(", ")}.` };
  }
  const toLabel = (iso) =>
    iso
      ? new Intl.DateTimeFormat("en-US", {
          timeZone: "Asia/Seoul",
          month: "short",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        }).format(new Date(iso))
      : null;
  return {
    ok: true,
    desk: "HANBIT Pay",
    today: DEMO_TODAY,
    orderId: entry.orderId,
    merchant: entry.merchant,
    slipNo: entry.slipNo,
    amountKrw: entry.amountKrw,
    status: entry.status,
    receivedAt: entry.receivedAt,
    receivedAtLabel: toLabel(entry.receivedAt),
    forwardedAt: entry.forwardedAt,
    forwardedAtLabel: toLabel(entry.forwardedAt),
    note: entry.note,
    caveat: "HANBIT Pay cannot see whether the card issuer has posted the cancellation.",
  };
}

export function acquirerRuleResult() {
  return {
    ok: true,
    desk: "HANBIT Pay",
    rules: ACQUIRER_RULES.map((rule) => ({ ...rule })),
    note: "Demo acquirer rules. The card issuer's posting window is also in the shopper's desk public rulebook (rule R2).",
  };
}
