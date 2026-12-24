import { Request, Response } from "@elements/app";
import { authorize, metricsSalesOptions } from "../../configure";
import {
  STALE_DAYS,
  STALE_PAGE_SIZE,
  forecastOf,
  overviewOf,
  pageOf,
  pipelineByStageOf,
  staleDealsOf,
  wonByMonthOf,
} from "../../metrics";
import {
  Forecast,
  MetricsSalesAction,
  Overview,
  OwnerName,
  PageOptions,
  Paged,
  StagePipeline,
  StaleDeal,
  WonMonth,
} from "../../models";
import { limitedTo, loadFacts, today, yearStartOf } from "../../services";

/** What the overview page shows, as its load function returns it. */
export interface OverviewData {
  /** The page's title, for the app's <title>. */
  title: string;

  /** The owner every number is limited to, or null for the whole team. */
  limitedTo: OwnerName | null;
  overview: Overview;

  /** The forecast by month for this calendar quarter and the next. */
  forecast: Forecast;

  /** The open deals stage by stage, in the order of the pipeline. */
  stages: StagePipeline[];

  /** The deals won in each of the last twelve months, the oldest first. */
  months: WonMonth[];

  /** The days without activity after which a deal is stale. */
  staleDays: number;

  /** One page of the stale deals, the largest first. */
  stale: Paged<StaleDeal>;

  /** The amounts of every stale deal, added up. */
  staleCents: number;
}

/**
 * The links of the overview page, which the app's wrapper template passes
 * as `links`. forecast and team are the addresses the app routes the
 * forecast page and the team page at. month returns the address of the
 * month page for a month, given the month as "2026-08". deal returns the
 * address of the app's page for one deal, given the deal's id. An app
 * passes null for a page it does not route: the page then draws no button
 * to it, a click on a month opens nothing, and a deal's row is text with
 * no link.
 */
export interface OverviewLinks {
  forecast: string | null;
  team: string | null;
  month: ((month: string) => string) | null;
  deal: ((id: string) => string) | null;
}

/**
 * Loads the overview page: the headline numbers, the forecast by month,
 * the open pipeline by stage, what was won in each of the last twelve
 * months and the stale deals. Each hook is called once: `closedDeals` is
 * asked for the first day of the month eleven months before this one to
 * today.
 *
 * options.staleDays is the days without activity after which an open deal
 * is stale, 30 unless the app's page passes another number. With
 * options.ownerId every number is of that owner's deals alone. The list
 * shows eight stale deals to a page, and the page is `stale` in the query
 * string. It has a route's signature, so an app's route passes its own req
 * and res.
 *
 * @server
 */
export default function load(req: Request, res: Response, options: PageOptions = {}): OverviewData {
  authorize(MetricsSalesAction.Read, { ownerId: options.ownerId ?? null });

  const asOf = today();
  const staleDays = options.staleDays ?? STALE_DAYS;
  const facts = loadFacts(yearStartOf(asOf), asOf, false, options.ownerId);
  const stale = staleDealsOf(facts, asOf, staleDays);
  const owner = limitedTo(facts, options.ownerId);

  return {
    title: owner === null ? "Sales" : `Sales of ${owner.name}`,
    limitedTo: owner,
    overview: overviewOf(facts, asOf, metricsSalesOptions().currency),
    forecast: forecastOf(facts, asOf),
    stages: pipelineByStageOf(facts.open),
    months: wonByMonthOf(facts.closed, asOf),
    staleDays,
    stale: pageOf(stale, Number(req.query?.stale) || 1, STALE_PAGE_SIZE),
    staleCents: stale.reduce((sum, each) => sum + each.amountCents, 0),
  };
}
