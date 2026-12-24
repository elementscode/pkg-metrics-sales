import { ForbiddenError, Request, Response, equal, session, test } from "@elements/app";
import { configure } from "./configure";
import { closedDeal, openDeal } from "./fixtures";
import { monthOf } from "./metrics";
import { MetricsSalesAction, SalesRequest } from "./models";
import loadForecast from "./pages/forecast";
import loadMonth from "./pages/month";
import loadOverview from "./pages/overview";
import loadTeam from "./pages/team";
import { today } from "./services";

const RES = {} as Response;

/* Two reps. Each owns one open deal and one won deal. */
const REP = "019b0000-0000-7000-8000-0000000000c1";
const OTHER = "019b0000-0000-7000-8000-0000000000c2";

const NOW = today();

function request(query: Record<string, string> = {}): Request {
  return { params: { month: monthOf(NOW) }, query } as unknown as Request;
}

/* What the authorize hook was asked, in order. */
let asked: { action: MetricsSalesAction; about: SalesRequest }[] = [];

/*
 * An app that gives a rep their own numbers and nobody the whole team's,
 * as its authorize hook reads the signed-in user from the session.
 */
function repsReadOnlyTheirOwn(): void {
  asked = [];

  configure({}, {
    authorize: (action, about) => {
      asked.push({ action, about });

      return action === MetricsSalesAction.Read && about.ownerId !== null && about.ownerId === session.userId();
    },
    openDeals: () => [
      openDeal("open-rep", { ownerId: REP, amountCents: 100000, expectedCloseOn: NOW }),
      openDeal("open-theirs", { ownerId: OTHER, amountCents: 7700000, expectedCloseOn: NOW }),
    ],
    closedDeals: () => [
      closedDeal("won-rep", NOW, { ownerId: REP, amountCents: 200000 }),
      closedDeal("won-theirs", NOW, { ownerId: OTHER, amountCents: 8800000 }),
    ],
    owners: (ids) => ids.map((id) => ({ id, name: id === REP ? "Rep" : "Other" })),
    stageChanges: () => [],
  });
}

/* Each page's load, given what an app's route passes as the third argument. */
const PAGES: Record<string, (options?: { ownerId?: string }) => unknown> = {
  forecast: (options) => loadForecast(request(), RES, options),
  month: (options) => loadMonth(request(), RES, options),
  overview: (options) => loadOverview(request(), RES, options),
  team: (options) => loadTeam(request(), RES, options),
};

/* Whether the call throws a ForbiddenError. */
async function refuses(call: () => unknown): Promise<boolean> {
  try {
    await call();
  } catch (error) {
    return error instanceof ForbiddenError;
  }

  return false;
}

test("a rep's own numbers", () => {
  test("each page tells the hook the owner it is limited to, and null for the whole team", async () => {
    session.login(REP);
    repsReadOnlyTheirOwn();

    for (const [name, load] of Object.entries(PAGES)) {
      asked = [];

      await refuses(() => load({ ownerId: REP }));
      await refuses(() => load());
      await refuses(() => load({}));

      equal([name, asked], [name, [
        { action: MetricsSalesAction.Read, about: { ownerId: REP } },
        { action: MetricsSalesAction.Read, about: { ownerId: null } },
        { action: MetricsSalesAction.Read, about: { ownerId: null } },
      ]]);
    }
  });

  test("a rep opens each page limited to their own deals and is refused the team's and another rep's", async () => {
    session.login(REP);
    repsReadOnlyTheirOwn();

    for (const [name, load] of Object.entries(PAGES)) {
      equal([name, await refuses(() => load({ ownerId: REP }))], [name, false]);
      equal([name, await refuses(() => load())], [name, true]);
      equal([name, await refuses(() => load({ ownerId: OTHER }))], [name, true]);
    }
  });

  test("the pages a rep is allowed hold no figure and no name of another rep's deals", async () => {
    session.login(REP);
    repsReadOnlyTheirOwn();

    for (const [name, load] of Object.entries(PAGES)) {
      const sent = JSON.stringify(await load({ ownerId: REP }));

      equal([name, sent.includes("7700000")], [name, false]);
      equal([name, sent.includes("8800000")], [name, false]);
      equal([name, sent.includes("Other")], [name, false]);
      equal([name, sent.includes("theirs")], [name, false]);
      equal([name, sent.includes(OTHER)], [name, false]);
    }

    // The forecast page's owner filter is not read on a limited page.
    const forecast = await loadForecast(request({ owner: OTHER }), RES, { ownerId: REP });

    equal(JSON.stringify(forecast).includes(OTHER), false);
  });
});
