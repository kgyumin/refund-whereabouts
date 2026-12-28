// The read Refund Whereabouts shares with other agent sites, through its action bridge.
// The build names this file in bridge/agent-manifest.json. When another site's assistant
// calls this desk, the bridge loads this module in a hidden frame on this site's origin.
//
// Published as a public read-only service: the rulebook is already on this public site,
// so every site on the web may read it ("*"). It returns the demo rulebook only.
class BridgeActions {
  static EVERY_SITE = ["*"];

  static RULEBOOK = new URL("../rules.json", import.meta.url).href;

  static registerActions(actions) {
    actions.register(BridgeActions.getPublicRulebookAction());
  }

  static getPublicRulebookAction() {
    return {
      name: "get_public_rulebook",
      description:
        "Read Refund Whereabouts' public demo refund rulebook: parameters (3-business-day card-issuer posting window, 1 grace business day, 5-business-day store slip deadline, 2-business-day bank refund), the Korean public-holiday calendar used for business days, and rules R1–R7 with their text. Changes nothing and needs no input. The rulebook is public demo data; it is not legal advice.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: BridgeActions.readRulebook,
    };
  }

  static async readRulebook() {
    const response = await fetch(BridgeActions.RULEBOOK);
    if (!response.ok) {
      throw new Error(`The public rulebook answered ${response.status}.`);
    }
    const rulebook = await response.json();
    return {
      ok: true,
      source: "Refund Whereabouts public rulebook",
      rulebook,
    };
  }
}

export const registerActions = BridgeActions.registerActions;
