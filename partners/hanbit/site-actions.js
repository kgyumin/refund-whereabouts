// Registers the HANBIT Pay acquirer desk's page reads with the agent runtime.
// Only the names in agent-manifest.json actions.agentTools become model tools, called
// website_<name>. The same two reads are shared through the action bridge.
import { App } from "./js/app.js";
import { ORDER_IDS } from "./js/data.js";

const ORDER_ID_SCHEMA = {
  type: "string",
  enum: [...ORDER_IDS],
  description: "Order id from this acquirer desk, e.g. MODO-4821.",
};

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.getCancelSlipStatusAction());
    actions.register(SiteActions.getAcquirerRuleAction());
  }

  static getCancelSlipStatusAction() {
    return {
      name: "get_cancel_slip_status",
      description:
        "Read HANBIT Pay's record of one cancellation slip: the slip number, when the acquirer received it from the store, when it forwarded it to the card issuer, and its status (or that no slip has arrived). It cannot see whether the card issuer posted the cancellation. Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: { orderId: ORDER_ID_SCHEMA },
        required: ["orderId"],
        additionalProperties: false,
      },
      execute: (args) => App.page.getCancelSlipStatus(args.orderId),
    };
  }

  static getAcquirerRuleAction() {
    return {
      name: "get_acquirer_rule",
      description:
        "Read the HANBIT Pay acquirer rules A1–A4: forwarding deadline (next business day), the 3-business-day card-issuer posting window after forwarding, what the acquirer can and cannot see, and what happens when no slip arrived. Changes nothing.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getAcquirerRule(),
    };
  }
}

export const registerActions = SiteActions.registerActions;
