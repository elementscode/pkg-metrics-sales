import { ClosedDeal, Day, OpenDeal, OwnerName, StageChange } from "./models";

/**
 * Invented deals for the package's own tests, in the shapes the app's hooks
 * return. No test reads a database: the package has no table.
 */

/** The day that many days after a day. A negative count goes back. */
export function addDays(day: Day, count: number): Day {
  return new Date(Date.parse(`${day}T00:00:00Z`) + count * 86400000).toISOString().slice(0, 10);
}

/**
 * An open deal. Left alone it is a $10,000 deal of owner "ada" in the
 * stage "Proposal", the third stage, at 50%, created on 2026-01-05 and
 * expected to close on 2026-03-20, with nothing logged on it.
 */
export function openDeal(id: string, fields: Partial<OpenDeal> = {}): OpenDeal {
  return {
    id,
    name: `Deal ${id}`,
    ownerId: "ada",
    amountCents: 1000000,
    expectedCloseOn: "2026-03-20",
    stageName: "Proposal",
    stageOrder: 3,
    probability: 50,
    createdOn: "2026-01-05",
    lastActivityOn: null,
    ...fields,
  };
}

/**
 * A closed deal. Left alone it is a $10,000 deal of owner "ada", created
 * on 2026-01-05 and won on closedOn.
 */
export function closedDeal(id: string, closedOn: Day, fields: Partial<ClosedDeal> = {}): ClosedDeal {
  return {
    id,
    name: `Deal ${id}`,
    ownerId: "ada",
    amountCents: 1000000,
    createdOn: "2026-01-05",
    closedOn,
    won: true,
    lossReason: null,
    ...fields,
  };
}

/** A lost deal: closedDeal with won false and a reason. */
export function lostDeal(id: string, closedOn: Day, lossReason: string | null = "Price"): ClosedDeal {
  return closedDeal(id, closedOn, { won: false, lossReason });
}

/** A deal's move into a stage on a day. */
export function entered(dealId: string, stageName: string, stageOrder: number, changedOn: Day): StageChange {
  return { dealId, stageName, stageOrder, changedOn };
}

/** What the four data hooks return for a sample of deals. */
export interface Sample {
  open: OpenDeal[];
  closed: ClosedDeal[];
  changes: StageChange[];
  owners: OwnerName[];
}

/* The stages of the sample's pipeline, with the chance a deal in each is
   won and the chance a deal in each is lost before it moves on. */
const STAGES = [
  { name: "Qualified", order: 1, probability: 10, lost: 0.28 },
  { name: "Discovery", order: 2, probability: 25, lost: 0.22 },
  { name: "Proposal", order: 3, probability: 50, lost: 0.18 },
  { name: "Negotiation", order: 4, probability: 75, lost: 0.12 },
];

const OWNERS: OwnerName[] = [
  { id: "owner-1", name: "Dana Whitfield" },
  { id: "owner-2", name: "Marcus Oyelaran" },
  { id: "owner-3", name: "Priya Raman" },
  { id: "owner-4", name: "Tomas Lindqvist" },
  { id: "owner-5", name: "Renee Castillo" },
];

const PLACES = [
  "Harbor Street",
  "Cedar Falls",
  "Northgate",
  "Riverside",
  "Maple Grove",
  "Summit",
  "Lakeview",
  "Pine Hill",
  "Westfield",
  "Stonebridge",
  "Fairmont",
  "Oak Park",
];

const TRADES = [
  "Dental",
  "Bakery",
  "Auto Repair",
  "Veterinary Clinic",
  "Landscaping",
  "Print Shop",
  "Physiotherapy",
  "Law Office",
  "Fitness Studio",
  "Accounting",
  "Roofing",
  "Pharmacy",
];

const KINDS = ["annual plan", "pilot", "expansion", "renewal", "second site"];

const REASONS = ["Price", "Chose another vendor", "No budget this year", "Timing", "Went quiet"];

/* A repeatable stream of numbers from 0 up to 1, so a sample is the same
   deals every time it is made for one day and one seed. */
function stream(seed: number): () => number {
  let state = seed >>> 0;

  return () => {
    state = (state + 0x6d2b79f5) >>> 0;

    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);

    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;

    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A sample of a sales team's deals on a day: `deals` deals of five owners,
 * created over the twelve months before the day, each moved through four
 * stages until it was won, was lost or reached the day still open. Amounts
 * are whole multiples of $500 from $2,000 to $30,000. A few open deals have
 * no expected close day, some are past theirs, and some have nothing
 * logged on them. The same day and seed give the same deals.
 */
export function sampleDeals(asOf: Day, deals: number = 320, seed: number = 7): Sample {
  const next = stream(seed);
  const pick = <T>(list: T[]): T => list[Math.floor(next() * list.length)];
  const between = (low: number, high: number): number => low + Math.floor(next() * (high - low + 1));
  const sample: Sample = { open: [], closed: [], changes: [], owners: OWNERS };

  for (let index = 0; index < deals; index++) {
    const id = `deal-${String(index + 1).padStart(4, "0")}`;
    const name = `${pick(PLACES)} ${pick(TRADES)}, ${pick(KINDS)}`;
    const ownerId = pick(OWNERS).id;
    const amountCents = between(4, 60) * 50000;
    const createdOn = addDays(asOf, -between(0, 364));
    const expected = next() < 0.05 ? null : addDays(createdOn, between(30, 120));
    let day = createdOn;
    let closed = false;

    for (const stage of STAGES) {
      sample.changes.push(entered(id, stage.name, stage.order, day));

      const leavesOn = addDays(day, between(6, 28));

      if (leavesOn > asOf) {
        const quiet = Math.min(between(0, 45), daysFrom(createdOn, asOf));
        const lastActivityOn = next() < 0.06 ? null : addDays(asOf, -quiet);

        sample.open.push({
          id,
          name,
          ownerId,
          amountCents,
          expectedCloseOn: expected,
          stageName: stage.name,
          stageOrder: stage.order,
          probability: stage.probability,
          createdOn,
          lastActivityOn,
        });

        closed = true;

        break;
      }

      day = leavesOn;

      if (next() < stage.lost) {
        const lossReason = next() < 0.1 ? null : pick(REASONS);

        sample.closed.push({ id, name, ownerId, amountCents, createdOn, closedOn: day, won: false, lossReason });
        closed = true;

        break;
      }
    }

    if (!closed) {
      sample.closed.push({ id, name, ownerId, amountCents, createdOn, closedOn: day, won: true, lossReason: null });
    }
  }

  return sample;
}

/* The whole days from one day to a later one. */
function daysFrom(from: Day, to: Day): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);
}
