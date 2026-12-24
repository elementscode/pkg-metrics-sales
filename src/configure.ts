import { AuthError, ForbiddenError, session } from "@elements/app";
import { ClosedDeal, Day, MetricsSalesAction, OpenDeal, OwnerName, SalesRequest, StageChange } from "./models";

/**
 * Plain values from the app's config.jsoc, passed as `config.metricsSales`.
 */
export interface MetricsSalesOptions {
  /** The currency every amount is written in. */
  currency?: string;
}

/**
 * Functions the app passes to the sales metrics. Each may be async, and the
 * package waits for it. The package has no table of its own and reads
 * every deal from these functions.
 */
export interface MetricsSalesHooks {
  /**
   * Decides whether the current session may take an action. It is given
   * the action and returns true to allow it. Any other answer refuses:
   * nothing, false, or a thrown error. Each page's load calls it first with
   * `MetricsSalesAction.Read`. With no `authorize` passed, it refuses.
   *
   * `about.ownerId` is the owner the app's page limited the page to, and
   * null for a page of every owner's deals. A hook that allows a rep only
   * `about.ownerId === session.userId()` gives the rep their own numbers
   * and refuses a page of the whole team.
   */
  authorize?: (action: MetricsSalesAction, about: SalesRequest) => boolean | Promise<boolean>;

  /**
   * Returns every deal that is open now: not won and not lost. It is given
   * no range, because an open deal counts whenever it was created. Each
   * page asks once.
   */
  openDeals?: () => OpenDeal[] | Promise<OpenDeal[]>;

  /**
   * Returns the deals won or lost whose closed day is from fromDay to
   * toDay, both counted. Each page asks once. The overview and the team
   * page ask from the first day of the month eleven months before this one
   * to today, the forecast page from the first day of this calendar quarter
   * to today, and the month page for the first to the last day of its
   * month.
   */
  closedDeals?: (fromDay: Day, toDay: Day) => ClosedDeal[] | Promise<ClosedDeal[]>;

  /**
   * Returns the name of each of the owners whose ids it is given, for the
   * pages to write. Each page asks once, with the ids of the owners of the
   * deals it read. An id with no row is written as the id.
   */
  owners?: (ids: string[]) => OwnerName[] | Promise<OwnerName[]>;

  /**
   * Returns one row for each time a deal entered a stage on a day from
   * fromDay to toDay, both counted, the stage a deal was created in
   * included. Only the team page asks, once, from the first day of the
   * month eleven months before this one to today. Without it the team page
   * has no conversion by stage.
   */
  stageChanges?: (fromDay: Day, toDay: Day) => StageChange[] | Promise<StageChange[]>;
}

const DEFAULTS: Required<MetricsSalesOptions> = {
  currency: "USD",
};

let options: Required<MetricsSalesOptions> = DEFAULTS;

let hooks: MetricsSalesHooks = {};

/**
 * Sets the options and hooks. Call it in the app's setup/packages.ts, which
 * the web server, the job worker and tests all run.
 *
 * @server
 */
export function configure(opts?: MetricsSalesOptions, fns?: MetricsSalesHooks): void {
  options = { ...DEFAULTS, ...opts };
  hooks = { ...fns };
}

/** @server */
export function metricsSalesOptions(): Required<MetricsSalesOptions> {
  return options;
}

/**
 * Throws unless the app's `authorize` hook returns true for the action. A
 * missing hook, and a hook that returns nothing, false or any other value,
 * refuses with a ForbiddenError. An error the hook throws passes through
 * unchanged. The hook's answer is waited for, so a hook that reads the
 * user's roles from the database refuses before anything is loaded. With
 * nobody signed in the package throws an AuthError, which an app's guard
 * sends to sign in, and does not call the hook. about names the owner the page is limited to, and a call
 * with none is about every owner's deals.
 *
 * @server
 * @redirect to=authorizeAsync
 */
export function authorize(action: MetricsSalesAction, about: SalesRequest = EVERYONE): void {
  throw new Error("@elements/metrics-sales: authorize() is called through authorizeAsync().");
}

/* What authorize is told for a page of every owner's deals. */
const EVERYONE: SalesRequest = { ownerId: null };

/*
 * The actions a person takes with no session. The package has none: every
 * page is for a signed-in person.
 */
const PUBLIC_ACTIONS: ReadonlySet<MetricsSalesAction> = new Set<MetricsSalesAction>();

/** @server */
export async function authorizeAsync(action: MetricsSalesAction, about: SalesRequest = EVERYONE): Promise<void> {
  // Nobody is signed in, so the package refuses and the hook is not asked:
  // a hook never decides for a request that has no user.
  if (!PUBLIC_ACTIONS.has(action) && !session.isLoggedIn()) {
    throw new AuthError();
  }

  if (!hooks.authorize) {
    throw new ForbiddenError(
      "@elements/metrics-sales: pass an authorize function to metricsSales.configure() to allow access.",
    );
  }

  if ((await hooks.authorize(action, { ownerId: about.ownerId ?? null })) !== true) {
    throw new ForbiddenError();
  }
}

/**
 * Every open deal, from the app's `openDeals` hook.
 *
 * @server
 * @redirect to=openDealRowsAsync
 */
export function openDealRows(): OpenDeal[] {
  throw new Error("@elements/metrics-sales: openDealRows() is called through openDealRowsAsync().");
}

/** @server */
export async function openDealRowsAsync(): Promise<OpenDeal[]> {
  if (!hooks.openDeals) {
    throw new Error("@elements/metrics-sales: pass an openDeals function to metricsSales.configure().");
  }

  return await hooks.openDeals();
}

/**
 * The deals closed in a run of days, from the app's `closedDeals` hook.
 *
 * @server
 * @redirect to=closedDealRowsAsync
 */
export function closedDealRows(fromDay: Day, toDay: Day): ClosedDeal[] {
  throw new Error("@elements/metrics-sales: closedDealRows() is called through closedDealRowsAsync().");
}

/** @server */
export async function closedDealRowsAsync(fromDay: Day, toDay: Day): Promise<ClosedDeal[]> {
  if (!hooks.closedDeals) {
    throw new Error("@elements/metrics-sales: pass a closedDeals function to metricsSales.configure().");
  }

  return await hooks.closedDeals(fromDay, toDay);
}

/**
 * The names of owners, from the app's `owners` hook. With no id it asks
 * nothing and returns no row.
 *
 * @server
 * @redirect to=ownerRowsAsync
 */
export function ownerRows(ids: string[]): OwnerName[] {
  throw new Error("@elements/metrics-sales: ownerRows() is called through ownerRowsAsync().");
}

/** @server */
export async function ownerRowsAsync(ids: string[]): Promise<OwnerName[]> {
  if (!hooks.owners) {
    throw new Error("@elements/metrics-sales: pass an owners function to metricsSales.configure().");
  }

  if (ids.length === 0) {
    return [];
  }

  return await hooks.owners(ids);
}

/**
 * The moves of deals into stages in a run of days, from the app's
 * `stageChanges` hook, or null in an app that passes none.
 *
 * @server
 * @redirect to=stageChangeRowsAsync
 */
export function stageChangeRows(fromDay: Day, toDay: Day): StageChange[] | null {
  throw new Error("@elements/metrics-sales: stageChangeRows() is called through stageChangeRowsAsync().");
}

/** @server */
export async function stageChangeRowsAsync(fromDay: Day, toDay: Day): Promise<StageChange[] | null> {
  if (!hooks.stageChanges) {
    return null;
  }

  return await hooks.stageChanges(fromDay, toDay);
}
