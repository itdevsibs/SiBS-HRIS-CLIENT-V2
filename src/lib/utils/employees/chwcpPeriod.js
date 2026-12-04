/**
 * CHWCP has a November 1 through October 31 fiscal year in Manila.
 * Used only for selected-period UI and defensive response verification;
 * benefit amounts always come from the authorized server calculator.
 */
export function getChwcpPeriodDates(period = "current", now = new Date()) {
  if (period !== "current" && period !== "previous") {
    throw new TypeError("Invalid CHWCP coverage period.");
  }

  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "numeric",
  }).formatToParts(now);
  const part = (key) => Number(parts.find((item) => item.type === key)?.value);
  const year = part("year");
  const month = part("month");
  const fiscalYear = (month >= 11 ? year : year - 1) -
    (period === "previous" ? 1 : 0);

  return {
    start: `${fiscalYear}-11-01`,
    end: `${fiscalYear + 1}-10-31`,
  };
}

export function matchesChwcpPeriod(coverage, period, now = new Date()) {
  const expected = getChwcpPeriodDates(period, now);
  return coverage?.fiscalPeriod?.start === expected.start &&
    coverage?.fiscalPeriod?.end === expected.end;
}
