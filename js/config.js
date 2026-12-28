// Where the three fictional partner desks live. One line, so the deploy step can rewrite
// the hub origin (scripts/set-origins.mjs) together with the network files.
export const PARTNER_HUB = "https://kgyumin.github.io/refund-whereabouts/partners";

export const PARTNER_DESKS = [
  {
    key: "modo",
    name: "MODO Running",
    role: "Store · merchant refund desk",
    network: `${PARTNER_HUB}/modo/refund_desk`,
    page: `${PARTNER_HUB}/modo/`,
    summary: "Issues the cancellation slip, holds the return policy and takes refund requests.",
  },
  {
    key: "hanbit",
    name: "HANBIT Pay",
    role: "Acquirer (PG) · settlement desk",
    network: `${PARTNER_HUB}/hanbit/acquirer_desk`,
    page: `${PARTNER_HUB}/hanbit/`,
    summary: "Receives the cancellation slip from the store and forwards it to the card issuer.",
  },
  {
    key: "mori",
    name: "MORI Card",
    role: "Card issuer · cardholder desk",
    network: `${PARTNER_HUB}/mori/card_desk`,
    page: `${PARTNER_HUB}/mori/`,
    summary: "Posts the cancellation to the card statement and takes disputes in its own window.",
  },
];
