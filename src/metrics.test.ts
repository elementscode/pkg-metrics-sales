import { test, equal } from "@elements/app";
import { addDays, closedDeal, entered, lostDeal, openDeal, sampleDeals } from "./fixtures";
import {
  ABOUT,
  aboutStaleDeals,
  addMonths,
  addQuarters,
  closedTotalsOf,
  conversionOf,
  dayOf,
  daysBetween,
  factsOfOwner,
  firstDayOf,
  firstMonthOf,
  forecastByOwnerOf,
  forecastMonthsOf,
  forecastOf,
  forecastSums,
  isMonth,
  lastDayOf,
  lastMonthOf,
  lossReasonsOf,
  monthDetailOf,
  monthFiguresOf,
  monthOf,
  monthsOfQuarter,
  overviewOf,
  ownerTotalsOf,
  pageOf,
  pipelineByStageOf,
  quarterOf,
  staleDealsOf,
  weightedOf,
  wonByMonthOf,
} from "./metrics";
import { ClosedDeal, OpenDeal, SalesFacts, StageChange } from "./models";

/* The facts of a test: the deals it names and nothing else. */
function facts(fields: Partial<SalesFacts> = {}): SalesFacts {
  return { open: [], closed: [], changes: null, owners: [], ...fields };
}

const TODAY = "2026-11-18";

test("a day, a month and a quarter are told from each other", () => {
  equal(dayOf("2026-12-22"), "2026-12-22");
  equal(dayOf(new Date(2026, 11, 22, 23, 30)), "2026-12-22");
  equal(monthOf("2026-12-22"), "2026-12");
  equal([isMonth("2026-08"), isMonth("2026-13"), isMonth("2026-8"), isMonth("soon")], [true, false, false, false]);
  equal([addMonths("2026-11", 2), addMonths("2026-01", -1)], ["2027-01", "2025-12"]);
  equal([firstDayOf("2028-02"), lastDayOf("2028-02"), lastDayOf("2026-12")], ["2028-02-01", "2028-02-29", "2026-12-31"]);
  equal([quarterOf("2026-01"), quarterOf("2026-03-31"), quarterOf("2026-04-01"), quarterOf("2026-12")], [
    "2026-Q1",
    "2026-Q1",
    "2026-Q2",
    "2026-Q4",
  ]);
  equal(monthsOfQuarter("2026-Q4"), ["2026-10", "2026-11", "2026-12"]);
  equal([addQuarters("2026-Q4", 1), addQuarters("2026-Q1", -1)], ["2027-Q1", "2025-Q4"]);
  equal([daysBetween("2026-02-27", "2026-03-01"), daysBetween("2026-03-01", "2026-02-27")], [2, -2]);
});

test("a weighted amount is the amount times the stage's chance, rounded to a whole cent for each deal", () => {
  equal(weightedOf(openDeal("a", { amountCents: 1000000, probability: 40 })), 400000);
  equal(weightedOf(openDeal("a", { amountCents: 333, probability: 50 })), 167);
  equal(weightedOf(openDeal("a", { amountCents: 1000000, probability: 0 })), 0);
  equal(weightedOf(openDeal("a", { amountCents: 1000000, probability: 100 })), 1000000);
});

test("the deals closed in a run of days give the win rate by count and by amount, the average win and the median days to win", () => {
  const closed = [
    closedDeal("a", "2026-11-03", { amountCents: 100000, createdOn: "2026-10-24" }),
    closedDeal("b", "2026-11-10", { amountCents: 300000, createdOn: "2026-10-11" }),
    closedDeal("c", "2026-11-30", { amountCents: 200000, createdOn: "2026-08-22" }),
    lostDeal("d", "2026-11-12"),
    closedDeal("before", "2026-10-31"),
    closedDeal("after", "2026-12-01"),
  ];

  const totals = closedTotalsOf(closed, "2026-11-01", "2026-11-30");

  equal([totals.wonDeals, totals.lostDeals, totals.wonCents, totals.lostCents], [3, 1, 600000, 1000000]);
  equal(totals.winRate, 0.75);
  equal(totals.winRateByAmount, 600000 / 1600000);
  equal(totals.averageWonCents, 200000);

  // 10, 30 and 100 days: the middle one, where the mean would be 46.7.
  equal(totals.cycleDays, 30);
});

test("the median of an even count of wins is the mean of the two middle ones", () => {
  const closed = [
    closedDeal("a", "2026-11-03", { createdOn: "2026-10-24" }),
    closedDeal("b", "2026-11-10", { createdOn: "2026-10-21" }),
  ];

  equal(closedTotalsOf(closed, "2026-11-01", "2026-11-30").cycleDays, 15);
});

test("a run of days with no closed deal has no rate, no average and no median", () => {
  const totals = closedTotalsOf([closedDeal("a", "2026-10-01")], "2026-11-01", "2026-11-30");

  equal([totals.winRate, totals.winRateByAmount, totals.averageWonCents, totals.cycleDays], [null, null, null, null]);
  equal(closedTotalsOf([lostDeal("b", "2026-11-05")], "2026-11-01", "2026-11-30").winRate, 0);
});

test("the overview compares this month so far with last month, and this quarter so far with last quarter", () => {
  const closed = [
    closedDeal("nov-1", "2026-11-02", { amountCents: 500000 }),
    closedDeal("nov-2", "2026-11-18", { amountCents: 250000 }),
    closedDeal("later", "2026-11-19", { amountCents: 990000 }),
    closedDeal("oct", "2026-10-20", { amountCents: 400000 }),
    lostDeal("oct-lost", "2026-10-21"),
    closedDeal("sep", "2026-09-30", { amountCents: 800000 }),
    lostDeal("jul-lost", "2026-07-01"),
    closedDeal("jun", "2026-06-30", { amountCents: 100000 }),
  ];

  const open = [
    openDeal("x", { amountCents: 1000000, probability: 25 }),
    openDeal("y", { amountCents: 500000, probability: 75 }),
  ];

  const overview = overviewOf(facts({ open, closed }), TODAY, "EUR");

  equal([overview.month, overview.quarter, overview.currency], ["2026-11", "2026-Q4", "EUR"]);
  equal([overview.openCents, overview.openDeals, overview.weightedCents], [1500000, 2, 625000]);
  equal(overview.wonMonthCents, { value: 750000, previous: 400000, change: 350000 });
  equal([overview.thisMonth.wonDeals, overview.lastMonth.wonDeals], [2, 1]);
  equal(overview.wonQuarterCents, { value: 1150000, previous: 800000, change: 350000 });
  equal([overview.thisQuarter.wonDeals, overview.lastQuarter.wonDeals], [3, 1]);
  equal(overview.winRate, { value: 0.75, previous: 0.5, change: 0.25 });
  equal(overview.averageWonCents.value, Math.round(1150000 / 3));
});

test("the forecast of a month is what was won in it plus the weighted open deals expected in it", () => {
  const open = [
    openDeal("dec-a", { amountCents: 1000000, probability: 50, expectedCloseOn: "2026-12-15" }),
    openDeal("dec-b", { amountCents: 400000, probability: 25, expectedCloseOn: "2026-12-31" }),
    openDeal("overdue", { amountCents: 200000, probability: 75, expectedCloseOn: "2026-10-05" }),
    openDeal("feb", { amountCents: 300000, probability: 10, expectedCloseOn: "2027-02-01" }),
    openDeal("far", { amountCents: 700000, probability: 10, expectedCloseOn: "2027-04-01" }),
    openDeal("early", { amountCents: 60000, probability: 10, expectedCloseOn: "2026-09-30" }),
    openDeal("undated", { amountCents: 50000, probability: 10, expectedCloseOn: null }),
  ];

  const closed = [
    closedDeal("won-nov", "2026-11-10", { amountCents: 900000 }),
    closedDeal("won-oct", "2026-10-02", { amountCents: 100000 }),
    closedDeal("won-tomorrow", "2026-11-19", { amountCents: 123400 }),
    lostDeal("lost-nov", "2026-11-11"),
  ];

  const forecast = forecastOf({ open, closed }, TODAY);
  const months = forecastMonthsOf(forecast);

  equal(forecast.quarters.map((each) => [each.quarter, each.current]), [
    ["2026-Q4", true],
    ["2027-Q1", false],
  ]);
  equal(months.map((each) => each.month), ["2026-10", "2026-11", "2026-12", "2027-01", "2027-02", "2027-03"]);
  equal(months.map((each) => each.current), [false, true, false, false, false, false]);
  equal(months.map((each) => each.wonCents), [100000, 900000, 0, 0, 0, 0]);
  equal(months.map((each) => each.openCents), [200000, 0, 1400000, 0, 300000, 0]);
  equal(months.map((each) => each.weightedCents), [150000, 0, 600000, 0, 30000, 0]);
  equal(months.map((each) => each.forecastCents), [250000, 900000, 600000, 0, 30000, 0]);
  equal(months.map((each) => [each.wonDeals, each.openDeals]), [[1, 1], [1, 0], [0, 2], [0, 0], [0, 1], [0, 0]]);
  equal(forecast.quarters[0].total, {
    wonCents: 1000000,
    wonDeals: 2,
    openCents: 1600000,
    openDeals: 3,
    weightedCents: 750000,
    forecastCents: 1750000,
  });

  // The deals expected before October, after March, or on no day.
  equal([forecast.outsideDeals, forecast.outsideCents], [3, 810000]);
  equal(forecastSums(forecast), true);
  equal(monthFiguresOf({ open, closed }, "2026-12", TODAY).forecastCents, 600000);
});

test("the rows of the forecast sum: in every month and quarter, and the owners to the team", () => {
  for (const asOf of ["2026-11-18", "2026-12-31", "2027-01-01", "2027-02-28"]) {
    const sample = sampleDeals(asOf, 400, 11);
    const all = facts(sample);
    const team = forecastOf(all, asOf);
    const owners = forecastByOwnerOf(all, asOf);

    equal(forecastSums(team), true);

    for (const quarter of team.quarters) {
      for (const each of [...quarter.months, quarter.total]) {
        equal(each.wonCents + each.weightedCents, each.forecastCents);
      }

      for (const key of ["wonCents", "openCents", "weightedCents", "forecastCents", "wonDeals", "openDeals"] as const) {
        equal(quarter.months.reduce((sum, each) => sum + each[key], 0), quarter.total[key]);
      }
    }

    // Each figure of the team is the sum of the same figure of the owners.
    const months = forecastMonthsOf(team);

    months.forEach((month, index) => {
      for (const key of ["wonCents", "openCents", "weightedCents", "forecastCents"] as const) {
        equal(owners.reduce((sum, each) => sum + forecastMonthsOf(each.forecast)[index][key], 0), month[key]);
      }
    });

    equal(owners.every((each) => forecastSums(each.forecast)), true);
    equal(owners.reduce((sum, each) => sum + each.forecast.outsideCents, 0), team.outsideCents);

    // The open deals in the months and the ones outside them are every open deal.
    const inside = months.reduce((sum, each) => sum + each.openCents, 0);

    equal(inside + team.outsideCents, sample.open.reduce((sum, each) => sum + each.amountCents, 0));
  }
});

test("a forecast whose figures were changed does not sum", () => {
  const forecast = forecastOf({ open: [openDeal("a", { expectedCloseOn: "2026-12-01" })], closed: [] }, TODAY);

  equal(forecastSums(forecast), true);

  forecast.quarters[0].months[2].forecastCents += 1;

  equal(forecastSums(forecast), false);
});

test("the forecast by owner names each owner, the largest forecast first, and the deals nobody owns", () => {
  const open = [
    openDeal("a", { ownerId: "ada", amountCents: 100000, probability: 50, expectedCloseOn: "2026-12-01" }),
    openDeal("b", { ownerId: "bo", amountCents: 900000, probability: 50, expectedCloseOn: "2026-12-01" }),
    openDeal("c", { ownerId: null, amountCents: 300000, probability: 50, expectedCloseOn: "2026-12-01" }),
    openDeal("d", { ownerId: "cy", amountCents: 300000, probability: 50, expectedCloseOn: "2026-12-01" }),
  ];

  const owners = forecastByOwnerOf(facts({ open, owners: [{ id: "ada", name: "Ada" }, { id: "bo", name: "Bo" }] }), TODAY);

  equal(owners.map((each) => [each.ownerId, each.ownerName]), [
    ["bo", "Bo"],
    ["cy", "cy"],
    [null, "Unassigned"],
    ["ada", "Ada"],
  ]);
  equal(factsOfOwner(facts({ open }), null).open.map((each) => each.id), ["c"]);
});

test("the open pipeline by stage is in the order of the pipeline", () => {
  const stages = pipelineByStageOf([
    openDeal("a", { stageName: "Proposal", stageOrder: 3, amountCents: 100000, probability: 50 }),
    openDeal("b", { stageName: "Qualified", stageOrder: 1, amountCents: 200000, probability: 10 }),
    openDeal("c", { stageName: "Proposal", stageOrder: 3, amountCents: 300000, probability: 50 }),
  ]);

  equal(stages, [
    { stageName: "Qualified", stageOrder: 1, deals: 1, openCents: 200000, weightedCents: 20000 },
    { stageName: "Proposal", stageOrder: 3, deals: 2, openCents: 400000, weightedCents: 200000 },
  ]);
});

test("the won by month series is twelve months, the oldest first, and stops at the day", () => {
  const months = wonByMonthOf(
    [
      closedDeal("a", "2025-12-01", { amountCents: 100000 }),
      closedDeal("b", "2026-11-18", { amountCents: 200000 }),
      closedDeal("c", "2026-11-19", { amountCents: 400000 }),
      closedDeal("old", "2025-11-30", { amountCents: 800000 }),
      lostDeal("lost", "2026-11-01"),
    ],
    TODAY,
  );

  equal(months.length, 12);
  equal([months[0], months[11]], [
    { month: "2025-12", deals: 1, amountCents: 100000 },
    { month: "2026-11", deals: 1, amountCents: 200000 },
  ]);
  equal(months.slice(1, 11).every((each) => each.amountCents === 0), true);
});

test("an owner's row has their open deals now and what they closed this quarter", () => {
  const open = [
    openDeal("a", { ownerId: "ada", amountCents: 1000000, probability: 50 }),
    openDeal("b", { ownerId: "ada", amountCents: 500000, probability: 10 }),
    openDeal("c", { ownerId: "bo", amountCents: 2000000, probability: 25 }),
  ];

  const closed = [
    closedDeal("w1", "2026-10-01", { ownerId: "ada", amountCents: 300000 }),
    closedDeal("w2", "2026-11-18", { ownerId: "ada", amountCents: 100000 }),
    lostDeal("l1", "2026-11-02"),
    closedDeal("last-quarter", "2026-09-30", { ownerId: "ada", amountCents: 990000 }),
    closedDeal("tomorrow", "2026-11-19", { ownerId: "ada", amountCents: 990000 }),
    closedDeal("only-closed", "2026-10-15", { ownerId: "cy", amountCents: 70000 }),
  ];

  const rows = ownerTotalsOf(facts({ open, closed, owners: [{ id: "ada", name: "Ada" }] }), TODAY);

  equal(rows, [
    {
      ownerId: "bo",
      ownerName: "bo",
      openDeals: 1,
      openCents: 2000000,
      weightedCents: 500000,
      wonDeals: 0,
      lostDeals: 0,
      wonCents: 0,
      winRate: null,
    },
    {
      ownerId: "ada",
      ownerName: "Ada",
      openDeals: 2,
      openCents: 1500000,
      weightedCents: 550000,
      wonDeals: 2,
      lostDeals: 1,
      wonCents: 400000,
      winRate: 2 / 3,
    },
    {
      ownerId: "cy",
      ownerName: "cy",
      openDeals: 0,
      openCents: 0,
      weightedCents: 0,
      wonDeals: 1,
      lostDeals: 0,
      wonCents: 70000,
      winRate: 1,
    },
  ]);
});

test("a deal is stale with no activity for 30 days or past its expected close day, and the limit is an argument", () => {
  const open: OpenDeal[] = [
    openDeal("fresh", { lastActivityOn: addDays(TODAY, -29), expectedCloseOn: addDays(TODAY, 10) }),
    openDeal("quiet", { lastActivityOn: addDays(TODAY, -30), expectedCloseOn: addDays(TODAY, 10), amountCents: 100000 }),
    openDeal("overdue", { lastActivityOn: TODAY, expectedCloseOn: addDays(TODAY, -1), amountCents: 300000 }),
    openDeal("due-today", { lastActivityOn: TODAY, expectedCloseOn: TODAY }),
    openDeal("never-touched", { createdOn: addDays(TODAY, -45), lastActivityOn: null, expectedCloseOn: null, amountCents: 200000 }),
    openDeal("new", { createdOn: addDays(TODAY, -3), lastActivityOn: null, expectedCloseOn: null }),
  ];

  const stale = staleDealsOf(facts({ open, owners: [{ id: "ada", name: "Ada" }] }), TODAY);

  equal(stale.map((each) => [each.id, each.idleDays, each.overdueDays, each.ownerName]), [
    ["overdue", 0, 1, "Ada"],
    ["never-touched", 45, 0, "Ada"],
    ["quiet", 30, 0, "Ada"],
  ]);

  equal(staleDealsOf(facts({ open }), TODAY, 3).map((each) => each.id), [
    "fresh",
    "new",
    "overdue",
    "never-touched",
    "quiet",
  ]);
  equal(staleDealsOf(facts({ open }), TODAY, 60).map((each) => each.id), ["overdue"]);
});

test("conversion by stage: of the deals that entered a stage, the share that reached a later stage or were won", () => {
  const changes: StageChange[] = [
    // Through every stage and won.
    entered("won", "Qualified", 1, "2026-09-01"),
    entered("won", "Proposal", 2, "2026-09-10"),
    entered("won", "Negotiation", 3, "2026-09-20"),

    // Lost in the second stage.
    entered("lost", "Qualified", 1, "2026-09-02"),
    entered("lost", "Proposal", 2, "2026-09-12"),

    // Skipped the second stage, and still open in the third.
    entered("skipper", "Qualified", 1, "2026-09-03"),
    entered("skipper", "Negotiation", 3, "2026-09-13"),

    // Went back from the second stage to the first, then forward again.
    entered("back", "Qualified", 1, "2026-09-04"),
    entered("back", "Proposal", 2, "2026-09-14"),
    entered("back", "Qualified", 1, "2026-09-24"),

    // Still open in the first stage.
    entered("waiting", "Qualified", 1, "2026-11-01"),

    // Entered before the period.
    entered("old", "Qualified", 1, "2026-08-31"),
  ];

  const closed: ClosedDeal[] = [closedDeal("won", "2026-10-01"), lostDeal("lost", "2026-09-20")];
  const funnel = conversionOf(facts({ closed, changes }), "2026-09-01", TODAY);

  equal(funnel, [
    { stageName: "Qualified", stageOrder: 1, entered: 5, movedOn: 4, rate: 0.8 },
    { stageName: "Proposal", stageOrder: 2, entered: 3, movedOn: 1, rate: 1 / 3 },
    { stageName: "Negotiation", stageOrder: 3, entered: 2, movedOn: 1, rate: 0.5 },
  ]);
});

test("with no stage changes there is no conversion, and with none in the period there is an empty funnel", () => {
  equal(conversionOf(facts(), "2026-09-01", TODAY), null);
  equal(conversionOf(facts({ changes: [entered("a", "Qualified", 1, "2026-08-01")] }), "2026-09-01", TODAY), []);
});

test("loss reasons are ranked by deals, then by amount, with the deals lost for no recorded reason as one row", () => {
  const closed = [
    lostDeal("a", "2026-10-01", "Price"),
    lostDeal("b", "2026-10-02", "Price"),
    lostDeal("c", "2026-10-03", "Timing"),
    { ...lostDeal("d", "2026-10-04", null), amountCents: 5000000 },
    lostDeal("before", "2026-08-31", "Timing"),
    closedDeal("won", "2026-10-05"),
  ];

  equal(lossReasonsOf(closed, "2026-09-01", TODAY), [
    { reason: "Price", deals: 2, amountCents: 2000000 },
    { reason: null, deals: 1, amountCents: 5000000 },
    { reason: "Timing", deals: 1, amountCents: 1000000 },
  ]);
});

test("a month's detail lists what was won in it and what is expected in it, owner by owner", () => {
  const open = [
    openDeal("late", { ownerId: "bo", amountCents: 400000, probability: 25, expectedCloseOn: "2026-11-28" }),
    openDeal("soon", { ownerId: "ada", amountCents: 1000000, probability: 50, expectedCloseOn: "2026-11-20" }),
    openDeal("december", { expectedCloseOn: "2026-12-01" }),
  ];

  const closed = [
    closedDeal("first", "2026-11-03", { ownerId: "ada", amountCents: 200000 }),
    closedDeal("second", "2026-11-17", { ownerId: "bo", amountCents: 300000 }),
    lostDeal("lost", "2026-11-05"),
  ];

  const detail = monthDetailOf(facts({ open, closed, owners: [{ id: "ada", name: "Ada" }, { id: "bo", name: "Bo" }] }), "2026-11", TODAY);

  equal(detail?.won.map((each) => [each.id, each.ownerName]), [["second", "Bo"], ["first", "Ada"]]);
  equal(detail?.expected.map((each) => [each.id, each.weightedCents]), [["soon", 500000], ["late", 100000]]);
  equal(detail?.figures, {
    wonCents: 500000,
    wonDeals: 2,
    openCents: 1400000,
    openDeals: 2,
    weightedCents: 600000,
    forecastCents: 1100000,
  });
  equal(detail?.owners.map((each) => [each.ownerName, each.forecastCents]), [["Ada", 700000], ["Bo", 400000]]);
  equal(detail?.owners.reduce((sum, each) => sum + each.forecastCents, 0), detail?.figures.forecastCents);
  equal([detail?.current, detail?.previousMonth, detail?.nextMonth], [true, "2026-10", "2026-12"]);
});

test("a month has a page from eleven months back to the end of the forecast, or to the latest expected close day", () => {
  equal(firstMonthOf(TODAY), "2025-12");
  equal(lastMonthOf([], TODAY), "2027-03");
  equal(lastMonthOf([openDeal("a", { expectedCloseOn: "2027-06-15" }), openDeal("b", { expectedCloseOn: null })], TODAY), "2027-06");

  equal(monthDetailOf(facts(), "2025-11", TODAY), null);
  equal(monthDetailOf(facts(), "2027-04", TODAY), null);
  equal(monthDetailOf(facts(), "soon", TODAY), null);
  equal(monthDetailOf(facts(), "2025-12", TODAY)?.previousMonth, null);
  equal(monthDetailOf(facts(), "2027-03", TODAY)?.nextMonth, null);
  equal(monthDetailOf(facts({ open: [openDeal("a", { expectedCloseOn: "2027-06-15" })] }), "2027-04", TODAY)?.nextMonth, "2027-05");
});

test("a page of a list is counted from 1, and a page past the end is the last one", () => {
  const rows = Array.from({ length: 20 }, (_, index) => index);

  equal(pageOf(rows, 1, 8), { rows: rows.slice(0, 8), total: 20, page: 1, pageSize: 8 });
  equal(pageOf(rows, 3, 8).rows, [16, 17, 18, 19]);
  equal(pageOf(rows, 9, 8).page, 3);
  equal(pageOf(rows, Number("x"), 8).page, 1);
  equal(pageOf([], 2).page, 1);
});

test("no explanation is longer than two short sentences allow, and the stale one names its limit", () => {
  for (const [name, text] of Object.entries(ABOUT)) {
    equal([name, text.split(" ").length <= 45], [name, true]);
  }

  equal(aboutStaleDeals().includes("30 days or more"), true);
  equal(aboutStaleDeals(14).includes("14 days or more"), true);
});
