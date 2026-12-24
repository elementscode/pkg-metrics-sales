import { AuthError, ForbiddenError, Request, Response, equal, session, test } from "@elements/app";
import { configure } from "./configure";
import { MetricsSalesAction, SalesRequest } from "./models";
import load from "./pages/overview";

const REQ = { params: {}, query: {} } as unknown as Request;
const RES = {} as Response;

const MANAGER = "019b0000-0000-7000-8000-0000000000f1";
const REP = "019b0000-0000-7000-8000-0000000000f2";
const OTHER_REP = "019b0000-0000-7000-8000-0000000000f3";
const NO_ROLE = "019b0000-0000-7000-8000-0000000000f4";

/* The roles of each user of the test, by the user's id. */
const ROLES = new Map<string, string[]>([
  [MANAGER, ["sales manager"]],
  [REP, ["sales"]],
  [OTHER_REP, ["sales"]],
]);

/*
 * A stand-in for the function of `@elements/auth` the README's example
 * calls, because this package imports no other catalog package. It reads
 * the signed-in user from the session as auth does, and throws an
 * AuthError with nobody signed in.
 */
const auth = {
  requireUser(): { id: string; roles: string[] } {
    const id = session.userId();

    return { id, roles: ROLES.get(id) ?? [] };
  },
};

/* The function of the README's Setup section, written here as the README prints it, so the build type checks it. */
export function authorizeMetricsSales(action: MetricsSalesAction, about: SalesRequest): boolean {
  switch (action) {
    case MetricsSalesAction.Read: {
      const user = auth.requireUser();

      if (user.roles.includes("sales manager")) {
        return true;
      }

      return user.roles.includes("sales") && about.ownerId === user.id;
    }

    default:
      return false;
  }
}

/* The configure call of the README's Setup section. */
function configureAsTheReadmeDoes(): void {
  configure({}, {
    authorize: authorizeMetricsSales,
    openDeals: () => [],
    closedDeals: (fromDay, toDay) => [],
    owners: (ids) => [],
  });
}

/* The class of what the call throws, or null when it throws nothing. */
async function thrownClass(call: () => unknown): Promise<unknown> {
  try {
    await call();
  } catch (error) {
    return (error as Error).constructor;
  }

  return null;
}

test("the readme's authorize example", () => {
  test("refuses nobody signed in, for the team's page and for a page limited to an owner", async () => {
    configureAsTheReadmeDoes();

    equal(await thrownClass(() => load(REQ, RES)), AuthError);
    equal(await thrownClass(() => load(REQ, RES, { ownerId: REP })), AuthError);
    equal(await thrownClass(() => authorizeMetricsSales(MetricsSalesAction.Read, { ownerId: null })), AuthError);
  });

  test("refuses a signed-in user with no role", async () => {
    configureAsTheReadmeDoes();
    session.login(NO_ROLE);

    equal(await thrownClass(() => load(REQ, RES)), ForbiddenError);
    equal(await thrownClass(() => load(REQ, RES, { ownerId: NO_ROLE })), ForbiddenError);
  });

  test("allows a sales manager every page", async () => {
    configureAsTheReadmeDoes();
    session.login(MANAGER);

    equal(await thrownClass(() => load(REQ, RES)), null);
    equal(await thrownClass(() => load(REQ, RES, { ownerId: REP })), null);
  });

  test("allows a rep the page limited to their own deals and no other", async () => {
    configureAsTheReadmeDoes();
    session.login(REP);

    equal(await thrownClass(() => load(REQ, RES, { ownerId: REP })), null);
    equal(await thrownClass(() => load(REQ, RES)), ForbiddenError);
    equal(await thrownClass(() => load(REQ, RES, { ownerId: OTHER_REP })), ForbiddenError);
  });

  test("refuses an action it does not name", () => {
    session.login(MANAGER);

    equal(authorizeMetricsSales(99 as MetricsSalesAction, { ownerId: null }), false);
  });
});
