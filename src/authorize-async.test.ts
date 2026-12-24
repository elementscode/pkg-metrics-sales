import { ForbiddenError, Request, Response, session, test, equal } from "@elements/app";
import { MetricsSalesHooks, MetricsSalesOptions, configure as setHooks } from "./configure";
import { monthOf } from "./metrics";
import { MetricsSalesAction } from "./models";
import loadForecast from "./pages/forecast";
import loadMonth from "./pages/month";
import loadOverview from "./pages/overview";
import loadTeam from "./pages/team";
import { today } from "./services";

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

const REFUSED = "refused after a wait";

const PLAIN = { params: {}, query: {} } as unknown as Request;

const MONTH = { params: { month: monthOf(today()) }, query: {} } as unknown as Request;

/* The load function of each of the four pages, with a request it accepts. */
const PAGES: (() => unknown)[] = [
  () => loadOverview(PLAIN, RES),
  () => loadForecast(PLAIN, RES),
  () => loadMonth(MONTH, RES),
  () => loadTeam(PLAIN, RES),
];

/** What the call throws, or null when it throws nothing. */
async function thrown(call: () => unknown): Promise<unknown> {
  try {
    await call();
  } catch (error) {
    return error;
  }

  return null;
}

/* Every test passes the four data hooks, and counts their calls: a page
   that is refused reads nothing. */
let reads = 0;

function read<T>(): T[] {
  reads += 1;

  return [];
}

const DATA = {
  openDeals: () => read<never>(),
  closedDeals: () => read<never>(),
  owners: () => read<never>(),
  stageChanges: () => read<never>(),
};

/* The tests are nested in one block so they run one after another: they
   share the hooks that configure() sets. */
test("an async authorize hook", () => {
  test("a hook that refuses after a wait refuses every page's load before anything is read", async () => {
    const asked: MetricsSalesAction[] = [];

    reads = 0;

    // A hook that reads the user's roles from the database answers late.
    configure({}, {
      ...DATA,
      authorize: async (action) => {
        asked.push(action);

        await Promise.resolve();

        throw new Error(REFUSED);
      },
    });

    for (const page of PAGES) {
      equal(((await thrown(page)) as Error).message, REFUSED);
    }

    equal(asked, [
      MetricsSalesAction.Read,
      MetricsSalesAction.Read,
      MetricsSalesAction.Read,
      MetricsSalesAction.Read,
    ]);
    equal(reads, 0);
  });

  test("an async hook that returns true lets every page load", async () => {
    reads = 0;

    configure({}, {
      ...DATA,
      authorize: async () => {
        await Promise.resolve();

        return true;
      },
    });

    for (const page of PAGES) {
      equal(await thrown(page), null);
    }

    // Each page reads the open and the closed deals, and the team page the
    // stage changes too. With no deal there is no owner to name.
    equal(reads, 9);
  });

  test("an async hook that returns false refuses every page's load", async () => {
    reads = 0;

    configure({}, {
      ...DATA,
      authorize: async () => {
        await Promise.resolve();

        return false;
      },
    });

    for (const page of PAGES) {
      equal((await thrown(page)) instanceof ForbiddenError, true);
    }

    equal(reads, 0);
  });

  test("a hook that returns nothing refuses every page's load", async () => {
    // An app written for a rule where only a throw refused.
    const nothing = (() => {}) as unknown as () => boolean;

    reads = 0;

    configure({}, { ...DATA, authorize: nothing });

    for (const page of PAGES) {
      equal((await thrown(page)) instanceof ForbiddenError, true);
    }

    equal(reads, 0);
  });

  test("with no authorize hook every page's load refuses", async () => {
    reads = 0;

    configure({}, DATA);

    for (const page of PAGES) {
      equal((await thrown(page)) instanceof ForbiddenError, true);
    }

    equal(reads, 0);
  });
});
