import { Stat } from "./models";

/* How the templates write money, rates, days, months, quarters and changes. */

const whole = new Map<string, Intl.NumberFormat>();

/** An amount of whole cents in whole units of its currency, such as "$12,400". */
export function money(cents: number | null, currency: string = "USD"): string {
  if (cents === null) {
    return "n/a";
  }

  const code = currency || "USD";
  let formatter = whole.get(code);

  if (!formatter) {
    formatter = new Intl.NumberFormat("en-US", { style: "currency", currency: code, maximumFractionDigits: 0 });
    whole.set(code, formatter);
  }

  return formatter.format(cents / 100);
}

const cents = new Map<string, Intl.NumberFormat>();

/**
 * An amount of whole cents with its cents written, such as "$12,400.67". A
 * statement uses it when one of its amounts is not a whole unit, so the
 * amounts a person reads add up as written.
 */
export function moneyWithCents(amount: number, currency: string = "USD"): string {
  const code = currency || "USD";
  let formatter = cents.get(code);

  if (!formatter) {
    formatter = new Intl.NumberFormat("en-US", { style: "currency", currency: code });
    cents.set(code, formatter);
  }

  return formatter.format(amount / 100);
}

const counts = new Intl.NumberFormat("en-US");

/** A count such as "1,204". */
export function count(value: number | null): string {
  return value === null ? "n/a" : counts.format(value);
}

/** A count of deals in words: "1 deal", "12 deals". */
export function dealsText(value: number): string {
  return value === 1 ? "1 deal" : `${count(value)} deals`;
}

const tenths = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });

/** A number of days in words: "1 day", "34 days", "34.5 days", "-1 day". */
export function daysText(value: number): string {
  return Math.abs(value) === 1 ? `${value} day` : `${tenths.format(value)} days`;
}

/** A fraction as a percentage with one decimal: 0.054 is "5.4%". */
export function percent(rate: number | null): string {
  return rate === null ? "n/a" : `${(rate * 100).toFixed(1)}%`;
}

const MONTH: Intl.DateTimeFormatOptions = { month: "short", year: "2-digit", timeZone: "UTC" };

/** A month such as "2026-12" as "Dec 26". */
export function monthName(month: string): string {
  return new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-US", MONTH);
}

const MONTH_LONG: Intl.DateTimeFormatOptions = { month: "long", year: "numeric", timeZone: "UTC" };

/** A month such as "2026-08" in words: "August 2026". */
export function monthLong(month: string): string {
  return new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-US", MONTH_LONG);
}

/** A quarter such as "2026-Q4" as "Q4 2026". */
export function quarterName(quarter: string): string {
  return `${quarter.slice(5)} ${quarter.slice(0, 4)}`;
}

const DAY: Intl.DateTimeFormatOptions = { dateStyle: "medium", timeZone: "UTC" };

/** A day such as "2026-12-14" as "Dec 14, 2026", or "" for none. */
export function dayName(day: string | null): string {
  if (!day) {
    return "";
  }

  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", DAY);
}

function signed(text: string, value: number): string {
  return value > 0 ? `+${text}` : text;
}

/**
 * The change of a money Stat from the period before, as a percentage of
 * the earlier number: "+4.2% from last month". period is the words for the
 * period before. It is "" when there is no earlier number to compare with.
 */
export function relativeChange(stat: Stat, period: string): string {
  if (stat.change === null || !stat.previous) {
    return "";
  }

  const rate = stat.change / stat.previous;

  return `${signed(percent(rate), rate)} from ${period}`;
}

/** The change of a rate Stat in percentage points: "-0.8 pts from last quarter". */
export function pointChange(stat: Stat, period: string): string {
  if (stat.change === null) {
    return "";
  }

  const points = stat.change * 100;

  return `${signed(points.toFixed(1), points)} pts from ${period}`;
}

/** The change of a Stat counted in days: "-3 days from last quarter". */
export function dayChange(stat: Stat, period: string): string {
  if (stat.change === null) {
    return "";
  }

  return `${signed(daysText(stat.change), stat.change)} from ${period}`;
}

/**
 * Whether a change is good news, bad news or neither, as the tone of a
 * StatCard from @elements/ui. `higherIsBetter` is false for the days a win
 * takes.
 */
export function changeTone(stat: Stat, higherIsBetter: boolean = true): "good" | "bad" | "neutral" {
  if (stat.change === null || stat.change === 0) {
    return "neutral";
  }

  return stat.change > 0 === higherIsBetter ? "good" : "bad";
}

/** The name the pages write for a loss reason, with words for the deals lost with none recorded. */
export function reasonName(reason: string | null): string {
  return reason === null ? "No reason recorded" : reason;
}
