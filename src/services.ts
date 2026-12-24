import { closedDealRows, metricsSalesOptions, openDealRows, ownerRows, stageChangeRows } from "./configure";
import {
  STALE_DAYS,
  dayOf,
  firstDayOf,
  firstMonthOf,
  forecastOf,
  monthsOfQuarter,
  overviewOf,
  quarterOf,
  staleDealsOf,
} from "./metrics";
import { Day, Forecast, Overview, SalesFacts, StaleDeal } from "./models";

/**
 * Each function here asks the app's hooks for deals and returns one
 * result. The math and each number's exact definition are in metrics.ts.
 * Nothing is written. A day is a calendar day, "2026-12-22". A day left out
 * is today.
 */

/**
 * Today on the app server's clock: the local day of the time zone its
 * process runs in, which is the day the app's other pages print.
 *
 * @server
 */
export function today(): Day {
  return dayOf(new Date());
}

/**
 * The first day of the last twelve calendar months on a day: the first day
 * of the month eleven months before the day's month. The overview and the
 * team page read the closed deals from it.
 */
export function yearStartOf(asOf: Day): Day {
  return firstDayOf(firstMonthOf(asOf));
}

/** The first day of the calendar quarter of a day. The forecast page reads the closed deals from it. */
export function quarterStartOf(asOf: Day): Day {
  return firstDayOf(monthsOfQuarter(quarterOf(asOf))[0]);
}

/**
 * The deals a page's numbers are worked out from. Each hook is called
 * once: `openDeals` for every open deal, `closedDeals` for the deals closed
 * from fromDay to toDay, `owners` for the names of the owners of those
 * deals, and `stageChanges` for the same days when withChanges is true.
 *
 * @server
 */
export function loadFacts(fromDay: Day, toDay: Day, withChanges: boolean = false): SalesFacts {
  const open = openDealRows();
  const closed = closedDealRows(fromDay, toDay);
  const ids = new Set<string>();

  for (const deal of [...open, ...closed]) {
    if (deal.ownerId !== null) {
      ids.add(deal.ownerId);
    }
  }

  return {
    open,
    closed,
    changes: withChanges ? stageChangeRows(fromDay, toDay) : null,
    owners: ownerRows([...ids]),
  };
}

/**
 * The headline numbers: open and weighted pipeline, what was won this
 * month and this quarter, the win rate, the average won deal and the days
 * a win takes, each beside the period before.
 *
 * @server
 */
export function overview(asOf: Day = today()): Overview {
  return overviewOf(loadFacts(yearStartOf(asOf), asOf), asOf, metricsSalesOptions().currency);
}

/**
 * The forecast by month for this calendar quarter and the next.
 *
 * @server
 */
export function forecast(asOf: Day = today()): Forecast {
  return forecastOf(loadFacts(quarterStartOf(asOf), asOf), asOf);
}

/**
 * The open deals with no activity for `days` days or more, or past their
 * expected close day, the largest first.
 *
 * @server
 */
export function staleDeals(days: number = STALE_DAYS, asOf: Day = today()): StaleDeal[] {
  return staleDealsOf(loadFacts(asOf, asOf), asOf, days);
}
