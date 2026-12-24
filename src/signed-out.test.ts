import { ForbiddenError, Request, Response, equal, session, test } from "@elements/app";
import { authorize, configure } from "./configure";
import * as api from "./index";
import { monthOf } from "./metrics";
import { MetricsSalesAction } from "./models";
import loadForecast from "./pages/forecast";
import loadMonth from "./pages/month";
import loadOverview from "./pages/overview";
import loadTeam from "./pages/team";
import { today } from "./services";

const PLAIN = { params: {}, query: {} } as unknown as Request;
const MONTH = { params: { month: monthOf(today()) }, query: {} } as unknown as Request;
const RES = {} as Response;

/* How many times the authorize hook and the hooks that return the deals were called. */
let asked = 0;
let reads = 0;

/* A hook that counts its call and returns no row. */
function noRows(): [] {
  reads += 1;

  return [];
}

/* An app whose authorize hook allows everything, with hooks that count each call. */
function allowEverything(): void {
  asked = 0;
  reads = 0;

  configure({}, {
    authorize: () => {
      asked += 1;

      return true;
    },
    openDeals: noRows,
    closedDeals: noRows,
    owners: noRows,
    stageChanges: noRows,
  });
}

/* Whether the call throws a ForbiddenError. */
async function refuses(call: () => unknown): Promise<boolean> {
  try {
    await call();
  } catch (error) {
    return error instanceof ForbiddenError;
  }

  return false;
}

/*
 * Every page of the package by its folder under src/pages, with its load.
 * Each one refuses a request with no signed-in user. A new page is added
 * here by hand: a test cannot list a folder.
 */
const PAGES: Record<string, () => unknown> = {
  forecast: () => loadForecast(PLAIN, RES),
  month: () => loadMonth(MONTH, RES),
  overview: () => loadOverview(PLAIN, RES),
  team: () => loadTeam(PLAIN, RES),
};

/*
 * The exported functions that read no session and check nothing: the caller
 * authorizes, as the README's Exports section says. The package exports no
 * other function but `authorize`, which the list of the module's functions
 * leaves out because the build sends its calls to authorizeAsync. A new
 * export fails the first test until it is named here, or is given a call
 * in the second test when it checks access.
 */
const UNCHECKED = [
  "aboutStaleDeals addMonths addQuarters closedTotalsOf columnsOf configure conversionOf dayOf",
  "daysBetween factsOfOwner firstDayOf firstMonthOf forecast forecastByOwnerOf forecastMonthsOf",
  "forecastOf forecastRows forecastSums isMonth lastDayOf lastMonthOf loadFacts lossReasonsOf",
  "metricsSalesOptions monthDetailOf monthFiguresOf monthOf monthRows monthsOfQuarter overview",
  "overviewOf ownerMonthRows ownerRows ownerTotalsOf pageOf pipelineByStageOf quarterOf",
  "quarterStartOf staleDeals staleDealsOf statementNote today weightedOf wonByMonthOf yearStartOf",
].flatMap((line) => line.split(" "));

/* The names of the functions a module exports, in name order. */
function functionsOf(module: Record<string, unknown>): string[] {
  return Object.keys(module)
    .filter((name) => typeof module[name] === "function")
    .sort();
}

test("signed out, with a hook that allows everything", () => {
  test("the list names every exported function of the package", () => {
    equal([...UNCHECKED].sort().join(" "), functionsOf(api).join(" "));
  });

  test("every page and authorize refuse, the hook is not called and no deal is read", async () => {
    allowEverything();

    equal(session.isLoggedIn(), false);

    for (const [name, load] of Object.entries(PAGES)) {
      equal([name, await refuses(load)], [name, true]);
    }

    equal(await refuses(() => authorize(MetricsSalesAction.Read)), true);
    equal(asked, 0);
    equal(reads, 0);
  });

  test("the same calls are allowed once a user is signed in", async () => {
    allowEverything();
    session.login("019b0000-0000-7000-8000-0000000000a1");

    for (const [name, load] of Object.entries(PAGES)) {
      equal([name, await refuses(load)], [name, false]);
    }

    equal(asked, 4);
  });
});
