import { Request, Response } from "@elements/app";
import { authorize, metricsSalesOptions } from "../../configure";
import { conversionOf, lossReasonsOf, ownerTotalsOf, quarterOf } from "../../metrics";
import {
  Day,
  LossReason,
  MetricsSalesAction,
  OwnerName,
  OwnerTotals,
  PageOptions,
  Quarter,
  StageConversion,
} from "../../models";
import { limitedTo, loadFacts, today, yearStartOf } from "../../services";

/** What the team page shows, as its load function returns it. */
export interface TeamData {
  /** The page's title, for the app's <title>. */
  title: string;

  /**
   * The owner every number is limited to, or null for the whole team. The
   * table then has that owner's row alone, and the conversion and the loss
   * reasons count that owner's deals.
   */
  limitedTo: OwnerName | null;

  /** The day the numbers are read on, and its calendar quarter. */
  asOf: Day;
  quarter: Quarter;
  currency: string;

  /** One row for each owner, the largest open pipeline first. */
  owners: OwnerTotals[];

  /**
   * The funnel of the last twelve calendar months, in the order of the
   * pipeline, or null in an app that passes no `stageChanges` hook.
   */
  conversion: StageConversion[] | null;

  /** The reasons of the deals lost in the last twelve calendar months, the most frequent first. */
  reasons: LossReason[];
}

/**
 * The links of the team page, which the app's wrapper template passes as
 * `links`. overview is the address the app routes the overview page at.
 */
export interface TeamLinks {
  overview: string;
}

/**
 * Loads the team page: each owner's open pipeline, weighted pipeline, won
 * amount and win rate, the conversion by stage and the loss reasons. Each
 * hook is called once: `closedDeals` and `stageChanges` are asked for the
 * first day of the month eleven months before this one to today. It has a
 * route's signature, so an app's route passes its own req and res.
 *
 * @server
 */
export default function load(req: Request, res: Response, options: PageOptions = {}): TeamData {
  authorize(MetricsSalesAction.Read, { ownerId: options.ownerId ?? null });

  const asOf = today();
  const fromDay = yearStartOf(asOf);
  const facts = loadFacts(fromDay, asOf, true, options.ownerId);
  const owner = limitedTo(facts, options.ownerId);

  return {
    title: owner === null ? "Team" : `Results of ${owner.name}`,
    limitedTo: owner,
    asOf,
    quarter: quarterOf(asOf),
    currency: metricsSalesOptions().currency,
    owners: ownerTotalsOf(facts, asOf),
    conversion: conversionOf(facts, fromDay, asOf),
    reasons: lossReasonsOf(facts.closed, fromDay, asOf),
  };
}
