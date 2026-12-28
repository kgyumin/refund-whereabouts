// The actions MORI Card shares with other agent sites, through its action bridge.
// bridge/agent-manifest.json names this module. When the shopper's desk calls this
// network, its browser loads this module in a hidden frame on MORI Card's origin, with
// no page. The two reads use the same data and result shapes as the page's own
// site-actions.js. The dispute is in dispute-window.js and opens in MORI Card's own
// window, where the cardholder confirms; its case reference returns as private context.
import { ORDER_IDS, cardRuleResult, postingStatusResult } from "../js/data.js";
import { DisputeWindow } from "./dispute-window.js";

class BridgeActions {
  // The sites allowed to read this desk's sample data: the shopper's desk, exactly.
  static CALLERS = ["https://kgyumin.github.io"];

  static registerActions(actions) {
    actions.register(BridgeActions.getPostingStatusAction());
    actions.register(BridgeActions.getCardRuleAction());
    actions.register(DisputeWindow.definition());
  }

  static getPostingStatusAction() {
    return {
      name: "get_posting_status",
      description:
        "Read MORI Card's posting status for one demo order: original charge, whether a cancellation slip arrived, whether the cancellation was posted (amount and time), whether the statement was charged, and whether a bank-account refund happened. Changes nothing.",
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
      execute: (args) => postingStatusResult(args.orderId),
    };
  }

  static getCardRuleAction() {
    return {
      name: "get_card_rule",
      description:
        "Read the MORI Card issuer rules C1–C4: the 3-business-day posting window, what a partial cancellation posts, the 2-business-day bank-account refund after posting, and how disputes work. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.CALLERS,
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => cardRuleResult(),
    };
  }
}

export const registerActions = BridgeActions.registerActions;
