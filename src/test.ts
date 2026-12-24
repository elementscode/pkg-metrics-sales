import { NotFoundError, Request, Response, session, test, equal } from "@elements/app";
import { MetricsSalesHooks, MetricsSalesOptions, configure as setHooks } from "./configure";
import { addDays, closedDeal, entered, lostDeal, openDeal } from "./fixtures";
import { addMonths, firstDayOf, lastDayOf, monthOf } from "./metrics";
import { MetricsSalesAction, OpenDeal, SalesFacts } from "./models";
import loadForecast from "./pages/forecast";
import { Forecast as ForecastPage } from "./pages/forecast/template";
import loadMonth from "./pages/month";
import { Month as MonthPage } from "./pages/month/template";
import loadOverview from "./pages/overview";
import { Overview as OverviewPage } from "./pages/overview/template";
import loadTeam from "./pages/team";
import { Team as TeamPage } from "./pages/team/template";
import { forecast, overview, quarterStartOf, staleDeals, today, yearStartOf } from "./services";

/* A page's load function is given a response. The pages do not use it. */
const RES = {} as Response;

/*
 * Sets the package up as an app does and signs a user in, because the
 * package refuses a request with no user before it asks a hook. A test
 * starts with nobody signed in. signed-out.test.ts tests that refusal.
 */
function configure(opts?: MetricsSalesOptions, fns?: MetricsSalesHooks): void {
  session.login("019b0000-0000-7000-8000-0000000000a1");
  setHooks(opts, fns);
}

/* The links of each page, as an app's wrapper template passes them, with
   values no code of the package would write. */
const OVERVIEW_LINKS = {
  forecast: "/numbers/ahead",
  team: "/numbers/people",
  month: (month: string) => `/numbers/of/${month}`,
  deal: (id: string) => `/work/${id}/open`,
};

const NO_LINKS = { forecast: null, team: null, month: null, deal: null };

const FORECAST_LINKS = { overview: "/numbers", month: (month: string) => `/numbers/of/${month}` };

const MONTH_LINKS = {
  overview: "/numbers",
  month: (month: string) => `/numbers/of/${month}`,
  forecast: "/numbers/ahead",
  deal: (id: string) => `/work/${id}/open`,
};

const TEAM_LINKS = { overview: "/numbers" };

/* The value of every href in a page's HTML, in the page's order. */
function hrefsOf(page: string): string[] {
  return [...page.matchAll(/href=(['"])(.*?)\1/g)].map((found) => found[2]);
}

/* The links of a page to another page of the app: every href that is not a
   query on the address the browser is at. */
function appLinks(page: string): string[] {
  return hrefsOf(page).filter((href) => !href.startsWith("?"));
}

function request(query: Record<string, string> = {}, params: Record<string, string> = {}): Request {
  return { query, params } as unknown as Request;
}

/* What the hooks were asked, in the order they were asked. */
let asked: string[] = [];

/* Sets the package up as an app would, with hooks that return the facts
   and note what they were asked. changes null is an app with no
   stageChanges hook. */
function serve(facts: Partial<SalesFacts>): void {
  const changes = facts.changes ?? null;

  asked = [];

  configure({}, {
    authorize: () => true,
    openDeals: () => {
      asked.push("openDeals");

      return facts.open ?? [];
    },
    closedDeals: (fromDay, toDay) => {
      asked.push(`closedDeals ${fromDay} ${toDay}`);

      return (facts.closed ?? []).filter((each) => each.closedOn >= fromDay && each.closedOn <= toDay);
    },
    owners: (ids) => {
      asked.push(`owners ${[...ids].sort().join(",")}`);

      return (facts.owners ?? []).filter((each) => ids.includes(each.id));
    },
    stageChanges:
      changes === null
        ? undefined
        : (fromDay, toDay) => {
            asked.push(`stageChanges ${fromDay} ${toDay}`);

            return changes;
          },
  });
}

/* What the call throws, or null when it throws nothing. */
async function thrown(call: () => unknown): Promise<Error | null> {
  try {
    await call();
  } catch (error) {
    return error as Error;
  }

  return null;
}

const PEOPLE = [
  { id: "ada", name: "Ada Okafor" },
  { id: "bo", name: "Bo Lindgren" },
];

/* The tests are nested in one block so they run one after another: they
   share the hooks that configure() sets. */
test("metrics-sales", () => {
  test("each page's load asks for MetricsSalesAction.Read first and stops when the hook throws", async () => {
    const actions: MetricsSalesAction[] = [];

    configure({}, {
      authorize: (action) => {
        actions.push(action);

        throw new Error("refused");
      },
    });

    equal((await thrown(() => loadOverview(request(), RES)))?.message, "refused");
    equal((await thrown(() => loadForecast(request(), RES)))?.message, "refused");
    equal((await thrown(() => loadMonth(request({}, { month: "not a month" }), RES)))?.message, "refused");
    equal((await thrown(() => loadTeam(request(), RES)))?.message, "refused");
    equal(actions, [
      MetricsSalesAction.Read,
      MetricsSalesAction.Read,
      MetricsSalesAction.Read,
      MetricsSalesAction.Read,
    ]);
  });

  test("a page says which data hook the app did not pass", async () => {
    configure({}, { authorize: () => true });

    equal((await thrown(() => loadOverview(request(), RES)))?.message.includes("pass an openDeals function"), true);

    configure({}, { authorize: () => true, openDeals: () => [] });

    equal((await thrown(() => loadOverview(request(), RES)))?.message.includes("pass a closedDeals function"), true);

    configure({}, { authorize: () => true, openDeals: () => [], closedDeals: () => [] });

    equal((await thrown(() => loadOverview(request(), RES)))?.message.includes("pass an owners function"), true);
  });

  test("each page asks each hook once, for exactly the days it reads", () => {
    const now = today();
    const month = monthOf(now);
    const facts = { open: [openDeal("a", { ownerId: "bo" }), openDeal("b", { ownerId: null })], changes: [] };

    serve(facts);
    loadOverview(request(), RES);

    equal(asked, ["openDeals", `closedDeals ${firstDayOf(addMonths(month, -11))} ${now}`, "owners bo"]);
    equal(yearStartOf("2026-12-24"), "2026-01-01");

    serve(facts);
    loadForecast(request(), RES);

    equal(asked, ["openDeals", `closedDeals ${quarterStartOf(now)} ${now}`, "owners bo"]);
    equal([quarterStartOf("2026-12-24"), quarterStartOf("2027-03-31")], ["2026-10-01", "2027-01-01"]);

    serve(facts);
    loadMonth(request({}, { month: addMonths(month, 1) }), RES);

    equal(asked, [
      "openDeals",
      `closedDeals ${firstDayOf(addMonths(month, 1))} ${lastDayOf(addMonths(month, 1))}`,
      "owners bo",
    ]);

    serve(facts);
    loadTeam(request(), RES);

    equal(asked, [
      "openDeals",
      `closedDeals ${firstDayOf(addMonths(month, -11))} ${now}`,
      `stageChanges ${firstDayOf(addMonths(month, -11))} ${now}`,
      "owners bo",
    ]);
  });

  test("with no owner to name, the owners hook is not asked", () => {
    serve({ open: [openDeal("a", { ownerId: null })] });
    loadOverview(request(), RES);

    equal(asked.some((each) => each.startsWith("owners")), false);
  });

  test("the overview page renders the numbers of its load, and every link is one the app passed", () => {
    const now = today();

    serve({
      open: [
        openDeal("alpha", {
          name: "Alpha deal",
          amountCents: 1000000,
          probability: 40,
          expectedCloseOn: addDays(now, 5),
          lastActivityOn: now,
        }),
        openDeal("stuck", {
          name: "Stuck deal",
          ownerId: "bo",
          amountCents: 250000,
          probability: 10,
          stageName: "Qualified",
          stageOrder: 1,
          expectedCloseOn: addDays(now, -3),
          lastActivityOn: addDays(now, -40),
        }),
      ],
      closed: [closedDeal("won-today", now, { amountCents: 700000, createdOn: addDays(now, -20) }), lostDeal("lost-today", now)],
      owners: PEOPLE,
    });

    const data = loadOverview(request(), RES);

    equal(data.title, "Sales");
    equal([data.overview.openCents, data.overview.weightedCents, data.overview.openDeals], [1250000, 425000, 2]);
    equal([data.overview.wonMonthCents.value, data.overview.winRate.value, data.overview.cycleDays.value], [700000, 0.5, 20]);
    equal(data.months.length, 12);
    equal(data.stages.map((each) => each.stageName), ["Qualified", "Proposal"]);
    equal([data.staleDays, data.stale.total, data.stale.rows[0].id, data.staleCents], [30, 1, "stuck", 250000]);

    const page = new OverviewPage({ data, links: OVERVIEW_LINKS }).toHtml();

    equal(page.includes("Sales</h1>"), true);

    for (const text of ["$12,500", "$4,250", "$7,000", "50.0%", "20 days", "1 won, 1 lost. 41.2% by amount"]) {
      equal([text, page.includes(text)], [text, true]);
    }

    equal(page.includes("Stuck deal"), true);
    equal(page.includes("Qualified, Bo Lindgren. No activity for 40 days."), true);
    equal(page.includes("This statement does not add up."), false);

    // The links to another page: the two pages, the six months of the
    // statement, and the stale deal.
    const links = appLinks(page);

    equal(links.slice(0, 3), ["/numbers/people", "/numbers/ahead", "/numbers/ahead"]);
    equal(links.slice(3, 9), data.forecast.quarters.flatMap((each) => each.months).map((each) => `/numbers/of/${each.month}`));
    equal(links.slice(9), ["/work/stuck/open"]);
  });

  test("with every link null the overview draws no link to another page", () => {
    const now = today();

    serve({ open: [openDeal("stuck", { name: "Stuck deal", lastActivityOn: addDays(now, -40) })] });

    const page = new OverviewPage({ data: loadOverview(request(), RES), links: NO_LINKS }).toHtml();

    equal(appLinks(page), []);
    equal(page.includes("Stuck deal"), true);
    equal(page.includes("Click a month"), false);
  });

  test("with no deals the overview says so in words", () => {
    serve({});

    const data = loadOverview(request(), RES);
    const page = new OverviewPage({ data, links: OVERVIEW_LINKS }).toHtml();

    equal([data.overview.winRate.value, data.overview.averageWonCents.value, data.overview.cycleDays.value], [null, null, null]);

    for (const text of ["No rate yet", "No deal has closed this quarter", "No wins yet", "No open deals.", "No stale deals."]) {
      equal([text, page.includes(text)], [text, true]);
    }
  });

  test("the days after which a deal is stale are an argument of the overview's load", () => {
    const now = today();
    const open = [openDeal("a", { lastActivityOn: addDays(now, -10), expectedCloseOn: addDays(now, 30) })];

    serve({ open });

    equal(loadOverview(request(), RES).stale.total, 0);

    const data = loadOverview(request(), RES, { staleDays: 7 });

    equal([data.staleDays, data.stale.total], [7, 1]);
    equal(new OverviewPage({ data, links: NO_LINKS }).toHtml().includes("No activity for 10 days."), true);
    equal(staleDeals(7).map((each) => each.id), ["a"]);
    equal(staleDeals().length, 0);
  });

  test("the stale deals are listed eight to a page, and the address names the page", () => {
    const now = today();
    const open: OpenDeal[] = [];

    for (let index = 0; index < 20; index++) {
      open.push(
        openDeal(`d${String(index).padStart(2, "0")}`, {
          amountCents: (100 - index) * 10000,
          lastActivityOn: addDays(now, -60),
          expectedCloseOn: addDays(now, 30),
        }),
      );
    }

    serve({ open });

    const first = loadOverview(request(), RES);

    equal([first.stale.total, first.stale.page, first.stale.rows.length, first.stale.rows[0].id], [20, 1, 8, "d00"]);

    const last = loadOverview(request({ stale: "3" }), RES);

    equal([last.stale.page, last.stale.rows.map((each) => each.id)], [3, ["d16", "d17", "d18", "d19"]]);

    const hrefs = hrefsOf(new OverviewPage({ data: last, links: NO_LINKS }).toHtml());

    // The address of a page names the list, so the browser keeps it in view.
    equal(hrefs.includes("?stale=2#metrics-sales-stale"), true);
    equal(hrefs.includes("?#metrics-sales-stale"), true);
    equal(hrefs.every((href) => href.startsWith("?")), true);
  });

  test("the forecast page shows the team's statement and each owner's forecast, and narrows to one owner", () => {
    const now = today();

    serve({
      open: [
        openDeal("a", { ownerId: "ada", amountCents: 1000000, probability: 50, expectedCloseOn: now }),
        openDeal("b", { ownerId: "bo", amountCents: 600000, probability: 25, expectedCloseOn: now }),
        openDeal("c", { ownerId: null, amountCents: 200000, probability: 10, expectedCloseOn: now }),
      ],
      closed: [closedDeal("w", now, { ownerId: "bo", amountCents: 300000 })],
      owners: PEOPLE,
    });

    const data = loadForecast(request(), RES);
    const month = data.forecast.quarters[0].months.find((each) => each.current);

    equal(data.title, "Forecast");
    equal(data.owner, "");
    equal([month?.wonCents, month?.openCents, month?.weightedCents, month?.forecastCents], [300000, 1800000, 670000, 970000]);
    equal(data.owners.map((each) => each.ownerName), ["Ada Okafor", "Bo Lindgren", "Unassigned"]);

    const page = new ForecastPage({ data, links: FORECAST_LINKS }).toHtml();

    for (const text of ["Forecast by Month", "Forecast by Owner", "$3,000", "$18,000", "$6,700", "$9,700", "$5,000", "$4,500", "$200"]) {
      equal([text, page.includes(text)], [text, true]);
    }

    // The links to another page: the way back, and the six months of each
    // of the two statements. An owner's name is a query on this page.
    const months = data.forecast.quarters.flatMap((each) => each.months).map((each) => `/numbers/of/${each.month}`);

    equal(appLinks(page), ["/numbers", ...months, ...months]);
    equal(hrefsOf(page).filter((href) => href.startsWith("?")), ["?owner=ada", "?owner=bo", "?owner=none"]);

    const one = loadForecast(request({ owner: "bo" }), RES);
    const own = one.forecast.quarters[0].months.find((each) => each.current);

    equal(one.owner, "bo");
    equal([own?.wonCents, own?.weightedCents, own?.forecastCents], [300000, 150000, 450000]);
    equal(one.team.quarters[0].total.forecastCents, 970000);
    equal(new ForecastPage({ data: one, links: FORECAST_LINKS }).toHtml().includes("Forecast of Bo Lindgren"), true);

    const nobody = loadForecast(request({ owner: "none" }), RES);

    equal([nobody.owner, nobody.forecast.quarters[0].total.forecastCents], ["none", 20000]);
    equal(loadForecast(request({ owner: "stranger" }), RES).owner, "");
  });

  test("with no month link the forecast page links only back to the overview", () => {
    serve({ open: [openDeal("a", { expectedCloseOn: today() })], owners: PEOPLE });

    const page = new ForecastPage({ data: loadForecast(request(), RES), links: { overview: "/numbers", month: null } }).toHtml();

    equal(appLinks(page), ["/numbers"]);
  });

  test("the month page shows that month: what was won in it and what is expected to close in it", () => {
    const now = today();
    const month = monthOf(now);

    serve({
      open: [
        openDeal("a", { name: "Alpha deal", ownerId: "ada", amountCents: 1000000, probability: 50, expectedCloseOn: now }),
        openDeal("next", { name: "Next month deal", expectedCloseOn: firstDayOf(addMonths(month, 1)) }),
      ],
      closed: [
        closedDeal("w", now, { name: "Won deal", ownerId: "bo", amountCents: 300000, createdOn: addDays(now, -12) }),
        closedDeal("old", addDays(firstDayOf(month), -1), { name: "Last month deal" }),
        lostDeal("l", now),
      ],
      owners: PEOPLE,
    });

    const data = loadMonth(request({}, { month }), RES);

    equal([data.month, data.current, data.previousMonth, data.nextMonth], [month, true, addMonths(month, -1), addMonths(month, 1)]);
    equal(data.figures, {
      wonCents: 300000,
      wonDeals: 1,
      openCents: 1000000,
      openDeals: 1,
      weightedCents: 500000,
      forecastCents: 800000,
    });
    equal([data.won.total, data.won.rows[0].id, data.expected.total, data.expected.rows[0].id], [1, "w", 1, "a"]);

    const page = new MonthPage({ data, links: MONTH_LINKS }).toHtml();

    for (const text of ["Won deal", "Alpha deal", "$3,000", "$10,000", "$5,000", "$8,000", "12 days", "50%", "Bo Lindgren", "Ada Okafor"]) {
      equal([text, page.includes(text)], [text, true]);
    }

    equal(page.includes("Next month deal"), false);
    equal(page.includes("Last month deal"), false);

    // The links to another page: the way back, the month before, the month
    // after, and the two deals.
    equal(appLinks(page), [
      "/numbers/ahead",
      `/numbers/of/${addMonths(month, -1)}`,
      `/numbers/of/${addMonths(month, 1)}`,
      "/work/w/open",
      "/work/a/open",
    ]);

    const plain = new MonthPage({ data, links: { ...MONTH_LINKS, forecast: null, deal: null } }).toHtml();

    equal(appLinks(plain), ["/numbers", `/numbers/of/${addMonths(month, -1)}`, `/numbers/of/${addMonths(month, 1)}`]);
    equal(plain.includes("Won deal"), true);
  });

  test("each table of the month page shows one page, and the address names the page of each", () => {
    const now = today();
    const month = monthOf(now);
    const open: OpenDeal[] = [];

    for (let index = 0; index < 30; index++) {
      open.push(openDeal(`d${String(index).padStart(2, "0")}`, { expectedCloseOn: lastDayOf(month) }));
    }

    serve({ open });

    const second = loadMonth(request({ open: "2" }, { month }), RES);

    equal([second.expected.total, second.expected.page, second.expected.rows.length, second.won.total], [30, 2, 5, 0]);

    const page = new MonthPage({ data: second, links: MONTH_LINKS }).toHtml();

    equal(hrefsOf(page).includes("?#metrics-sales-expected"), true);
    equal(page.includes("No deal was won in this month."), true);
  });

  test("the month page is not found for text that is no month and for a month with no page", async () => {
    const month = monthOf(today());

    serve({});

    equal((await thrown(() => loadMonth(request({}, { month: "soon" }), RES))) instanceof NotFoundError, true);
    equal((await thrown(() => loadMonth(request({}, { month: addMonths(month, -12) }), RES))) instanceof NotFoundError, true);
    equal((await thrown(() => loadMonth(request({}, { month: addMonths(month, 9) }), RES))) instanceof NotFoundError, true);
    equal((await thrown(() => loadMonth(request({}, { month: addMonths(month, -11) }), RES))), null);

    // Nothing is read for text that is no month.
    serve({});
    await thrown(() => loadMonth(request({}, { month: "soon" }), RES));

    equal(asked, []);
  });

  test("the team page shows each owner's numbers, the conversion by stage and the loss reasons", () => {
    const now = today();

    serve({
      open: [
        openDeal("a", { ownerId: "ada", amountCents: 1000000, probability: 50 }),
        openDeal("b", { ownerId: "bo", amountCents: 600000, probability: 25 }),
      ],
      closed: [
        closedDeal("w", now, { ownerId: "bo", amountCents: 300000 }),
        { ...lostDeal("l", now, "Price"), ownerId: "bo", amountCents: 450000 },
        { ...lostDeal("m", now, null), ownerId: "ada", amountCents: 70000 },
      ],
      changes: [
        entered("w", "Qualified", 1, addDays(now, -9)),
        entered("w", "Proposal", 2, addDays(now, -5)),
        entered("l", "Qualified", 1, addDays(now, -8)),
        entered("a", "Qualified", 1, addDays(now, -2)),
      ],
      owners: PEOPLE,
    });

    const data = loadTeam(request(), RES);

    equal(data.title, "Team");
    equal(data.owners.map((each) => [each.ownerName, each.openCents, each.weightedCents, each.wonCents, each.winRate]), [
      ["Ada Okafor", 1000000, 500000, 0, 0],
      ["Bo Lindgren", 600000, 150000, 300000, 0.5],
    ]);
    equal(data.conversion, [
      { stageName: "Qualified", stageOrder: 1, entered: 3, movedOn: 1, rate: 1 / 3 },
      { stageName: "Proposal", stageOrder: 2, entered: 1, movedOn: 1, rate: 1 },
    ]);
    equal(data.reasons, [
      { reason: "Price", deals: 1, amountCents: 450000 },
      { reason: null, deals: 1, amountCents: 70000 },
    ]);

    const page = new TeamPage({ data, links: TEAM_LINKS }).toHtml();

    for (const text of ["By Owner", "Ada Okafor", "$10,000", "$1,500", "50.0%", "Conversion by Stage", "33.3%", "Loss Reasons", "No reason recorded", "$4,500", "$700"]) {
      equal([text, page.includes(text)], [text, true]);
    }

    equal(appLinks(page), ["/numbers"]);
  });

  test("in an app with no stageChanges hook the team page has no conversion by stage", () => {
    serve({ open: [openDeal("a")], owners: PEOPLE });

    const data = loadTeam(request(), RES);
    const page = new TeamPage({ data, links: TEAM_LINKS }).toHtml();

    equal(data.conversion, null);
    equal(page.includes("Conversion by Stage"), false);
    equal(page.includes("No deal was lost."), true);
    equal(asked.some((each) => each.startsWith("stageChanges")), false);
  });

  test("a page limited to one owner counts no deal of another owner in any figure", () => {
    const now = today();
    const month = monthOf(now);

    // Every deal of Bo and of nobody has an amount with a 7 in it, and no
    // deal of Ada has: a 7 in any figure of a page is another owner's money.
    serve({
      open: [
        openDeal("a", { ownerId: "ada", amountCents: 1000000, probability: 50, expectedCloseOn: now }),
        openDeal("b", { ownerId: "bo", amountCents: 7770000, probability: 100, expectedCloseOn: now }),
        openDeal("c", { ownerId: null, amountCents: 7700000, probability: 100, expectedCloseOn: now }),
      ],
      closed: [
        closedDeal("w", now, { ownerId: "ada", amountCents: 300000 }),
        closedDeal("x", now, { ownerId: "bo", amountCents: 7000000 }),
        { ...lostDeal("l", now, "Timing"), ownerId: "bo", amountCents: 7700000 },
      ],
      changes: [entered("a", "Lead", 1, now), entered("b", "Lead", 1, now), entered("x", "Lead", 1, now)],
      owners: PEOPLE,
    });

    const options = { ownerId: "ada" };
    const overviewData = loadOverview(request(), RES, options);

    equal(asked, ["openDeals", `closedDeals ${yearStartOf(now)} ${now}`, "owners ada"]);
    equal([overviewData.title, overviewData.limitedTo], ["Sales of Ada Okafor", PEOPLE[0]]);
    equal([overviewData.overview.openDeals, overviewData.overview.openCents], [1, 1000000]);
    equal([overviewData.overview.wonMonthCents.value, overviewData.overview.thisQuarter.lostDeals], [300000, 0]);
    equal(overviewData.stages.map((each) => each.openCents), [1000000]);
    equal(overviewData.months.reduce((sum, each) => sum + each.amountCents, 0), 300000);
    equal(overviewData.stale.rows.every((each) => each.ownerId === "ada"), true);

    // The query that narrows the team's forecast names another owner, and is not read.
    const forecastData = loadForecast(request({ owner: "bo" }), RES, options);

    equal([forecastData.title, forecastData.owner, forecastData.owners], ["Forecast of Ada Okafor", "", []]);
    equal(forecastData.forecast.quarters[0].total.forecastCents, 800000);
    equal(forecastData.team.quarters[0].total.forecastCents, 800000);

    const monthData = loadMonth(request({}, { month }), RES, options);

    equal([monthData.title.endsWith(", Ada Okafor"), monthData.figures.forecastCents], [true, 800000]);
    equal(monthData.owners.map((each) => each.ownerId), ["ada"]);
    equal([monthData.won.rows.map((each) => each.id), monthData.expected.rows.map((each) => each.id)], [["w"], ["a"]]);

    const teamData = loadTeam(request(), RES, options);

    equal([teamData.title, teamData.owners.map((each) => each.ownerId)], ["Results of Ada Okafor", ["ada"]]);
    equal((teamData.conversion ?? []).map((each) => each.entered), [1]);
    equal(teamData.reasons, []);

    const pages = [
      new OverviewPage({ data: overviewData, links: OVERVIEW_LINKS }).toHtml(),
      new ForecastPage({ data: forecastData, links: FORECAST_LINKS }).toHtml(),
      new MonthPage({ data: monthData, links: MONTH_LINKS }).toHtml(),
      new TeamPage({ data: teamData, links: TEAM_LINKS }).toHtml(),
    ];

    for (const page of pages) {
      equal(page.includes("Ada Okafor"), true);
      equal([/\$[\d,]*7/.test(page), page.includes("Bo Lindgren"), page.includes("Unassigned")], [false, false, false]);
      equal(hrefsOf(page).some((href) => href.includes("owner=")), false);
    }

    equal([pages[1].includes("Forecast by Owner"), pages[1].includes("All owners")], [false, false]);
    equal(pages[2].includes("By Owner"), false);
  });

  test("a page limited to an owner with no deal and no name has zeros and writes the id", () => {
    serve({ open: [openDeal("b", { ownerId: "bo" })], owners: [] });

    const data = loadOverview(request(), RES, { ownerId: "cy" });

    equal([data.title, data.overview.openDeals, data.overview.openCents], ["Sales of cy", 0, 0]);
    equal(asked.includes("owners cy"), true);
  });

  test("the service functions read the hooks and return the same numbers as the pages", () => {
    const now = today();

    serve({
      open: [openDeal("a", { amountCents: 1000000, probability: 50, expectedCloseOn: now })],
      closed: [closedDeal("w", now, { amountCents: 300000 })],
    });

    equal([overview().openCents, overview().wonMonthCents.value], [1000000, 300000]);
    equal(forecast().quarters[0].total.forecastCents, 800000);
    equal(overview("2020-01-15").wonMonthCents.value, 0);
  });
});
