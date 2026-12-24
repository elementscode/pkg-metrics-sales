import { NotFoundError, Request, Response } from "@elements/app";
import { authorize, metricsSalesOptions } from "../../configure";
import { monthLong } from "../../format";
import { firstDayOf, isMonth, lastDayOf, monthDetailOf, pageOf } from "../../metrics";
import { ExpectedDeal, MetricsSalesAction, MonthDetail, OwnerName, PageOptions, Paged, WonDeal } from "../../models";
import { limitedTo, loadFacts, today } from "../../services";

/** What the month page shows, as its load function returns it. */
export interface MonthData extends Omit<MonthDetail, "won" | "expected"> {
  /** The page's title, for the app's <title>: the month, as in "August 2026". */
  title: string;

  /** The owner every number is limited to, or null for the whole team. The page then has no table by owner. */
  limitedTo: OwnerName | null;
  currency: string;

  /** One page of the deals won in the month, the latest first. */
  won: Paged<WonDeal>;

  /** One page of the open deals expected to close in the month, the soonest first. */
  expected: Paged<ExpectedDeal>;
}

/**
 * The links of the month page, which the app's wrapper template passes as
 * `links`. overview is the address the app routes the overview page at.
 * month returns the address the app routes this page at for another month,
 * given the month as "2026-08". forecast is the address the app routes the
 * forecast page at, or null for an app that does not route it: the way
 * back then leads to the overview. deal returns the address of the app's
 * page for one deal, given the deal's id. An app with no page for a deal
 * passes null, and each deal's name is then text with no link.
 */
export interface MonthLinks {
  overview: string;
  month: (month: string) => string;
  forecast: string | null;
  deal: ((id: string) => string) | null;
}

/**
 * Loads the page of one month, named by req.params.month ("2026-08"): the
 * month's forecast as a statement, the same forecast owner by owner, the
 * deals won in the month and the open deals expected to close in it. The
 * app's route for it has a `:month` segment. Each hook is called once:
 * `closedDeals` is asked for the first to the last day of the month.
 *
 * Each of the two tables shows one page of its deals, and the page of each
 * is in the query string: `won` and `open`.
 *
 * Throws NotFoundError for text that is not a month, a month more than
 * eleven months before this one, and a month after both the forecast's
 * last month and the latest expected close day of an open deal. It has a
 * route's signature, so an app's route passes its own req and res.
 *
 * @server
 */
export default function load(req: Request, res: Response, options: PageOptions = {}): MonthData {
  authorize(MetricsSalesAction.Read, { ownerId: options.ownerId ?? null });

  const month = String(req.params?.month ?? "");

  if (!isMonth(month)) {
    throw new NotFoundError(`There are no sales metrics for the month "${month}".`);
  }

  const facts = loadFacts(firstDayOf(month), lastDayOf(month), false, options.ownerId);
  const detail = monthDetailOf(facts, month, today());

  if (detail === null) {
    throw new NotFoundError(`There are no sales metrics for the month "${month}".`);
  }

  const owner = limitedTo(facts, options.ownerId);

  return {
    ...detail,
    title: owner === null ? monthLong(detail.month) : `${monthLong(detail.month)}, ${owner.name}`,
    limitedTo: owner,
    currency: metricsSalesOptions().currency,
    won: pageOf(detail.won, Number(req.query?.won) || 1),
    expected: pageOf(detail.expected, Number(req.query?.open) || 1),
  };
}
