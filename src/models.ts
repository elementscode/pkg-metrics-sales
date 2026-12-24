/** What a person can do in the sales metrics. The app's authorize hook is given one. */
export enum MetricsSalesAction {
  /** Open the four pages and read every number on them. */
  Read,
}

/**
 * What the authorize hook is told with the action: whose deals the page
 * reads, so an app can let a rep read their own numbers and a manager
 * everyone's.
 */
export interface SalesRequest {
  /**
   * The owner the app's page limited the page to, which is the `ownerId`
   * it passed to the page's load function. null is a page of every owner's
   * deals.
   */
  ownerId: string | null;
}

/** A calendar day, written "2026-12-22". */
export type Day = string;

/** A calendar month, written "2026-12". */
export type Month = string;

/**
 * A calendar quarter, written "2026-Q4": January to March is Q1, April to
 * June is Q2, July to September is Q3 and October to December is Q4.
 */
export type Quarter = string;

/**
 * One deal that is still being worked, as the app's `openDeals` hook
 * returns it. A deal that was won or lost is not a row.
 *
 * - amountCents is the deal's full amount in whole cents.
 * - expectedCloseOn is the day the deal is expected to close, or null for a
 *   deal with no such day. A deal with none is in the open pipeline and in
 *   no month of the forecast.
 * - stageName and stageOrder are the stage the deal is in now and that
 *   stage's place in the pipeline: a later stage has a higher number.
 * - probability is the chance a deal in that stage is won, from 0 to 100.
 *   It is the only thing the forecast predicts with.
 * - lastActivityOn is the day of the last call, email, meeting or note on
 *   the deal, or null when nothing has been logged on it.
 */
export interface OpenDeal {
  id: string;

  /** The name the pages write for the deal. */
  name: string;

  /** The person who owns the deal, or null for a deal nobody owns. */
  ownerId: string | null;
  amountCents: number;
  expectedCloseOn: Day | null;
  stageName: string;
  stageOrder: number;
  probability: number;
  createdOn: Day;
  lastActivityOn: Day | null;
}

/**
 * One deal that was won or lost, as the app's `closedDeals` hook returns
 * it. closedOn is the day it was won or lost. lossReason is the reason a
 * lost deal was lost, or null for a won deal and for a lost deal with no
 * reason recorded.
 */
export interface ClosedDeal {
  id: string;

  /** The name the pages write for the deal. */
  name: string;

  /** The person who owned the deal, or null for a deal nobody owned. */
  ownerId: string | null;
  amountCents: number;
  createdOn: Day;
  closedOn: Day;

  /** True for a deal that was won, false for a deal that was lost. */
  won: boolean;
  lossReason: string | null;
}

/**
 * One move of a deal into a stage, as the app's `stageChanges` hook
 * returns it: the deal entered the stage stageName on the day changedOn.
 * The stage a deal was created in is a row too. stageOrder is the stage's
 * place in the pipeline, as in OpenDeal.
 */
export interface StageChange {
  dealId: string;
  stageName: string;
  stageOrder: number;
  changedOn: Day;
}

/** The name the pages write for a person who owns deals, as the app's `owners` hook returns it. */
export interface OwnerName {
  id: string;
  name: string;
}

/**
 * What an app's page passes to a page's load function as its third
 * argument. Each is left out for the usual page.
 *
 * - ownerId limits every number of the page to the deals of one owner, for
 *   a page a person opens to see their own pipeline, forecast and stale
 *   deals. The page's title names the owner, and the page has no owner
 *   filter and no row of another owner.
 * - staleDays is the days without activity after which an open deal is
 *   stale, 30 when left out. Only the overview reads it.
 */
export interface PageOptions {
  ownerId?: string;
  staleDays?: number;
}

/**
 * Everything the metrics are computed from: what the hooks returned for
 * one page. changes is null in an app that passes no `stageChanges` hook.
 */
export interface SalesFacts {
  open: OpenDeal[];
  closed: ClosedDeal[];
  changes: StageChange[] | null;
  owners: OwnerName[];
}

/**
 * One headline number. value is the number for the period so far, previous
 * is the same number for the whole period before, and change is value less
 * previous. Each is null when the number cannot be computed.
 */
export interface Stat {
  value: number | null;
  previous: number | null;
  change: number | null;
}

/**
 * The deals closed in a run of days. A rate is a fraction: 0.25 is 25%.
 *
 * - winRate is wonDeals divided by wonDeals plus lostDeals, and
 *   winRateByAmount is wonCents divided by wonCents plus lostCents. Each is
 *   null when its divisor is zero.
 * - averageWonCents is wonCents divided by wonDeals, rounded to a whole
 *   cent, or null with no deal won.
 * - cycleDays is the median of the days from createdOn to closedOn of the
 *   deals won, or null with no deal won. With an even count it is the mean
 *   of the two middle values.
 */
export interface ClosedTotals {
  fromDay: Day;
  toDay: Day;
  wonDeals: number;
  lostDeals: number;
  wonCents: number;
  lostCents: number;
  winRate: number | null;
  winRateByAmount: number | null;
  averageWonCents: number | null;
  cycleDays: number | null;
}

/**
 * The headline numbers on a day. The month and the quarter are those of
 * the day, counted up to it, and each Stat compares with the whole month
 * or quarter before.
 */
export interface Overview {
  asOf: Day;
  month: Month;
  quarter: Quarter;
  currency: string;

  /** The amounts of the open deals, added up, and how many there are. */
  openCents: number;
  openDeals: number;

  /** The weighted amounts of the open deals, added up. */
  weightedCents: number;

  /** The deals closed in the month so far and in the whole month before. */
  thisMonth: ClosedTotals;
  lastMonth: ClosedTotals;

  /** The deals closed in the quarter so far and in the whole quarter before. */
  thisQuarter: ClosedTotals;
  lastQuarter: ClosedTotals;
  wonMonthCents: Stat;
  wonQuarterCents: Stat;

  /** Of the quarter: by count, by amount, the average won deal and the median days to win. */
  winRate: Stat;
  winRateByAmount: Stat;
  averageWonCents: Stat;
  cycleDays: Stat;
}

/**
 * The four figures of the forecast for a month or a quarter, with the
 * counts behind two of them.
 *
 *   forecastCents = wonCents + weightedCents
 *
 * holds exactly. openCents is shown beside them and is not in the sum.
 */
export interface ForecastFigures {
  /** The amounts of the deals won with a closed day in the period, up to the "as of" day. */
  wonCents: number;
  wonDeals: number;

  /** The amounts of the open deals whose expected close day is in the period. */
  openCents: number;
  openDeals: number;

  /** The weighted amounts of the same open deals. */
  weightedCents: number;
  forecastCents: number;
}

/** The forecast of one month. */
export interface ForecastMonth extends ForecastFigures {
  month: Month;

  /** True for the month of the "as of" day. */
  current: boolean;
}

/** The forecast of one quarter: its three months and their sum. */
export interface ForecastQuarter {
  quarter: Quarter;

  /** True for the quarter of the "as of" day. */
  current: boolean;
  months: ForecastMonth[];
  total: ForecastFigures;
}

/**
 * The forecast on a day: the quarter of the day and the quarters after it,
 * each month by month. outsideCents and outsideDeals are the open deals no
 * month of it holds: expected before the first month, after the last one,
 * or with no expected close day.
 */
export interface Forecast {
  asOf: Day;
  quarters: ForecastQuarter[];
  outsideCents: number;
  outsideDeals: number;
}

/** The forecast of the deals of one owner. ownerId is null for the deals nobody owns. */
export interface OwnerForecast {
  ownerId: string | null;
  ownerName: string;
  forecast: Forecast;
}

/** The open deals of one stage. */
export interface StagePipeline {
  stageName: string;
  stageOrder: number;
  deals: number;
  openCents: number;
  weightedCents: number;
}

/** The deals won in one month. */
export interface WonMonth {
  month: Month;
  deals: number;
  amountCents: number;
}

/**
 * One owner's numbers. The open figures are as of now, and the won, lost
 * and win rate figures are of the quarter so far. winRate is null for an
 * owner with no deal closed in the quarter.
 */
export interface OwnerTotals {
  /** The owner's id, or null for the deals nobody owns. */
  ownerId: string | null;
  ownerName: string;
  openDeals: number;
  openCents: number;
  weightedCents: number;
  wonDeals: number;
  lostDeals: number;
  wonCents: number;
  winRate: number | null;
}

/**
 * An open deal that needs attention. idleDays is the days since its last
 * activity, or since it was created when nothing has been logged on it.
 * overdueDays is the days since its expected close day, or 0 for a deal
 * whose expected close day has not passed or that has none. A stale deal
 * has idleDays at or above the limit, overdueDays above zero, or both.
 */
export interface StaleDeal extends OpenDeal {
  ownerName: string;
  idleDays: number;
  overdueDays: number;
}

/**
 * One stage of the funnel. entered is the deals that entered the stage in
 * the period, each counted once. movedOn is how many of them later entered
 * a stage with a higher order or were won. rate is movedOn divided by
 * entered, or null when no deal entered.
 */
export interface StageConversion {
  stageName: string;
  stageOrder: number;
  entered: number;
  movedOn: number;
  rate: number | null;
}

/** The lost deals of one reason. reason is null for the deals lost with no reason recorded. */
export interface LossReason {
  reason: string | null;
  deals: number;
  amountCents: number;
}

/** A deal that was won, with its owner's name. */
export interface WonDeal extends ClosedDeal {
  ownerName: string;
}

/** An open deal with its owner's name and its weighted amount. */
export interface ExpectedDeal extends OpenDeal {
  ownerName: string;
  weightedCents: number;
}

/** One owner's forecast for a single month. */
export interface OwnerMonth extends ForecastFigures {
  ownerId: string | null;
  ownerName: string;
}

/**
 * One month in detail: its four figures, the same figures owner by owner,
 * the deals won in it and the open deals expected to close in it.
 */
export interface MonthDetail {
  month: Month;

  /** True for the month of the "as of" day. */
  current: boolean;

  /** The month before and the month after, or null where the months with a page end. */
  previousMonth: Month | null;
  nextMonth: Month | null;
  figures: ForecastFigures;

  /** The owners with a figure above zero, the largest forecast first. */
  owners: OwnerMonth[];

  /** The deals won in the month, the latest first. */
  won: WonDeal[];

  /** The open deals expected to close in the month, the soonest first. */
  expected: ExpectedDeal[];
}

/**
 * One page of a list. total is the count of every row of the list, page is
 * the page that was read, counted from 1 (the last page when a later one
 * was asked for), and pageSize is the most rows on one page.
 */
export interface Paged<T> {
  rows: T[];
  total: number;
  page: number;
  pageSize: number;
}
