// Refund Whereabouts — deterministic refund-clock rule engine.
//
// This module is pure code: it reads structured fields only (dates, amounts, booleans,
// enums) plus the numbers and holiday dates in rules.json. No prose, model output or
// partner text ever enters a verdict. Every date, due date, business-day count and
// amount the agent may mention comes from evaluateCase().

const DAY_MS = 86400000;

export const VERDICTS = Object.freeze({
  WAIT: "WAIT",
  ASK_STORE: "ASK_STORE",
  FILE_DISPUTE: "FILE_DISPUTE",
  EXPLAINED: "EXPLAINED",
});

export const VERDICT_META = Object.freeze({
  WAIT: {
    label: "WAIT",
    tone: "wait",
    title: "Still inside the window",
    icon: "clock",
  },
  ASK_STORE: {
    label: "ASK_STORE",
    tone: "ask",
    title: "Ask the store first",
    icon: "store",
  },
  FILE_DISPUTE: {
    label: "FILE_DISPUTE",
    tone: "dispute",
    title: "The window has passed — file a dispute",
    icon: "alert",
  },
  EXPLAINED: {
    label: "EXPLAINED",
    tone: "explained",
    title: "Nothing is missing",
    icon: "check",
  },
});

// ---------------------------------------------------------------------------
// Date helpers. All plain dates are "YYYY-MM-DD" in the demo timezone (Asia/Seoul).
// ---------------------------------------------------------------------------

export function parseDate(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value ?? ""));
  if (!m) {
    return null;
  }
  const date = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return Number.isNaN(date.getTime()) ? null : date;
}

export function toDateString(date) {
  return date.toISOString().slice(0, 10);
}

export function addDays(dateStr, days) {
  const date = parseDate(dateStr);
  if (!date) {
    throw new Error(`Invalid date: ${dateStr}`);
  }
  date.setUTCDate(date.getUTCDate() + days);
  return toDateString(date);
}

export function weekdayOf(dateStr) {
  const date = parseDate(dateStr);
  return date ? date.getUTCDay() : null; // 0 = Sunday
}

export function weekdayLabel(dateStr) {
  const date = parseDate(dateStr);
  if (!date) {
    return "";
  }
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

export function shortDateLabel(dateStr) {
  const date = parseDate(dateStr);
  if (!date) {
    return "";
  }
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(date);
}

export function timeLabel(iso) {
  if (!iso) {
    return "";
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Seoul",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

export function dateOf(iso) {
  // Demo timestamps are ISO strings with the +09:00 offset, so the local date is the
  // first ten characters.
  return typeof iso === "string" && /^\d{4}-\d{2}-\d{2}/.test(iso) ? iso.slice(0, 10) : null;
}

export function money(krw) {
  if (typeof krw !== "number" || !Number.isFinite(krw)) {
    return "";
  }
  return "₩" + new Intl.NumberFormat("en-US").format(krw);
}

// ---------------------------------------------------------------------------
// Business days and Korean public holidays
// ---------------------------------------------------------------------------

export function isHoliday(dateStr, holidays) {
  return Boolean(holidays && Object.hasOwn(holidays, dateStr));
}

export function isBusinessDay(dateStr, holidays) {
  const weekday = weekdayOf(dateStr);
  if (weekday === null || weekday === 0 || weekday === 6) {
    return false;
  }
  return !isHoliday(dateStr, holidays);
}

export function nextBusinessDay(dateStr, holidays) {
  let cursor = dateStr;
  for (let i = 0; i < 400; i += 1) {
    cursor = addDays(cursor, 1);
    if (isBusinessDay(cursor, holidays)) {
      return cursor;
    }
  }
  throw new Error("No business day found within 400 days.");
}

// The nth business day strictly after startStr (n >= 1).
export function addBusinessDays(startStr, n, holidays) {
  let cursor = startStr;
  let counted = 0;
  for (let i = 0; i < 2000 && counted < n; i += 1) {
    cursor = addDays(cursor, 1);
    if (isBusinessDay(cursor, holidays)) {
      counted += 1;
    }
  }
  if (counted < n) {
    throw new Error("Business-day count overran its limit.");
  }
  return cursor;
}

// Business days in the half-open range (fromStr, toStr].
export function countBusinessDaysBetween(fromStr, toStr, holidays) {
  if (toStr <= fromStr) {
    return 0;
  }
  let count = 0;
  let cursor = fromStr;
  for (let i = 0; i < 4000 && cursor < toStr; i += 1) {
    cursor = addDays(cursor, 1);
    if (cursor <= toStr && isBusinessDay(cursor, holidays)) {
      count += 1;
    }
  }
  return count;
}

// Every business day in the window after startStr, for the posting-window chips.
export function businessDaysAfter(startStr, n, holidays) {
  const days = [];
  let cursor = startStr;
  while (days.length < n) {
    cursor = nextBusinessDay(cursor, holidays);
    days.push(cursor);
  }
  return days;
}

// ---------------------------------------------------------------------------
// Rule engine
// ---------------------------------------------------------------------------

function pickRule(rulebook, ids) {
  const byId = new Map((rulebook.rules || []).map((rule) => [rule.id, rule]));
  return ids
    .map((id) => byId.get(id))
    .filter(Boolean)
    .map((rule) => ({ id: rule.id, title: rule.title, text: rule.text }));
}

function skippedDays(start, end, holidays) {
  const skipped = [];
  if (!start || !end || end <= start) {
    return skipped;
  }
  let cursor = start;
  for (let i = 0; i < 40 && cursor < end; i += 1) {
    cursor = addDays(cursor, 1);
    if (cursor < end && !isBusinessDay(cursor, holidays)) {
      skipped.push(cursor);
    }
  }
  return skipped;
}

function windowDays(forwardedDate, n, holidays, today) {
  return businessDaysAfter(forwardedDate, n, holidays).map((date, index) => ({
    day: index + 1,
    date,
    dateLabel: shortDateLabel(date),
    state: date < today ? "past" : date === today ? "today" : "future",
  }));
}

/**
 * Compute the refund verdict for one case.
 *
 * @param {object} caseRec A case record from js/cases.js (structured fields only).
 * @param {object} rulebook The parsed rules.json.
 * @param {string} [todayOverride] Override for the demo date, for tests.
 * @returns {object} The verdict, the three clocks, cited rules and dates.
 */
export function evaluateCase(caseRec, rulebook, todayOverride) {
  const p = rulebook.parameters;
  const holidays = rulebook.businessDay.holidays || {};
  const today = todayOverride || rulebook.demoToday;
  const merchant = caseRec.order.merchant;
  const amount = caseRec.order.amountKrw;
  const refundAmount = caseRec.cancel?.refundAmountKrw ?? amount;
  const store = caseRec.store || {};
  const acq = caseRec.acquirer || {};
  const iss = caseRec.issuer || {};
  const ret = caseRec.return || {};
  const policy = caseRec.policy || null;
  const hasPolicyFee = Boolean(policy && Number.isInteger(policy.feeKrw) && policy.feeKrw > 0);
  const expectedRefund = hasPolicyFee ? amount - policy.feeKrw : amount;

  const slipIssuedDate = dateOf(store.slipIssuedAt);
  const forwardedDate = dateOf(acq.forwardedAt);
  const receivedDate = dateOf(acq.receivedAt);
  const postedDate = dateOf(iss.cancelPostedAt);
  const dueTime = p.dueLocalTime;

  const clocks = {
    store: {
      key: "store",
      name: "Store",
      status: "idle",
      statusLabel: "No slip yet",
      at: null,
      atLabel: "",
      detail: "",
    },
    acquirer: {
      key: "acquirer",
      name: "Acquirer (PG)",
      status: "idle",
      statusLabel: "Waiting for the slip",
      at: null,
      atLabel: "",
      detail: "",
    },
    issuer: {
      key: "issuer",
      name: "Card issuer",
      status: "idle",
      statusLabel: "Nothing posted",
      at: null,
      atLabel: "",
      detail: "",
    },
  };

  const result = {
    caseId: caseRec.id,
    orderId: caseRec.order.id,
    merchant,
    amountKrw: amount,
    today,
    todayLabel: weekdayLabel(today),
    computedBy: "deterministic-rule-engine",
    rulebookId: rulebook.id,
    rulebookVersion: rulebook.version,
    verdict: null,
    tone: null,
    title: null,
    headline: "",
    action: "",
    nextCheckDate: null,
    nextCheckLabel: null,
    dueDate: null,
    dueLabel: null,
    dueTime,
    graceUntil: null,
    graceUntilLabel: null,
    overdueBusinessDays: 0,
    storeDeadline: null,
    storeDeadlineLabel: null,
    postingWindow: null,
    money: {
      amountKrw: amount,
      expectedRefundKrw: expectedRefund,
      requestedRefundKrw: refundAmount,
      postedAmountKrw: iss.postedAmountKrw ?? null,
      deductionKrw: hasPolicyFee ? policy.feeKrw : 0,
      formula: null,
    },
    ruleIds: [],
    rules: [],
    clocks: [clocks.store, clocks.acquirer, clocks.issuer],
    factsUsed: {
      order_id: caseRec.order.id,
      amount_krw: amount,
      paid_date: caseRec.order.paidDate,
      return_date: ret.receivedDate ?? null,
      slip_no: store.slipNo ?? null,
    },
  };

  const finish = (verdict, fields) => {
    Object.assign(result, fields);
    const meta = VERDICT_META[verdict];
    result.verdict = verdict;
    result.tone = meta.tone;
    result.title = meta.title;
    result.rules = pickRule(rulebook, result.ruleIds);
    return result;
  };

  // --- Store clock ---------------------------------------------------------
  if (store.slipNo && slipIssuedDate) {
    clocks.store.status = "done";
    clocks.store.statusLabel = "Slip issued";
    clocks.store.at = store.slipIssuedAt;
    clocks.store.atLabel = timeLabel(store.slipIssuedAt);
    clocks.store.detail = `${store.slipNo} · ${money(refundAmount)}`;
  }

  // --- Acquirer clock ------------------------------------------------------
  if (forwardedDate) {
    clocks.acquirer.status = "done";
    clocks.acquirer.statusLabel = "Forwarded to issuer";
    clocks.acquirer.at = acq.forwardedAt;
    clocks.acquirer.atLabel = timeLabel(acq.forwardedAt);
    clocks.acquirer.detail = receivedDate
      ? `Received ${timeLabel(acq.receivedAt)} → forwarded ${timeLabel(acq.forwardedAt)}`
      : `Forwarded ${timeLabel(acq.forwardedAt)}`;
  } else if (receivedDate) {
    clocks.acquirer.status = "active";
    clocks.acquirer.statusLabel = "Received — not forwarded yet";
    clocks.acquirer.at = acq.receivedAt;
    clocks.acquirer.atLabel = timeLabel(acq.receivedAt);
    clocks.acquirer.detail = "The posting clock starts when the slip is forwarded.";
  }

  // --- R1: same-day approval void -----------------------------------------
  if (caseRec.cancel?.kind === "approval_cancel") {
    const paidDate = caseRec.order.paidDate;
    clocks.store.status = "done";
    clocks.store.statusLabel = "Cancelled at the store";
    clocks.store.at = store.slipIssuedAt || null;
    clocks.store.atLabel = store.slipIssuedAt ? timeLabel(store.slipIssuedAt) : "";
    clocks.store.detail = "Full cancellation on the payment date.";
    clocks.acquirer.status = "done";
    clocks.acquirer.statusLabel = "No slip needed";
    clocks.acquirer.detail = "The approval was voided before capture.";
    clocks.issuer.status = "done";
    clocks.issuer.statusLabel = "Approval cancelled";
    clocks.issuer.detail = "Nothing was posted to the statement.";
    result.ruleIds = ["R1"];
    return finish(VERDICTS.EXPLAINED, {
      headline: "The approval was cancelled — nothing to wait for",
      action: `This was a full cancellation on the payment date (${weekdayLabel(paidDate)}), before the payment was captured. The approval itself was voided, so there is no posting window and no refund to trace. The hold disappears on its own.`,
    });
  }

  // --- R5: store has not sent the slip ------------------------------------
  if (!store.slipNo || !slipIssuedDate) {
    const storeDeadline = addBusinessDays(ret.receivedDate, p.storeSlipBusinessDays, holidays);
    const storeLateDays = countBusinessDaysBetween(storeDeadline, today, holidays);
    result.storeDeadline = storeDeadline;
    result.storeDeadlineLabel = weekdayLabel(storeDeadline);
    if (today <= storeDeadline) {
      const nextCheck = storeLateDays > 0 ? today : nextBusinessDay(storeDeadline, holidays);
      clocks.store.status = "active";
      clocks.store.statusLabel = "Refund in progress";
      clocks.store.detail = `No cancellation slip yet. The store has until ${weekdayLabel(storeDeadline)} (${p.storeSlipBusinessDays} business days after the return was received).`;
      clocks.acquirer.detail = "Waiting for the store to issue a slip.";
      clocks.issuer.detail = "No cancellation slip has arrived yet.";
      result.nextCheckDate = nextCheck;
      result.nextCheckLabel = weekdayLabel(nextCheck);
      result.ruleIds = ["R5", "R3"];
      return finish(VERDICTS.WAIT, {
        headline: "Still inside the store's window",
        action: `The store received the return on ${weekdayLabel(ret.receivedDate)}. It has until ${weekdayLabel(storeDeadline)} (${p.storeSlipBusinessDays} business days) to issue the cancellation slip. Check again on ${weekdayLabel(nextCheck)}.`,
      });
    }
    clocks.store.status = "overdue";
    clocks.store.statusLabel = "Slip not sent";
    clocks.store.detail = `No cancellation slip. The store's ${p.storeSlipBusinessDays}-business-day deadline was ${weekdayLabel(storeDeadline)}.`;
    clocks.acquirer.status = "idle";
    clocks.acquirer.statusLabel = "Waiting for the slip";
    clocks.acquirer.detail = "The acquirer cannot forward a slip the store has not issued.";
    clocks.issuer.status = "idle";
    clocks.issuer.statusLabel = "Nothing posted";
    clocks.issuer.detail = "The card issuer has no cancellation slip to post yet.";
    result.overdueBusinessDays = storeLateDays;
    result.ruleIds = ["R5", "R3"];
    return finish(VERDICTS.ASK_STORE, {
      headline: "Ask the store to send the cancellation slip",
      action: `The store received the return on ${weekdayLabel(ret.receivedDate)} but has not issued a cancellation slip within ${p.storeSlipBusinessDays} business days (deadline ${weekdayLabel(storeDeadline)} — now ${storeLateDays} business day${storeLateDays === 1 ? "" : "s"} late). Ask ${merchant} to issue and send the slip. You can use the store's own refund window to request it; your address and phone stay in that window.`,
    });
  }

  // --- Slip issued: fill the store clock ----------------------------------
  if (clocks.store.status === "idle") {
    clocks.store.status = "done";
    clocks.store.statusLabel = "Slip issued";
    clocks.store.at = store.slipIssuedAt;
    clocks.store.atLabel = timeLabel(store.slipIssuedAt);
    clocks.store.detail = `${store.slipNo} · ${money(refundAmount)}`;
  }

  // --- No forwarding time yet ---------------------------------------------
  if (!forwardedDate) {
    const forwardDeadline = receivedDate ? addBusinessDays(receivedDate, 1, holidays) : null;
    clocks.issuer.detail = "No cancellation slip has arrived yet.";
    result.nextCheckDate = tickAfter(today);
    result.nextCheckLabel = weekdayLabel(result.nextCheckDate);
    result.ruleIds = ["R2", "R3"];
    return finish(VERDICTS.WAIT, {
      headline: receivedDate ? "The acquirer has not forwarded the slip yet" : "The acquirer has not received the slip yet",
      action: receivedDate
        ? `The cancellation slip ${store.slipNo} reached the acquirer on ${weekdayLabel(receivedDate)}, and the acquirer forwards received slips by the next business day (${weekdayLabel(forwardDeadline)}). The 3-business-day posting window starts only when it is forwarded. Check again on ${weekdayLabel(result.nextCheckDate)}.`
        : `The store issued cancellation slip ${store.slipNo} on ${weekdayLabel(slipIssuedDate)}. The posting window starts when the acquirer forwards it to the card issuer. Check again on ${weekdayLabel(result.nextCheckDate)}.`,
    });
  }

  // --- R2/R3/R4: the issuer posting window --------------------------------
  const issuerDays = p.issuerPostingBusinessDays;
  const dueDate = addBusinessDays(forwardedDate, issuerDays, holidays);
  const overdue = countBusinessDaysBetween(dueDate, today, holidays);
  const graceUntil = nextBusinessDay(dueDate, holidays);
  const nextAfterDue = nextBusinessDay(dueDate, holidays);
  const nextAfterGrace = nextBusinessDay(graceUntil, holidays);
  const days = windowDays(forwardedDate, issuerDays, holidays, today);
  const skipped = skippedDays(forwardedDate, graceUntil, holidays);
  const skippedText = skipped.length
    ? ` Skipped: ${skipped.map((date) => `${shortDateLabel(date)}${isHoliday(date, holidays) ? " (" + holidays[date] + ")" : ""}`).join(", ")}.`
    : "";

  result.dueDate = dueDate;
  result.dueLabel = weekdayLabel(dueDate);
  result.graceUntil = graceUntil;
  result.graceUntilLabel = weekdayLabel(graceUntil);
  result.overdueBusinessDays = overdue;
  result.postingWindow = {
    forwardedDate,
    forwardedLabel: weekdayLabel(forwardedDate),
    days,
    dueDate,
    dueLabel: weekdayLabel(dueDate),
    dueTime,
    skipped: skipped.map((date) => ({ date, label: shortDateLabel(date), holiday: isHoliday(date, holidays) ? holidays[date] : null })),
  };

  // Issuer clock baseline
  if (iss.cancelPosted) {
    clocks.issuer.status = "done";
    clocks.issuer.statusLabel = "Cancel posted";
    clocks.issuer.at = iss.cancelPostedAt;
    clocks.issuer.atLabel = timeLabel(iss.cancelPostedAt);
    clocks.issuer.detail = `${money(iss.postedAmountKrw)} posted ${timeLabel(iss.cancelPostedAt)}`;
  } else {
    clocks.issuer.status = overdue > 0 ? "overdue" : "active";
    clocks.issuer.statusLabel = overdue > 0 ? "Not posted — overdue" : "Not posted yet";
    clocks.issuer.detail =
      overdue > 0
        ? `Due ${shortDateLabel(dueDate)} ${dueTime} · ${overdue} business day${overdue === 1 ? "" : "s"} late`
        : `Due ${shortDateLabel(dueDate)} ${dueTime}`;
  }

  // --- Issuer has posted ---------------------------------------------------
  if (iss.cancelPosted) {
    const posted = iss.postedAmountKrw;
    if (posted === expectedRefund && (!hasPolicyFee || refundAmount === expectedRefund)) {
      if (hasPolicyFee) {
        const formula = `${money(amount)} − ${money(policy.feeKrw)} = ${money(posted)}`;
        result.money.formula = formula;
        result.ruleIds = ["R7", "R2"];
        return finish(VERDICTS.EXPLAINED, {
          headline: "The deduction matches the store's policy",
          action: `${merchant} deducted ${money(policy.feeKrw)} under policy ${policy.clauseId} (${policy.title}) and the card issuer posted ${money(posted)} on ${weekdayLabel(postedDate)}. The arithmetic is ${formula}. Nothing is missing, so there is nothing to dispute.`,
        });
      }
      // Full refund posted. If the card bill was already charged, R6 gives 2 business
      // days for the bank-account refund.
      if (iss.statementCharged && !iss.accountRefunded) {
        const refundDue = addBusinessDays(postedDate, p.bankRefundBusinessDays, holidays);
        const bankLate = countBusinessDaysBetween(refundDue, today, holidays);
        if (today <= refundDue) {
          const nextCheck = nextBusinessDay(refundDue, holidays);
          clocks.issuer.status = "active";
          clocks.issuer.statusLabel = "Posted — bank refund pending";
          clocks.issuer.detail = `${money(posted)} posted ${timeLabel(iss.cancelPostedAt)} · bank refund due by ${shortDateLabel(refundDue)}`;
          result.nextCheckDate = nextCheck;
          result.nextCheckLabel = weekdayLabel(nextCheck);
          result.ruleIds = ["R6", "R2"];
          return finish(VERDICTS.WAIT, {
            headline: "Posted — the bank refund is on its way",
            action: `The card issuer posted the cancellation of ${money(posted)} on ${weekdayLabel(postedDate)}. The card bill for this purchase was already charged, so the refund should reach your linked bank account by ${weekdayLabel(refundDue)} (${p.bankRefundBusinessDays} business days after posting). Check again on ${weekdayLabel(nextCheck)}.`,
          });
        }
        result.ruleIds = ["R6", "R4"];
        return finish(VERDICTS.FILE_DISPUTE, {
          headline: "The bank-account refund is late",
          action: `The cancellation of ${money(posted)} was posted on ${weekdayLabel(postedDate)}, but the bank-account refund has not arrived by ${weekdayLabel(refundDue)} — ${bankLate} business day${bankLate === 1 ? "" : "s"} late. File a dispute with the card issuer.`,
        });
      }
      result.ruleIds = ["R2"];
      return finish(VERDICTS.EXPLAINED, {
        headline: "Refund complete — nothing to do",
        action: `The card issuer posted the cancellation of ${money(posted)} on ${weekdayLabel(postedDate)}${iss.accountRefunded ? " and the refund reached your linked bank account" : ""}. ${iss.statementCharged ? "" : "The credit will appear on your card statement."}`.trim(),
      });
    }
    // Posted, but the amount is not what the structured rules expect.
    const shortfall = (expectedRefund ?? amount) - (typeof posted === "number" ? posted : 0);
    result.ruleIds = hasPolicyFee ? ["R2", "R7"] : ["R2"];
    return finish(VERDICTS.FILE_DISPUTE, {
      headline: "The posted amount does not match the rules",
      action: `The card issuer posted ${money(posted)} on ${weekdayLabel(postedDate)}, but the expected amount is ${money(expectedRefund)}${hasPolicyFee ? ` (${money(amount)} − policy fee ${money(policy.feeKrw)} under ${policy.clauseId})` : ""}. The gap is ${money(shortfall > 0 ? shortfall : 0)}. File a dispute with the card issuer.`,
    });
  }

  // --- Issuer has not posted ----------------------------------------------
  if (today <= dueDate) {
    const nextCheck = nextAfterDue;
    result.nextCheckDate = nextCheck;
    result.nextCheckLabel = weekdayLabel(nextCheck);
    result.ruleIds = ["R2", "R3", "R4"];
    return finish(VERDICTS.WAIT, {
      headline: `Still on time — wait until ${shortDateLabel(dueDate)} ${dueTime}`,
      action: `The acquirer forwarded the cancellation slip on ${weekdayLabel(forwardedDate)}. The card issuer has ${issuerDays} business days: ${days.map((d) => d.dateLabel).join(", ")} — due ${weekdayLabel(dueDate)} ${dueTime}.${skippedText} Today is ${weekdayLabel(today)}, so the issuer is still inside the window. Check again on ${weekdayLabel(nextCheck)}.`,
    });
  }

  if (overdue <= p.graceBusinessDays) {
    const nextCheck = nextAfterGrace;
    clocks.issuer.status = "active";
    clocks.issuer.statusLabel = "Grace day";
    clocks.issuer.detail = `Due ${shortDateLabel(dueDate)} ${dueTime} · one grace business day (${shortDateLabel(graceUntil)})`;
    result.nextCheckDate = nextCheck;
    result.nextCheckLabel = weekdayLabel(nextCheck);
    result.ruleIds = ["R2", "R3", "R4"];
    return finish(VERDICTS.WAIT, {
      headline: "One business day of grace — wait one more day",
      action: `The ${weekdayLabel(dueDate)} ${dueTime} due date has passed. This demo rulebook gives one business day of grace, through ${weekdayLabel(graceUntil)}. If the cancellation is still not posted after that, file a dispute. Check again on ${weekdayLabel(nextCheck)}.`,
    });
  }

  result.ruleIds = ["R2", "R3", "R4"];
  return finish(VERDICTS.FILE_DISPUTE, {
    headline: "Overdue at the card issuer — file a dispute",
    action: `The acquirer forwarded the cancellation slip on ${weekdayLabel(forwardedDate)}. The card issuer's ${issuerDays}-business-day window ended on ${weekdayLabel(dueDate)} ${dueTime}, and the cancellation is still not posted — ${overdue} business days late.${skippedText} File a dispute with the card issuer using the evidence pack.`,
  });
}

function tickAfter(today) {
  return addDays(today, 1);
}

export function verdictMeta(verdict) {
  return VERDICT_META[verdict] || null;
}
