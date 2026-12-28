// The reads HANBIT Pay shares with other agent sites, through its action bridge.
// bridge/agent-manifest.json names this module. When the shopper's desk calls this
// network, its browser loads this module in a hidden frame on HANBIT Pay's origin, with
// no page. It uses the same data and result shapes as the page's site-actions.js.
import { ORDER_IDS, acquirerRuleResult, slipStatusResult } from "../js/data.js";

class BridgeActions {
  // The sites allowed to read this desk's sample data: the shopper's desk, exactly.
  static CALLERS = ["https://kgyumin.github.io"];

  static registerActions(actions) {
    actions.register(BridgeActions.getCancelSlipStatusAction());
    actions.register(BridgeActions.getAcquirerRuleAction());
  }

  static getCancelSlipStatusAction() {
    return {
      name: "get_cancel_slip_status",
      description:
        "Read HANBIT Pay's record of one cancellation slip: slip number, when it was received from the store, when it was forwarded to the card issuer, and its status (or that no slip has arrived). It cannot see whether the card issuer posted the cancellation. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.CALLERS,
      inputSchema: {
        type: "object",
        properties: {
          orderId: { type: "string", enum: [...ORDER_IDS], description: "Order id, e.g. MODO-4821." },
        },
        required: ["orderId"],
        additionalProperties: false,
      },
      execute: (args) => slipStatusResult(args.orderId),
    };
  }

  static getAcquirerRuleAction() {
    return {
      name: "get_acquirer_rule",
      description:
        "Read the HANBIT Pay acquirer rules A1–A4: forwarding deadline, the 3-business-day card-issuer posting window after forwarding, what the acquirer can see, and what happens when no slip arrived. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.CALLERS,
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => acquirerRuleResult(),
    };
  }
}

export const registerActions = BridgeActions.registerActions;
