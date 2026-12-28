// Registers the MORI Card cardholder desk's page reads with the agent runtime.
// Only the names in agent-manifest.json actions.agentTools become model tools, called
// website_<name>. "request_dispute" is shared through the action bridge only (see
// bridge/bridge-actions.js): a dispute is filed in MORI Card's own window, after the
// visitor confirms there.
import { App } from "./js/app.js";
import { ORDER_IDS } from "./js/data.js";

const ORDER_ID_SCHEMA = {
  type: "string",
  enum: [...ORDER_IDS],
  description: "Order id from this card issuer desk, e.g. MODO-4821.",
};

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.getPostingStatusAction());
    actions.register(SiteActions.getCardRuleAction());
  }

  static getPostingStatusAction() {
    return {
      name: "get_posting_status",
      description:
        "Read MORI Card's posting status for one demo order: original charge, whether a cancellation slip arrived, whether the cancellation was posted (amount and time), whether the statement was charged, and whether a bank-account refund happened. Call it before answering about a posting.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: { orderId: ORDER_ID_SCHEMA },
        required: ["orderId"],
        additionalProperties: false,
      },
      execute: (args) => App.page.getPostingStatus(args.orderId),
    };
  }

  static getCardRuleAction() {
    return {
      name: "get_card_rule",
      description:
        "Read the MORI Card issuer rules C1–C4: the 3-business-day posting window (weekends and Korean public holidays skipped), what a partial cancellation posts, the 2-business-day bank-account refund after posting when the statement was already charged, and how disputes work. Changes nothing.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getCardRule(),
    };
  }
}

export const registerActions = SiteActions.registerActions;
