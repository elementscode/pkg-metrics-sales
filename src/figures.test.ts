import { Request, Response, session, test, equal } from "@elements/app";
import { MetricsSalesHooks, MetricsSalesOptions, configure as setHooks } from "./configure";
import { Sample, sampleDeals } from "./fixtures";
import { ClosedDeal, Day, OpenDeal } from "./models";
import loadForecast from "./pages/forecast";
import { Forecast as ForecastPage } from "./pages/forecast/template";
import loadMonth from "./pages/month";
import { Month as MonthPage } from "./pages/month/template";
import loadOverview from "./pages/overview";
import { Overview as OverviewPage } from "./pages/overview/template";
import loadTeam from "./pages/team";
import { Team as TeamPage } from "./pages/team/template";
import { today } from "./services";

/*
 * Every figure the four pages print for a sample of a few hundred deals,
 * checked against the same figure worked out here from the deals directly,
 * with none of the package's metric functions. A figure is looked for in
 * the page as a person reads it, such as "$412,500".
 */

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

const LINKS = {
  overview: "/sales",
  forecast: "/sales/forecast",
  team: "/sales/team",
  month: (month: string) => `/sales/months/${month}`,
  deal: (id: string) => `/deals/${id}`,
};

function request(query: Record<string, string> = {}, params: Record<string, string> = {}): Request {
  return { query, params } as unknown as Request;
}

function serve(sample: Sample): void {
  configure({}, {
    authorize: () => true,
    openDeals: () => sample.open,
    closedDeals: (fromDay, toDay) => sample.closed.filter((each) => each.closedOn >= fromDay && each.closedOn <= toDay),
    owners: (ids) => sample.owners.filter((each) => ids.includes(each.id)),
    stageChanges: (fromDay, toDay) => sample.changes.filter((each) => each.changedOn >= fromDay && each.changedOn <= toDay),
  });
}

/* A page's text as a person reads it: no tags, and no explanation that is
   only an attribute. */
function textOf(page: string): string {
  return page
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/\s+/g, " ");
}

/* The text of each row of the tables of a page, cell by cell. */
function rowsOf(page: string): string[][] {
  return [...page.matchAll(/<tr[\s>][\s\S]*?<\/tr>/g)].map((row) => {
    return [...row[0].matchAll(/<(?:td|th)[\s>][\s\S]*?<\/(?:td|th)>/g)].map((cell) => textOf(cell[0]).trim());
  });
}

/* The first row of a page's tables whose first cell is a name. */
function rowOf(page: string, name: string): string[] {
  const found = rowsOf(page).find((row) => row.length > 0 && row[0] === name);

  if (!found) {
    throw new Error(`The page has no row named "${name}".`);
  }

  return found;
}

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

/* Whole cents as the pages write them. The sample's amounts and weighted
   amounts are whole dollars. */
function usd(cents: number): string {
  return dollars.format(cents / 100);
}

function pct(rate: number): string {
  return `${(rate * 100).toFixed(1)}%`;
}

function sum(deals: { amountCents: number }[]): number {
  let total = 0;

  for (const deal of deals) {
    total += deal.amountCents;
  }

  return total;
}

function weighted(deals: OpenDeal[]): number {
  let total = 0;

  for (const deal of deals) {
    total += Math.round((deal.amountCents * deal.probability) / 100);
  }

  return total;
}

function month(day: Day): string {
  return day.slice(0, 7);
}

/* The month that many months from a month, worked out with no Date. */
function monthPlus(from: string, count: number): string {
  const index = Number(from.slice(0, 4)) * 12 + Number(from.slice(5, 7)) - 1 + count;

  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
}

/* The first month of the calendar quarter of a month. */
function quarterStart(from: string): string {
  const number = Number(from.slice(5, 7));

  return `${from.slice(0, 4)}-${String(number - ((number - 1) % 3)).padStart(2, "0")}`;
}

function days(from: Day, to: Day): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86400000);
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const half = sorted.length / 2;

  return sorted.length % 2 === 1 ? sorted[Math.floor(half)] : (sorted[half - 1] + sorted[half]) / 2;
}

function wonIn(closed: ClosedDeal[], months: string[], now: Day): ClosedDeal[] {
  return closed.filter((each) => each.won && months.includes(month(each.closedOn)) && each.closedOn <= now);
}

function lostIn(closed: ClosedDeal[], months: string[], now: Day): ClosedDeal[] {
  return closed.filter((each) => !each.won && months.includes(month(each.closedOn)) && each.closedOn <= now);
}

/* The tests are nested in one block so they run one after another: they
   share the hooks that configure() sets. */
test("the figures on the pages", () => {
  const now = today();
  const sample = sampleDeals(now, 420);
  const thisMonth = month(now);
  const first = quarterStart(thisMonth);
  const quarter = [first, monthPlus(first, 1), monthPlus(first, 2)];
  const lastQuarter = [monthPlus(first, -3), monthPlus(first, -2), monthPlus(first, -1)];
  const columns = [...quarter, monthPlus(first, 3), monthPlus(first, 4), monthPlus(first, 5)];

  test("the sample is a few hundred deals with every kind the pages count", () => {
    equal(sample.open.length + sample.closed.length, 420);
    equal(sample.open.length > 30, true);
    equal(sample.closed.filter((each) => each.won).length > 60, true);
    equal(sample.closed.filter((each) => !each.won).length > 60, true);
    equal(new Set(sample.open.map((each) => each.ownerId)).size, 5);
    equal(sample.open.some((each) => each.expectedCloseOn === null), true);
    equal(sample.open.some((each) => each.lastActivityOn === null), true);
    equal(sample.open.every((each) => Math.round((each.amountCents * each.probability) / 100) % 100 === 0), true);
  });

  test("the overview's eight cards", () => {
    serve(sample);

    const page = new OverviewPage({ data: loadOverview(request(), RES), links: LINKS }).toHtml();
    const text = textOf(page);

    const wonMonth = wonIn(sample.closed, [thisMonth], now);
    const wonLastMonth = wonIn(sample.closed, [monthPlus(thisMonth, -1)], now);
    const wonQuarter = wonIn(sample.closed, quarter, now);
    const lostQuarter = lostIn(sample.closed, quarter, now);
    const wonBefore = wonIn(sample.closed, lastQuarter, now);
    const lostBefore = lostIn(sample.closed, lastQuarter, now);

    const stale = sample.open.filter((each) => {
      const quiet = days(each.lastActivityOn ?? each.createdOn, now) >= 30;

      return quiet || (each.expectedCloseOn !== null && each.expectedCloseOn < now);
    });

    const rate = wonQuarter.length / (wonQuarter.length + lostQuarter.length);
    const rateBefore = wonBefore.length / (wonBefore.length + lostBefore.length);
    const points = (rate - rateBefore) * 100;
    const cycle = median(wonQuarter.map((each) => days(each.createdOn, each.closedOn)));
    const average = Math.round(sum(wonQuarter) / wonQuarter.length);

    const expected = [
      `Open pipeline ${usd(sum(sample.open))}`,
      `${sample.open.length} deals open`,
      `Weighted pipeline ${usd(weighted(sample.open))}`,
      `${pct(weighted(sample.open) / sum(sample.open))} of open pipeline`,
      `Won this month ${usd(sum(wonMonth))}`,
      `${wonMonth.length === 1 ? "1 deal" : `${wonMonth.length} deals`} won, ${wonLastMonth.length} last month`,
      `Won this quarter ${usd(sum(wonQuarter))}`,
      `${wonQuarter.length} deals won, ${wonBefore.length} last quarter`,
      `Win rate ${pct(rate)}`,
      `${points > 0 ? "+" : ""}${points.toFixed(1)} pts from last quarter`,
      `${wonQuarter.length} won, ${lostQuarter.length} lost. ${pct(sum(wonQuarter) / (sum(wonQuarter) + sum(lostQuarter)))} by amount`,
      `Average won deal ${usd(average)}`,
      `Sales cycle ${cycle} days`,
      `Stale deals ${stale.length}`,
      `${usd(sum(stale))} of open pipeline`,
      `${stale.length} deals worth ${usd(sum(stale))}.`,
    ];

    for (const each of expected) {
      equal([each, text.includes(each)], [each, true]);
    }
  });

  test("the forecast statement, month by month and quarter by quarter, on the overview and the forecast page", () => {
    serve(sample);

    const overview = new OverviewPage({ data: loadOverview(request(), RES), links: LINKS }).toHtml();
    const forecast = new ForecastPage({ data: loadForecast(request(), RES), links: LINKS }).toHtml();

    const won = columns.map((each) => sum(wonIn(sample.closed, [each], now)));
    const open = columns.map((each) => sample.open.filter((deal) => deal.expectedCloseOn !== null && month(deal.expectedCloseOn) === each));
    const openCents = open.map(sum);
    const weightedCents = open.map(weighted);

    /* A row of the statement: three months, their sum, three months, their sum. */
    const row = (name: string, cents: number[]): string[] => {
      const first = cents[0] + cents[1] + cents[2];
      const second = cents[3] + cents[4] + cents[5];

      return [name, ...cents.slice(0, 3).map(usd), usd(first), ...cents.slice(3).map(usd), usd(second)];
    };

    const forecastCents = columns.map((each, index) => won[index] + weightedCents[index]);

    for (const page of [overview, forecast]) {
      equal(rowOf(page, "Open"), row("Open", openCents));
      equal(rowOf(page, "Won so far"), row("Won so far", won));
      equal(rowOf(page, "Weighted open"), row("Weighted open", weightedCents));
      equal(rowOf(page, "Forecast"), row("Forecast", forecastCents));
    }

    // The open deals of no column are named under the statement's title.
    const outside = sample.open.filter((deal) => deal.expectedCloseOn === null || !columns.includes(month(deal.expectedCloseOn)));

    equal(outside.length > 1, true);
    equal(textOf(overview).includes(`${outside.length} open deals worth ${usd(sum(outside))} are in none of these months`), true);

    // Each owner's row of the forecast page, and the rows add up to the team's.
    const totals = columns.map(() => 0);

    for (const owner of sample.owners) {
      const own = columns.map((each, index) => {
        const wonCents = sum(wonIn(sample.closed, [each], now).filter((deal) => deal.ownerId === owner.id));

        return wonCents + weighted(open[index].filter((deal) => deal.ownerId === owner.id));
      });

      own.forEach((cents, index) => (totals[index] += cents));

      equal(rowOf(forecast, owner.name), row(owner.name, own));
    }

    equal(totals, forecastCents);
    equal(forecast.includes("This statement does not add up."), false);
  });

  test("one owner's statement on the forecast page", () => {
    serve(sample);

    const owner = sample.owners[2];
    const page = new ForecastPage({ data: loadForecast(request({ owner: owner.id }), RES), links: LINKS }).toHtml();
    const open = sample.open.filter((deal) => deal.ownerId === owner.id && deal.expectedCloseOn !== null);

    const cents = columns.map((each) => {
      const wonCents = sum(wonIn(sample.closed, [each], now).filter((deal) => deal.ownerId === owner.id));

      return wonCents + weighted(open.filter((deal) => month(String(deal.expectedCloseOn)) === each));
    });

    const row = rowOf(page, "Forecast");

    equal(textOf(page).includes(`Forecast of ${owner.name}`), true);
    equal([row[1], row[2], row[3], row[5], row[6], row[7]], cents.map(usd));
  });

  test("every month page from the first to the last: its statement, its owners and its two tables", () => {
    serve(sample);

    let latest = columns[5];

    for (const deal of sample.open) {
      if (deal.expectedCloseOn !== null && month(deal.expectedCloseOn) > latest) {
        latest = month(deal.expectedCloseOn);
      }
    }

    let pages = 0;

    for (let each = monthPlus(thisMonth, -11); each <= latest; each = monthPlus(each, 1)) {
      const data = loadMonth(request({}, { month: each }), RES);
      const page = new MonthPage({ data, links: LINKS }).toHtml();
      const won = wonIn(sample.closed, [each], now);
      const open = sample.open.filter((deal) => deal.expectedCloseOn !== null && month(deal.expectedCloseOn) === each);

      equal(rowOf(page, "Open"), ["Open", open.length === 1 ? "1 deal" : `${open.length} deals`, usd(sum(open))]);
      equal(rowOf(page, "Won so far"), ["Won so far", won.length === 1 ? "1 deal" : `${won.length} deals`, usd(sum(won))]);
      equal(rowOf(page, "Weighted open"), ["Weighted open", "", usd(weighted(open))]);
      equal(rowsOf(page).filter((row) => row[0] === "Forecast").map((row) => row[2]), [
        usd(sum(won) + weighted(open)),
        usd(sum(won) + weighted(open)),
      ]);

      for (const owner of sample.owners) {
        const ownWon = won.filter((deal) => deal.ownerId === owner.id);
        const ownOpen = open.filter((deal) => deal.ownerId === owner.id);
        const deals = ownWon.length + ownOpen.length;

        if (deals > 0) {
          equal(rowOf(page, owner.name).slice(0, 3), [
            owner.name,
            deals === 1 ? "1 deal" : `${deals} deals`,
            usd(sum(ownWon) + weighted(ownOpen)),
          ]);
        }
      }

      // The two tables hold exactly those deals, 25 to a page.
      equal([data.won.total, data.expected.total], [won.length, open.length]);
      equal(data.won.rows.length, Math.min(25, won.length));
      equal(data.expected.rows.length, Math.min(25, open.length));

      const rows = rowsOf(page);

      for (const deal of data.won.rows) {
        const row = rows.find((cells) => {
          return cells.length === 5 && cells[0] === deal.name && cells[3] === `${days(deal.createdOn, deal.closedOn)} days`;
        });

        equal([deal.id, row?.[4]], [deal.id, usd(deal.amountCents)]);
      }

      for (const deal of data.expected.rows) {
        const row = rows.find((cells) => {
          return (
            cells.length === 7 &&
            cells[0] === deal.name &&
            cells[2] === deal.stageName &&
            cells[4] === usd(deal.amountCents) &&
            cells[5] === `${deal.probability}%`
          );
        });

        equal([deal.id, row?.[6]], [deal.id, usd(Math.round((deal.amountCents * deal.probability) / 100))]);
      }

      pages += 1;
    }

    // Twelve months back, this one included, and at least the next quarter.
    equal(pages >= 15, true);
  });

  test("the team page: each owner's row, the funnel and the loss reasons", () => {
    serve(sample);

    const page = new TeamPage({ data: loadTeam(request(), RES), links: LINKS }).toHtml();
    const text = textOf(page);

    for (const owner of sample.owners) {
      const open = sample.open.filter((deal) => deal.ownerId === owner.id);
      const won = wonIn(sample.closed, quarter, now).filter((deal) => deal.ownerId === owner.id);
      const lost = lostIn(sample.closed, quarter, now).filter((deal) => deal.ownerId === owner.id);
      const rate = won.length + lost.length === 0 ? "None closed" : pct(won.length / (won.length + lost.length));

      const expected = `${owner.name} ${open.length} ${usd(sum(open))} ${usd(weighted(open))} ${usd(sum(won))} ${rate}`;

      equal([expected, text.includes(expected)], [expected, true]);
    }

    // The funnel: the deals that entered each stage in the twelve months,
    // and the ones that later reached a later stage or were won.
    const from = `${monthPlus(thisMonth, -11)}-01`;
    const changes = sample.changes.filter((each) => each.changedOn >= from && each.changedOn <= now);
    const wonIds = new Set(sample.closed.filter((each) => each.won && each.closedOn <= now).map((each) => each.id));

    for (const stage of [["Qualified", 1], ["Discovery", 2], ["Proposal", 3], ["Negotiation", 4]] as const) {
      const entered = changes.filter((each) => each.stageName === stage[0]);

      const moved = entered.filter((entry) => {
        const later = changes.some((each) => each.dealId === entry.dealId && each.stageOrder > stage[1]);

        return later || wonIds.has(entry.dealId);
      });

      equal(rowOf(page, stage[0]), [stage[0], String(entered.length), String(moved.length), pct(moved.length / entered.length)]);
    }

    // The loss reasons of the twelve months, each with its deals and amount.
    const lost = sample.closed.filter((each) => !each.won && each.closedOn >= from && each.closedOn <= now);

    for (const reason of new Set(lost.map((each) => each.lossReason))) {
      const deals = lost.filter((each) => each.lossReason === reason);
      const expected = `${reason ?? "No reason recorded"} ${deals.length === 1 ? "1 deal" : `${deals.length} deals`} lost ${usd(sum(deals))}`;

      equal([expected, text.includes(expected)], [expected, true]);
    }
  });
});
