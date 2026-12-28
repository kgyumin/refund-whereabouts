// Privacy guard for Refund Whereabouts.
//
// The allow-list below is the only data that may cross an origin. Everything else the
// visitor keeps in the browser (card digits, phone, address, name, email) never enters
// a site action result, a partner request, a prompt or a trace.

export const ALLOWED_SHARE_FIELDS = Object.freeze([
  "order_id",
  "amount_krw",
  "paid_date",
  "return_date",
  "slip_no",
]);

export const PRIVATE_VAULT_FIELDS = Object.freeze([
  "card_last4",
  "phone",
  "address",
  "full_name",
  "email",
]);

export const MAX_PARTNER_REQUEST_CHARS = 140; // the consent card shows the first 140

// Read the allow-listed fields out of one case record. Returns exactly these five keys.
export function allowListedFacts(caseRec) {
  return {
    order_id: caseRec?.order?.id ?? null,
    amount_krw: caseRec?.order?.amountKrw ?? null,
    paid_date: caseRec?.order?.paidDate ?? null,
    return_date: caseRec?.return?.receivedDate ?? null,
    slip_no: caseRec?.store?.slipNo ?? null,
  };
}

// Keep only allow-listed keys (used on any private-context payload before it could be
// forwarded, and on standards-shaped sly_data objects).
export function filterSlyPayload(payload) {
  const out = {};
  if (!payload || typeof payload !== "object") {
    return out;
  }
  for (const key of ALLOWED_SHARE_FIELDS) {
    if (Object.hasOwn(payload, key) && payload[key] !== null && payload[key] !== undefined) {
      out[key] = payload[key];
    }
  }
  return out;
}

// True when any private value appears anywhere in the given JSON-like value.
export function containsPrivateData(value, vault) {
  const secrets = Object.values(vault || {})
    .filter((entry) => typeof entry === "string" && entry.length >= 3)
    .map((entry) => entry.toLowerCase());
  if (!secrets.length) {
    return false;
  }
  const haystack = JSON.stringify(value ?? null).toLowerCase();
  return secrets.some((secret) => haystack.includes(secret));
}

/**
 * Build the short text the calling agent puts in a partner request (or on the consent
 * card). It is made from the allow-list only and never includes private vault fields or
 * any prose returned by a partner.
 *
 * @param {object} caseRec One case from js/cases.js.
 * @param {string} topic "store" | "acquirer" | "issuer"
 * @returns {string} A request shorter than 140 characters.
 */
export function buildPartnerRequest(caseRec, topic) {
  const facts = allowListedFacts(caseRec);
  const parts = [`Order ${facts.order_id}`, "refund status"];
  if (topic === "store") {
    parts.push(`paid ${facts.paid_date}`, `returned ${facts.return_date}`);
    if (facts.slip_no) {
      parts.push(`slip ${facts.slip_no}`);
    }
  } else if (topic === "acquirer") {
    if (facts.slip_no) {
      parts.push(`slip ${facts.slip_no}`);
    }
    parts.push(`paid ${facts.paid_date}`);
  } else {
    parts.push(`amount ${facts.amount_krw} KRW`, `paid ${facts.paid_date}`);
  }
  const text = parts.join(", ") + ".";
  return text.length <= MAX_PARTNER_REQUEST_CHARS ? text : text.slice(0, MAX_PARTNER_REQUEST_CHARS - 1) + "…";
}

// What the privacy panel and website_get_private_vault_status report: field names only,
// never values.
export function vaultStatus(sharedLog = []) {
  return {
    keptInBrowser: [...PRIVATE_VAULT_FIELDS],
    allowedToShare: [...ALLOWED_SHARE_FIELDS],
    sharedThisSession: sharedLog.filter((field) => ALLOWED_SHARE_FIELDS.includes(field)),
    valuesExported: false,
    note: "Only field names are reported here. The values in the private vault never leave the browser.",
  };
}

// Canonical JSON with sorted keys, so the same evidence always hashes the same way.
export function canonicalJson(value) {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return "[" + value.map(canonicalJson).join(",") + "]";
  }
  const keys = Object.keys(value).sort();
  return "{" + keys.map((key) => JSON.stringify(key) + ":" + canonicalJson(value[key])).join(",") + "}";
}
