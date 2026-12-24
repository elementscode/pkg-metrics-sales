import { Request, Response } from "@elements/app";
import { authorize, metricsSalesOptions } from "../../configure";
import { NO_OWNER, forecastByOwnerOf, forecastOf } from "../../metrics";
import { Day, Forecast, MetricsSalesAction, OwnerForecast, OwnerName, PageOptions } from "../../models";
import { limitedTo, loadFacts, quarterStartOf, today } from "../../services";

/** What the forecast page shows, as its load function returns it. */
export interface ForecastData {
  /** The page's title, for the app's <title>. */
  title: string;

  /**
   * The owner the app's page limited every number to, or null for the
   * whole team. The page then has no owner filter, `owners` is empty, and
   * `team` is that owner's forecast.
   */
  limitedTo: OwnerName | null;

  /** The day the numbers are read on. */
  asOf: Day;
  currency: string;

  /**
   * The owner the statement is narrowed to: an owner's id, NO_OWNER for
   * the deals nobody owns, or "" for the whole team.
   */
  owner: string;

  /** The forecast by month of the team, or of the one owner. */
  forecast: Forecast;

  /** The forecast of the whole team, which the owners' rows add up to. */
  team: Forecast;

  /** The forecast of each owner, the largest first. */
  owners: OwnerForecast[];
}

/**
 * The links of the forecast page, which the app's wrapper template passes
 * as `links`. overview is the address the app routes the overview page at.
 * month returns the address the app routes the month page at for a month,
 * given the month as "2026-08". An app that does not route the month page
 * passes null, and the names of the months are then text with no link.
 */
export interface ForecastLinks {
  overview: string;
  month: ((month: string) => string) | null;
}

/**
 * Loads the forecast page: the forecast by month for this calendar quarter
 * and the next, as a statement, and the same forecast owner by owner. Each
 * hook is called once: `closedDeals` is asked for the first day of this
 * calendar quarter to today.
 *
 * The query `owner` narrows the statement to one owner: an owner's id, or
 * "none" for the deals nobody owns. An id that owns no deal of the
 * forecast shows the whole team. With options.ownerId every number is of
 * that owner's deals alone and the query is not read. It has a route's
 * signature, so an app's route passes its own req and res.
 *
 * @server
 */
export default function load(req: Request, res: Response, options: PageOptions = {}): ForecastData {
  authorize(MetricsSalesAction.Read, { ownerId: options.ownerId ?? null });

  const asOf = today();
  const facts = loadFacts(quarterStartOf(asOf), asOf, false, options.ownerId);
  const team = forecastOf(facts, asOf);
  const limited = limitedTo(facts, options.ownerId);
  const owners = limited === null ? forecastByOwnerOf(facts, asOf) : [];
  const asked = String(req.query?.owner ?? "");
  const found = owners.find((each) => (each.ownerId ?? NO_OWNER) === asked);

  return {
    title: limited === null ? "Forecast" : `Forecast of ${limited.name}`,
    limitedTo: limited,
    asOf,
    currency: metricsSalesOptions().currency,
    owner: found ? asked : "",
    forecast: found ? found.forecast : team,
    team,
    owners,
  };
}
