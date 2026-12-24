import {
  ClosedDeal,
  ClosedTotals,
  Day,
  ExpectedDeal,
  Forecast,
  ForecastFigures,
  ForecastMonth,
  ForecastQuarter,
  LossReason,
  Month,
  MonthDetail,
  OpenDeal,
  OwnerForecast,
  OwnerMonth,
  OwnerName,
  OwnerTotals,
  Overview,
  Paged,
  Quarter,
  SalesFacts,
  StageConversion,
  StagePipeline,
  StaleDeal,
  Stat,
  WonMonth,
} from "./models";

/**
 * The math of every metric, as pure functions over plain arrays. Nothing
 * here reads a database, a hook or the clock: each function is given the
 * deals and the day to compute for, so a test can check it with rows
 * written by hand.
 *
 * Three rules hold everywhere:
 *
 * - An amount is a deal's full amountCents. A weighted amount is
 *   amountCents times probability divided by 100, rounded to a whole cent
 *   for each deal and then added, so the weighted amounts of the owners add
 *   up to the weighted amount of the team.
 * - A deal is won or lost on its closedOn, and counts in the month and the
 *   quarter of that day.
 * - A quarter is a calendar quarter.
 */

/**
 * What each number of the pages is, in a sentence or two, as the functions
 * below work it out. A page shows the sentence behind the info button of
 * the number's card, of its row or of its table. A sentence changes with
 * its function.
 *
 * Each sentence says what happened in the business first and how it is
 * counted second, and can be read alone, because a person opens one at a
 * time: none explains a term with the term itself.
 */
export const ABOUT = {
  openPipeline:
    "Every deal your team is still working, at its full amount, added up. A deal leaves this number on the day it is won or lost.",
  weightedPipeline:
    "Each open deal's amount multiplied by the chance a deal in its stage is won, added up. A $10,000 deal in a stage with a 40% chance counts as $4,000.",
  wonThisMonth:
    "Deals your team closed as won from the first of this month through today, at their full amounts. The percentage under the amount compares it with all of last month.",
  wonThisQuarter:
    "Deals your team closed as won from the first day of this calendar quarter through today, at their full amounts. The percentage under the amount compares it with all of last quarter.",
  winRate:
    "Of the deals that closed this quarter, the share your team won: deals won divided by deals won plus deals lost. Open deals are left out. The last line of the card is the same share by amount.",
  averageWon:
    "What one win is worth on average: the amounts of the deals won this quarter, added up and divided by how many were won.",
  salesCycle:
    "How long a win takes: the days from the day a deal was created to the day it was won, for deals won this quarter. The median is shown, not the average, so one very slow deal does not skew it.",
  wonSoFar:
    "For each month, the deals already closed as won on a day in that month, at their full amounts. A month that has not begun has none.",
  openExpected:
    "For each month, the deals still being worked whose expected close day falls in that month, at their full amounts. This amount is shown and is not added into the forecast.",
  weightedOpen:
    "For each month, the open deals expected to close in that month, each counted at its amount multiplied by the chance a deal in its stage is won.",
  forecast:
    "What a month should bring in: the amount already won in it, plus its open deals, each counted at its amount multiplied by the chance a deal in its stage is won.",
  forecastByOwner:
    "Each person's forecast for a month: what they have already won in it, plus their open deals expected to close in it, each counted at its amount multiplied by its stage's chance of winning. The rows add up to the team's forecast.",
  pipelineByStage:
    "The open deals in each stage today, at their full amounts, in the order a deal moves through the stages.",
  wonByMonth:
    "The full amounts of the deals won in each of the last 12 calendar months, this month included. This month counts up to today.",
  conversion:
    "Of the deals that entered each stage in the last 12 calendar months, the share that later reached a later stage or were won. Deals that entered recently may still move on.",
  lossReasons:
    "Why deals were lost in the last 12 calendar months: each reason recorded on a lost deal, with how many deals it cost and their full amounts. The most frequent comes first.",
};

/**
 * What a stale deal is, for the limit of days the list was made with. It is
 * the sentence behind the info button of the stale deals list.
 */
export function aboutStaleDeals(days: number = STALE_DAYS): string {
  return `Open deals that may be slipping: nothing has been logged on them for ${days} days or more, or their expected close day has passed. The deals with the largest amounts come first.`;
}

/** The months the won by month chart shows, and how far back a month has a page. */
export const WON_MONTHS = 12;

/** The quarters of the forecast: the quarter of the day and the one after it. */
export const FORECAST_QUARTERS = 2;

/** The days without activity after which an open deal is stale, unless a caller says otherwise. */
export const STALE_DAYS = 30;

/** The most stale deals the overview lists on one page of its list. */
export const STALE_PAGE_SIZE = 8;

/** The most rows a table shows on one page. */
export const PAGE_SIZE = 25;

/** The name the pages write for the deals nobody owns. */
export const UNASSIGNED = "Unassigned";

/** The value of the forecast page's `owner` query for the deals nobody owns. */
export const NO_OWNER = "none";

/* Two digits of a month or a day of the month: "03" for 3. */
function two(value: number): string {
  return String(value).padStart(2, "0");
}

/**
 * The calendar day of a time on the app server's clock, "2026-12-22". The
 * day is the server's local day, in the time zone its process runs in, so
 * it is the day a page of the app prints for the same moment. A string
 * that is already a day is returned as it is.
 */
export function dayOf(at: Date | string): Day {
  if (typeof at === "string" && /^\d{4}-\d{2}-\d{2}$/.test(at)) {
    return at;
  }

  const time = new Date(at);

  return `${time.getFullYear()}-${two(time.getMonth() + 1)}-${two(time.getDate())}`;
}

/** The month of a day, "2026-12". */
export function monthOf(day: Day): Month {
  return day.slice(0, 7);
}

/** True for text that names a month, such as "2026-08". */
export function isMonth(text: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(text);
}

/** The month that many months after a month. A negative count goes back. */
export function addMonths(month: Month, count: number): Month {
  const year = Number(month.slice(0, 4));
  const index = Number(month.slice(5, 7)) - 1 + count;

  return new Date(Date.UTC(year, index, 1)).toISOString().slice(0, 7);
}

/** The first day of a month. */
export function firstDayOf(month: Month): Day {
  return `${month}-01`;
}

/** The last day of a month. */
export function lastDayOf(month: Month): Day {
  const year = Number(month.slice(0, 4));
  const index = Number(month.slice(5, 7));

  // Day zero of the next month is the last day of this one.
  return new Date(Date.UTC(year, index, 0)).toISOString().slice(0, 10);
}

/** The calendar quarter of a month or of a day, "2026-Q4". */
export function quarterOf(at: Month | Day): Quarter {
  const number = Math.ceil(Number(at.slice(5, 7)) / 3);

  return `${at.slice(0, 4)}-Q${number}`;
}

/** The three months of a quarter, in order. */
export function monthsOfQuarter(quarter: Quarter): Month[] {
  const first = `${quarter.slice(0, 4)}-${two((Number(quarter.slice(6)) - 1) * 3 + 1)}`;

  return [first, addMonths(first, 1), addMonths(first, 2)];
}

/** The quarter that many quarters after a quarter. A negative count goes back. */
export function addQuarters(quarter: Quarter, count: number): Quarter {
  return quarterOf(addMonths(monthsOfQuarter(quarter)[0], count * 3));
}

/** The whole days from one day to a later one: 1 from a day to the next. Below zero when the second is earlier. */
export function daysBetween(from: Day, to: Day): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);
}

/**
 * A deal's weighted amount: its amount times its stage's chance of
 * closing, rounded to a whole cent.
 */
export function weightedOf(deal: OpenDeal): number {
  return Math.round((deal.amountCents * deal.probability) / 100);
}

/* The name of each owner by id. */
function namesOf(owners: OwnerName[]): Map<string, string> {
  return new Map(owners.map((each) => [each.id, each.name]));
}

/* The name the pages write for an owner: the name the app gave, the id of
   an owner the app gave no name for, or UNASSIGNED for nobody. */
function nameOf(names: Map<string, string>, ownerId: string | null): string {
  if (ownerId === null) {
    return UNASSIGNED;
  }

  return names.get(ownerId) ?? ownerId;
}

/**
 * The facts of one owner's deals: the open and the closed deals whose
 * ownerId is the id, or null for the deals nobody owns.
 */
export function factsOfOwner(facts: SalesFacts, ownerId: string | null): SalesFacts {
  return {
    ...facts,
    open: facts.open.filter((each) => each.ownerId === ownerId),
    closed: facts.closed.filter((each) => each.ownerId === ownerId),
  };
}

/* The middle value of a list of numbers, or the mean of the two middle
   values of a list with an even count. Null for an empty list. */
function medianOf(values: number[]): number | null {
  if (values.length === 0) {
    return null;
  }

  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);

  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/**
 * The deals closed from fromDay to toDay, both counted: how many were won
 * and lost, their amounts, the win rate by count and by amount, the
 * average won deal and the median days from created to won.
 */
export function closedTotalsOf(closed: ClosedDeal[], fromDay: Day, toDay: Day): ClosedTotals {
  const totals: ClosedTotals = {
    fromDay,
    toDay,
    wonDeals: 0,
    lostDeals: 0,
    wonCents: 0,
    lostCents: 0,
    winRate: null,
    winRateByAmount: null,
    averageWonCents: null,
    cycleDays: null,
  };

  const cycles: number[] = [];

  for (const deal of closed) {
    if (deal.closedOn < fromDay || deal.closedOn > toDay) {
      continue;
    }

    if (deal.won) {
      totals.wonDeals += 1;
      totals.wonCents += deal.amountCents;
      cycles.push(daysBetween(deal.createdOn, deal.closedOn));
    } else {
      totals.lostDeals += 1;
      totals.lostCents += deal.amountCents;
    }
  }

  const deals = totals.wonDeals + totals.lostDeals;
  const cents = totals.wonCents + totals.lostCents;

  totals.winRate = deals === 0 ? null : totals.wonDeals / deals;
  totals.winRateByAmount = cents === 0 ? null : totals.wonCents / cents;
  totals.averageWonCents = totals.wonDeals === 0 ? null : Math.round(totals.wonCents / totals.wonDeals);
  totals.cycleDays = medianOf(cycles);

  return totals;
}

function statOf(value: number | null, previous: number | null): Stat {
  return { value, previous, change: value === null || previous === null ? null : value - previous };
}

/**
 * The headline numbers on a day. closed holds the deals closed from the
 * first day of the quarter before the day's quarter up to the day, or more.
 */
export function overviewOf(facts: SalesFacts, asOf: Day, currency: string = "USD"): Overview {
  const month = monthOf(asOf);
  const quarter = quarterOf(asOf);
  const monthBefore = addMonths(month, -1);
  const quarterBefore = monthsOfQuarter(addQuarters(quarter, -1));

  const thisMonth = closedTotalsOf(facts.closed, firstDayOf(month), asOf);
  const lastMonth = closedTotalsOf(facts.closed, firstDayOf(monthBefore), lastDayOf(monthBefore));
  const thisQuarter = closedTotalsOf(facts.closed, firstDayOf(monthsOfQuarter(quarter)[0]), asOf);
  const lastQuarter = closedTotalsOf(facts.closed, firstDayOf(quarterBefore[0]), lastDayOf(quarterBefore[2]));

  let openCents = 0;
  let weightedCents = 0;

  for (const deal of facts.open) {
    openCents += deal.amountCents;
    weightedCents += weightedOf(deal);
  }

  return {
    asOf,
    month,
    quarter,
    currency,
    openCents,
    openDeals: facts.open.length,
    weightedCents,
    thisMonth,
    lastMonth,
    thisQuarter,
    lastQuarter,
    wonMonthCents: statOf(thisMonth.wonCents, lastMonth.wonCents),
    wonQuarterCents: statOf(thisQuarter.wonCents, lastQuarter.wonCents),
    winRate: statOf(thisQuarter.winRate, lastQuarter.winRate),
    winRateByAmount: statOf(thisQuarter.winRateByAmount, lastQuarter.winRateByAmount),
    averageWonCents: statOf(thisQuarter.averageWonCents, lastQuarter.averageWonCents),
    cycleDays: statOf(thisQuarter.cycleDays, lastQuarter.cycleDays),
  };
}

function noFigures(): ForecastFigures {
  return { wonCents: 0, wonDeals: 0, openCents: 0, openDeals: 0, weightedCents: 0, forecastCents: 0 };
}

/* Adds the figures of one month or owner into a sum. */
function addFigures(sum: ForecastFigures, each: ForecastFigures): void {
  sum.wonCents += each.wonCents;
  sum.wonDeals += each.wonDeals;
  sum.openCents += each.openCents;
  sum.openDeals += each.openDeals;
  sum.weightedCents += each.weightedCents;
  sum.forecastCents += each.forecastCents;
}

/**
 * The four figures of one month: what was won in it up to asOf, the open
 * deals expected to close in it, their weighted amount, and the forecast,
 * which is won plus weighted.
 */
export function monthFiguresOf(
  facts: Pick<SalesFacts, "open" | "closed">,
  month: Month,
  asOf: Day,
): ForecastFigures {
  const figures = noFigures();

  for (const deal of facts.closed) {
    if (deal.won && monthOf(deal.closedOn) === month && deal.closedOn <= asOf) {
      figures.wonCents += deal.amountCents;
      figures.wonDeals += 1;
    }
  }

  for (const deal of facts.open) {
    if (deal.expectedCloseOn !== null && monthOf(deal.expectedCloseOn) === month) {
      figures.openCents += deal.amountCents;
      figures.openDeals += 1;
      figures.weightedCents += weightedOf(deal);
    }
  }

  figures.forecastCents = figures.wonCents + figures.weightedCents;

  return figures;
}

/**
 * The forecast on a day: the quarter of the day and the quarters after it,
 * FORECAST_QUARTERS in all unless quarters says otherwise, each month by
 * month with the quarter's sum. closed holds the deals closed from the
 * first day of the day's quarter up to the day, or more.
 */
export function forecastOf(
  facts: Pick<SalesFacts, "open" | "closed">,
  asOf: Day,
  quarters: number = FORECAST_QUARTERS,
): Forecast {
  const first = quarterOf(asOf);
  const forecast: Forecast = { asOf, quarters: [], outsideCents: 0, outsideDeals: 0 };
  let insideCents = 0;
  let insideDeals = 0;

  for (let index = 0; index < quarters; index++) {
    const quarter = addQuarters(first, index);
    const total = noFigures();

    const months: ForecastMonth[] = monthsOfQuarter(quarter).map((month) => {
      const figures = monthFiguresOf(facts, month, asOf);

      addFigures(total, figures);

      return { ...figures, month, current: month === monthOf(asOf) };
    });

    insideCents += total.openCents;
    insideDeals += total.openDeals;
    forecast.quarters.push({ quarter, current: index === 0, months, total });
  }

  forecast.outsideCents = facts.open.reduce((sum, each) => sum + each.amountCents, 0) - insideCents;
  forecast.outsideDeals = facts.open.length - insideDeals;

  return forecast;
}

/** The months of a forecast in order, without the quarters' sums. */
export function forecastMonthsOf(forecast: Forecast): ForecastMonth[] {
  return forecast.quarters.flatMap((each) => each.months);
}

function figuresSum(figures: ForecastFigures): boolean {
  return figures.wonCents + figures.weightedCents === figures.forecastCents;
}

function quarterSums(quarter: ForecastQuarter): boolean {
  const sum = noFigures();

  for (const month of quarter.months) {
    addFigures(sum, month);
  }

  return (
    quarter.months.every(figuresSum) &&
    figuresSum(quarter.total) &&
    sum.wonCents === quarter.total.wonCents &&
    sum.openCents === quarter.total.openCents &&
    sum.weightedCents === quarter.total.weightedCents &&
    sum.forecastCents === quarter.total.forecastCents
  );
}

/**
 * True when the forecast adds up: in every month and quarter, won plus
 * weighted open is the forecast, and the months of a quarter add up to the
 * quarter.
 */
export function forecastSums(forecast: Forecast): boolean {
  return forecast.quarters.every(quarterSums);
}

/* The owners of a list of deals, each once, in the order first met. */
function ownersOf(deals: { ownerId: string | null }[]): (string | null)[] {
  return [...new Set(deals.map((each) => each.ownerId))];
}

/* The forecast of every month of a forecast, added up. */
function forecastTotal(forecast: Forecast): number {
  return forecast.quarters.reduce((sum, each) => sum + each.total.forecastCents, 0);
}

/* Owners in the order of their names, with the deals nobody owns last. */
function byName(a: { ownerId: string | null; ownerName: string }, b: { ownerId: string | null; ownerName: string }): number {
  if ((a.ownerId === null) !== (b.ownerId === null)) {
    return a.ownerId === null ? 1 : -1;
  }

  return a.ownerName.localeCompare(b.ownerName) || String(a.ownerId).localeCompare(String(b.ownerId));
}

/**
 * The forecast of each owner's deals, the largest forecast over all the
 * months first. An owner is a row when one of their deals is open or was
 * won in a month of the forecast. In every month and quarter the owners'
 * figures add up to the figures of forecastOf for the same facts.
 */
export function forecastByOwnerOf(
  facts: SalesFacts,
  asOf: Day,
  quarters: number = FORECAST_QUARTERS,
): OwnerForecast[] {
  const names = namesOf(facts.owners);
  const firstDay = firstDayOf(monthsOfQuarter(quarterOf(asOf))[0]);
  const won = facts.closed.filter((each) => each.won && each.closedOn >= firstDay && each.closedOn <= asOf);

  const rows = ownersOf([...facts.open, ...won]).map((ownerId) => {
    return {
      ownerId,
      ownerName: nameOf(names, ownerId),
      forecast: forecastOf(factsOfOwner(facts, ownerId), asOf, quarters),
    };
  });

  return rows.sort((a, b) => forecastTotal(b.forecast) - forecastTotal(a.forecast) || byName(a, b));
}

/**
 * The open deals stage by stage, in the order of the pipeline: the count,
 * the amounts and the weighted amounts. A stage is told by its name.
 */
export function pipelineByStageOf(open: OpenDeal[]): StagePipeline[] {
  const stages = new Map<string, StagePipeline>();

  for (const deal of open) {
    let stage = stages.get(deal.stageName);

    if (!stage) {
      stage = { stageName: deal.stageName, stageOrder: deal.stageOrder, deals: 0, openCents: 0, weightedCents: 0 };
      stages.set(deal.stageName, stage);
    }

    stage.deals += 1;
    stage.openCents += deal.amountCents;
    stage.weightedCents += weightedOf(deal);
  }

  return [...stages.values()].sort((a, b) => a.stageOrder - b.stageOrder || a.stageName.localeCompare(b.stageName));
}

/**
 * The deals won in each of the last months, the oldest first, ending with
 * the month of asOf, which stops at asOf: WON_MONTHS months unless months
 * says otherwise.
 */
export function wonByMonthOf(closed: ClosedDeal[], asOf: Day, months: number = WON_MONTHS): WonMonth[] {
  const series: WonMonth[] = [];

  for (let back = months - 1; back >= 0; back--) {
    series.push({ month: addMonths(monthOf(asOf), -back), deals: 0, amountCents: 0 });
  }

  const byMonth = new Map(series.map((each) => [each.month, each]));

  for (const deal of closed) {
    const month = byMonth.get(monthOf(deal.closedOn));

    if (month && deal.won && deal.closedOn <= asOf) {
      month.deals += 1;
      month.amountCents += deal.amountCents;
    }
  }

  return series;
}

/**
 * One row for each owner: their open deals now, and what they won and
 * lost in the quarter of asOf up to asOf, with the win rate of those
 * closed deals. The largest open pipeline is first. An owner is a row when
 * one of their deals is open or was closed in the quarter.
 */
export function ownerTotalsOf(facts: SalesFacts, asOf: Day): OwnerTotals[] {
  const names = namesOf(facts.owners);
  const firstDay = firstDayOf(monthsOfQuarter(quarterOf(asOf))[0]);
  const closed = facts.closed.filter((each) => each.closedOn >= firstDay && each.closedOn <= asOf);

  const rows = ownersOf([...facts.open, ...closed]).map((ownerId) => {
    const own = factsOfOwner({ ...facts, closed }, ownerId);
    const totals = closedTotalsOf(own.closed, firstDay, asOf);

    return {
      ownerId,
      ownerName: nameOf(names, ownerId),
      openDeals: own.open.length,
      openCents: own.open.reduce((sum, each) => sum + each.amountCents, 0),
      weightedCents: own.open.reduce((sum, each) => sum + weightedOf(each), 0),
      wonDeals: totals.wonDeals,
      lostDeals: totals.lostDeals,
      wonCents: totals.wonCents,
      winRate: totals.winRate,
    };
  });

  return rows.sort((a, b) => b.openCents - a.openCents || byName(a, b));
}

/**
 * The open deals that need attention on a day, the largest amount first.
 * A deal is stale when its last activity, or the day it was created when
 * nothing has been logged on it, is `days` days ago or more, or when its
 * expected close day is before the day. days is STALE_DAYS unless a caller
 * says otherwise.
 */
export function staleDealsOf(facts: SalesFacts, asOf: Day, days: number = STALE_DAYS): StaleDeal[] {
  const names = namesOf(facts.owners);
  const stale: StaleDeal[] = [];

  for (const deal of facts.open) {
    const idleDays = daysBetween(deal.lastActivityOn ?? deal.createdOn, asOf);
    const overdueDays = deal.expectedCloseOn === null ? 0 : Math.max(0, daysBetween(deal.expectedCloseOn, asOf));

    if (idleDays >= days || overdueDays > 0) {
      stale.push({ ...deal, ownerName: nameOf(names, deal.ownerId), idleDays, overdueDays });
    }
  }

  return stale.sort((a, b) => b.amountCents - a.amountCents || a.id.localeCompare(b.id));
}

/* The moves of one deal into stages, the earliest first. */
interface Entry {
  stageName: string;
  stageOrder: number;
  changedOn: Day;
}

/**
 * The funnel: for each stage, the deals that entered it from fromDay to
 * toDay, and how many of them later entered a stage with a higher order or
 * were won on or after the day they entered. A deal that entered a stage
 * twice is counted once, from its first entry. The stages are in the order
 * of the pipeline. Null when the facts hold no stage changes, which is an
 * app with no `stageChanges` hook.
 */
export function conversionOf(facts: SalesFacts, fromDay: Day, toDay: Day): StageConversion[] | null {
  if (facts.changes === null) {
    return null;
  }

  const byDeal = new Map<string, Entry[]>();

  for (const change of facts.changes) {
    if (change.changedOn < fromDay || change.changedOn > toDay) {
      continue;
    }

    const entries = byDeal.get(change.dealId);

    if (entries) {
      entries.push(change);
    } else {
      byDeal.set(change.dealId, [change]);
    }
  }

  const wonOn = new Map<string, Day>();

  for (const deal of facts.closed) {
    if (deal.won && deal.closedOn <= toDay) {
      wonOn.set(deal.id, deal.closedOn);
    }
  }

  const stages = new Map<string, StageConversion>();

  for (const [dealId, unsorted] of byDeal) {
    // The sort keeps the order of the rows of one day.
    const entries = [...unsorted].sort((a, b) => a.changedOn.localeCompare(b.changedOn));
    const seen = new Set<string>();

    entries.forEach((entry, index) => {
      if (seen.has(entry.stageName)) {
        return;
      }

      seen.add(entry.stageName);

      let stage = stages.get(entry.stageName);

      if (!stage) {
        stage = { stageName: entry.stageName, stageOrder: entry.stageOrder, entered: 0, movedOn: 0, rate: null };
        stages.set(entry.stageName, stage);
      }

      const won = wonOn.get(dealId);
      const reachedLater = entries.slice(index + 1).some((later) => later.stageOrder > entry.stageOrder);

      stage.entered += 1;

      if (reachedLater || (won !== undefined && won >= entry.changedOn)) {
        stage.movedOn += 1;
      }
    });
  }

  const funnel = [...stages.values()].sort((a, b) => a.stageOrder - b.stageOrder || a.stageName.localeCompare(b.stageName));

  for (const stage of funnel) {
    stage.rate = stage.entered === 0 ? null : stage.movedOn / stage.entered;
  }

  return funnel;
}

/**
 * The reasons of the deals lost from fromDay to toDay, the reason with the
 * most deals first, then the larger amount. The deals lost with no reason
 * recorded are one row whose reason is null.
 */
export function lossReasonsOf(closed: ClosedDeal[], fromDay: Day, toDay: Day): LossReason[] {
  const reasons = new Map<string | null, LossReason>();

  for (const deal of closed) {
    if (deal.won || deal.closedOn < fromDay || deal.closedOn > toDay) {
      continue;
    }

    let reason = reasons.get(deal.lossReason);

    if (!reason) {
      reason = { reason: deal.lossReason, deals: 0, amountCents: 0 };
      reasons.set(deal.lossReason, reason);
    }

    reason.deals += 1;
    reason.amountCents += deal.amountCents;
  }

  return [...reasons.values()].sort((a, b) => {
    return b.deals - a.deals || b.amountCents - a.amountCents || String(a.reason).localeCompare(String(b.reason));
  });
}

/**
 * The first month that has a month page on a day: the first month of the
 * won by month chart.
 */
export function firstMonthOf(asOf: Day): Month {
  return addMonths(monthOf(asOf), -(WON_MONTHS - 1));
}

/**
 * The last month that has a month page on a day: the last month of the
 * forecast, or the month of the latest expected close day of an open deal
 * when that is later.
 */
export function lastMonthOf(open: OpenDeal[], asOf: Day): Month {
  let last = monthsOfQuarter(addQuarters(quarterOf(asOf), FORECAST_QUARTERS - 1))[2];

  for (const deal of open) {
    if (deal.expectedCloseOn !== null && monthOf(deal.expectedCloseOn) > last) {
      last = monthOf(deal.expectedCloseOn);
    }
  }

  return last;
}

/**
 * One month in detail. closed holds the deals closed in the month, or
 * more. Null for text that is not a month, and for a month before
 * firstMonthOf or after lastMonthOf, which has no page.
 */
export function monthDetailOf(facts: SalesFacts, month: Month, asOf: Day): MonthDetail | null {
  const first = firstMonthOf(asOf);
  const last = lastMonthOf(facts.open, asOf);

  if (!isMonth(month) || month < first || month > last) {
    return null;
  }

  const names = namesOf(facts.owners);

  const won = facts.closed
    .filter((each) => each.won && monthOf(each.closedOn) === month && each.closedOn <= asOf)
    .map((each) => ({ ...each, ownerName: nameOf(names, each.ownerId) }))
    .sort((a, b) => b.closedOn.localeCompare(a.closedOn) || b.amountCents - a.amountCents || a.id.localeCompare(b.id));

  const expected: ExpectedDeal[] = facts.open
    .filter((each) => each.expectedCloseOn !== null && monthOf(each.expectedCloseOn) === month)
    .map((each) => ({ ...each, ownerName: nameOf(names, each.ownerId), weightedCents: weightedOf(each) }))
    .sort((a, b) => {
      return (
        String(a.expectedCloseOn).localeCompare(String(b.expectedCloseOn)) ||
        b.amountCents - a.amountCents ||
        a.id.localeCompare(b.id)
      );
    });

  const owners: OwnerMonth[] = ownersOf([...won, ...expected])
    .map((ownerId) => {
      return {
        ownerId,
        ownerName: nameOf(names, ownerId),
        ...monthFiguresOf(factsOfOwner(facts, ownerId), month, asOf),
      };
    })
    .sort((a, b) => b.forecastCents - a.forecastCents || byName(a, b));

  return {
    month,
    current: month === monthOf(asOf),
    previousMonth: month > first ? addMonths(month, -1) : null,
    nextMonth: month < last ? addMonths(month, 1) : null,
    figures: monthFiguresOf(facts, month, asOf),
    owners,
    won,
    expected,
  };
}

/**
 * One page of a list that is already in order. page is counted from 1.
 * Anything that is not a whole number above zero is page 1, and a page past
 * the last one is the last one.
 */
export function pageOf<T>(rows: T[], page: number, pageSize: number = PAGE_SIZE): Paged<T> {
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const read = Math.min(Math.max(1, Math.floor(page) || 1), pages);
  const from = (read - 1) * pageSize;

  return {
    rows: rows.slice(from, from + pageSize),
    total: rows.length,
    page: read,
    pageSize,
  };
}
