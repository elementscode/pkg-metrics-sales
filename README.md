![The sales overview: open and weighted pipeline, deals won this month and quarter, win rate, average deal size, sales cycle and a forecast by month.](.github/metrics-sales.png)

# @elements/metrics-sales

A sales team's numbers on four pages: open and weighted pipeline, a forecast
by month and by owner, what was won this month and this quarter, win rate,
average won deal, sales cycle, conversion by stage, stale deals and loss
reasons. The app passes hooks that return its deals, and the package
computes every number from those rows.

Install [Elements](https://elements.dev), then add this package to your app:

```bash Terminal
elements install @elements/metrics-sales
```

Or tell your agent to add `@elements/metrics-sales` to your app.

`@elements/crm-deals` keeps the deals. The forecast weights each open deal's
amount by the deal's `probability`.

Money is an integer number of cents. A day is written `"2026-12-22"`, a
month `"2026-12"`, a quarter `"2026-Q4"`, and a rate is a fraction: `0.05`
is 5%. A quarter is a calendar quarter. Today is the app server's local day.

## Integration

### Install

```bash Terminal
elements install @elements/metrics-sales
```

### Config Keys

No key must be set. The one option, `currency`, is under Configuration.

### Setup

`authorize`, `openDeals`, `closedDeals` and `owners` are required. Without
`authorize`, each page's `load` throws `ForbiddenError`. Without any one of
the other three, it throws an `Error`. `stageChanges` is optional.

```ts setup/packages.ts
import * as auth from "@elements/auth";
import * as metricsSales from "@elements/metrics-sales";
import { MetricsSalesAction, SalesRequest } from "@elements/metrics-sales/models";

/** @server */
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

metricsSales.configure({}, {
  authorize: authorizeMetricsSales,
  openDeals: () => [],
  closedDeals: (fromDay, toDay) => [],
  owners: (ids) => [],
});
```

This `authorize` reads the user's roles through `@elements/auth`. A user
with the `sales manager` role opens every page. A user with the `sales` role
opens a page the app limited to their own deals, with
`load(req, res, { ownerId: session.userId() })` in the page's route, and is
refused a page of every owner's deals. With `() => []` every number on the pages is zero. The Hooks section below
has a `closedDeals` that returns rows of an app's own table.

### Routes

```ts index.ts
import salesOverview from "#app/pages/sales/overview";

app.route("/sales", salesOverview);
```

```ts app/pages/sales/overview/index.ts
import { Request, Response } from "@elements/app";
import load from "@elements/metrics-sales/pages/overview";
import html from "./template";

export default function route(req: Request, res: Response) {
  return new html({
    data: load(req, res),
  });
}
```

```ehtml app/pages/sales/overview/template.ehtml
import "./style.css";
import type { OverviewData } from "@elements/metrics-sales/pages/overview";
import { Overview } from "@elements/metrics-sales/pages/overview/template";

<html lang="en" (
  data: OverviewData,
)>
  <head><title>{data.title}</title></head>
  <body>
    <Overview {data} links={{ forecast: null, team: null, month: null, deal: null }} />
  </body>
</html>
```

```css app/pages/sales/overview/style.css
@import "#app/shared/styles/page.css";
```

The other three pages are written the same way, with the folder, tag, data
type and `links` listed under Pages: `app.route("/sales/forecast", ...)`,
`app.route("/sales/months/:month", ...)` and `app.route("/sales/team", ...)`.
A link that is `null` is not drawn. An app with all four passes:

```ehtml
<Overview {data} links={{
  forecast: "/sales/forecast",
  team: "/sales/team",
  month: (month) => `/sales/months/${month}`,
  deal: (id) => `/deals/${id}`,
}} />
```

### Menu

| Path | Label | Icon |
|---|---|---|
| `/sales` | Sales | `trending-up` |
| `/sales/forecast` | Forecast | `list-ordered` |
| `/sales/team` | Team | `users` |

### Hooks

An app that keeps deals in its own tables passes functions like these. A
`date` column is read as a `Date`, and `dayOf` turns it into a day.

```ts app/shared/metrics/sales.ts
import { db } from "@elements/app";
import { dayOf } from "@elements/metrics-sales";
import type { ClosedDeal, Day, OpenDeal, OwnerName } from "@elements/metrics-sales/models";

interface DealRow {
  id: string;
  name: string;
  ownerId: string | null;
  amountCents: number;
  createdOn: Date;
  closedOn: Date;
  won: boolean;
  lossReason: string | null;
}

/** @server */
export function closedDeals(fromDay: Day, toDay: Day): ClosedDeal[] {
  const rows = db.query<DealRow>`
    select
      id,
      name,
      "ownerId",
      "amountCents",
      "createdOn",
      "closedOn",
      won,
      "lossReason"
    from deals
    where "closedOn" between ${fromDay}::date and ${toDay}::date
  `.all();

  return rows.map((row) => ({ ...row, createdOn: dayOf(row.createdOn), closedOn: dayOf(row.closedOn) }));
}
```

`openDeals` selects the deals whose `closedOn` is null and joins each deal's
stage for `stageName`, `stageOrder` and `probability`. `owners` selects
`{ id, name }` of the users whose ids it is given. The row types are under
Hooks below.

## Pages

Each import path starts with `@elements/metrics-sales/pages/`. The folder
exports `load` (default), the data type and the links type, and `/template`
exports the tag. Each `load` checks `MetricsSalesAction.Read`.

| Folder | Tag | Data type | Shows | Required links | Accepts `null` |
|---|---|---|---|---|---|
| `overview` | `<Overview>` | `OverviewData` | Eight stat cards, the forecast statement, pipeline by stage, won by month, stale deals. | | `forecast`, `team`, `month`, `deal` |
| `forecast` | `<Forecast>` | `ForecastData` | The forecast statement by month, for the team or one owner, and the forecast of every owner. | `overview` | `month` |
| `month` | `<Month>` | `MonthData` | One month: its statement, its forecast by owner, the deals won in it and the open deals expected to close in it. | `overview`, `month` | `forecast`, `deal` |
| `team` | `<Team>` | `TeamData` | A sortable table by owner, conversion by stage and loss reasons. | `overview` | |

`month` is `(month: string) => string`, given a month as `"2026-08"`. `deal`
is `(id: string) => string`, given the `id` of a deal, for the app's page of
one deal. `overview`, `forecast` and `team` are a `string`.

Each `load` takes `PageOptions` as a third argument, as in `load(req, res,
{ ownerId, staleDays: 14 })`. `ownerId` limits every number to one owner's
deals: the title names the owner, and the page has no other owner's row.
`staleDays`, read by `overview`, is 30 when left out. The overview reads the
query `stale`, a page of 8 stale deals, and the forecast page `owner`, an
owner's id or `none`. The month page reads `won` and `open`, each a page of
25 rows, and its `load` throws a `NotFoundError` for a month more than 11
months back, or after both the forecast's last month and the last expected close.

## Metrics

Each number's explanation is one entry of `ABOUT`, such as
`ABOUT.weightedPipeline`, and the page shows it behind the info button of
the number's card, row or table. `aboutStaleDeals(days)` returns the
explanation of stale deals.

| Number | How it is counted |
|---|---|
| Open pipeline | The `amountCents` of every open deal, added up. |
| Weighted pipeline | `amountCents * probability / 100` of each open deal, rounded to a cent, added up. |
| Won this month, won this quarter | The amounts and the count of the deals won from the first day of the month or quarter to today, compared with the full month or quarter before. |
| Win rate | Deals won divided by deals won plus deals lost, for deals closed this quarter. Also by amount. |
| Average won deal | The amounts of the deals won this quarter divided by their count. |
| Sales cycle | The median days from `createdOn` to `closedOn` of the deals won this quarter. The median, because one slow deal moves a mean. |
| Forecast | For each month: `forecastCents = wonCents + weightedCents`. `wonCents` is the amounts of the deals won in the month so far, added up. `weightedCents` is the weighted amount of the open deals whose `expectedCloseOn` is in the month. `openCents`, their full amount, is shown and not added. The statement covers this quarter and the next, each month by month with the quarter's sum. |
| Stale deals | Open deals whose last activity, or `createdOn` with none, is `staleDays` days ago or more, or whose `expectedCloseOn` is before today. |
| Conversion by stage | Of the deals that entered a stage in the last 12 calendar months, the share that later entered a stage with a higher `stageOrder` or were won. |
| Loss reasons | The lost deals of the last 12 calendar months by `lossReason`, the most deals first. |
| By owner | Open deals, open and weighted pipeline now. Won amount and win rate this quarter. |

## Hooks

The package awaits each hook, and calls each at most once for a page. It
stores nothing.

| Hook | Type | Asked for |
|---|---|---|
| `authorize` | `(action: MetricsSalesAction, about: SalesRequest) => boolean \| Promise<boolean>` | `about.ownerId` is the `ownerId` the app passed to the page's `load`, and `null` for a page of every owner's deals. Only `true` allows the action. Any other value, and no hook, throw `ForbiddenError`. An error the hook throws is thrown on unchanged. With nobody signed in the package throws `AuthError`, which an app's guard sends to sign in, and does not call the hook. |
| `openDeals` | `() => OpenDeal[] \| Promise<OpenDeal[]>` | Every deal that is open now. No range. |
| `closedDeals` | `(fromDay: Day, toDay: Day) => ClosedDeal[] \| Promise<ClosedDeal[]>` | The deals won or lost with `closedOn` from `fromDay` to `toDay`, both counted. Overview and team: the first day of the month 11 months before this one, to today. Forecast: the first day of this quarter, to today. Month: the first to the last day of that month. |
| `owners` | `(ids: string[]) => OwnerName[] \| Promise<OwnerName[]>` | `{ id, name }` for the owner ids of the deals the page read. An id with no row is written as the id. Not called with no id. |
| `stageChanges` | `(fromDay: Day, toDay: Day) => StageChange[] \| Promise<StageChange[]>` | Optional. One row for each time a deal entered a stage with `changedOn` in the range, the stage it was created in included. Only the team page asks, for the same range as its `closedDeals`. Without it the page has no conversion by stage. |

```ts
interface OpenDeal {
  id: string;
  name: string;
  ownerId: string | null; // null: nobody owns it, written "Unassigned"
  amountCents: number;
  expectedCloseOn: Day | null; // null: in the open pipeline and in no month
  stageName: string;
  stageOrder: number; // a later stage has a higher number
  probability: number; // the stage's win probability, 0 to 100
  createdOn: Day;
  lastActivityOn: Day | null; // null: nothing logged on the deal
}

interface ClosedDeal {
  id: string;
  name: string;
  ownerId: string | null;
  amountCents: number;
  createdOn: Day;
  closedOn: Day;
  won: boolean; // false: lost
  lossReason: string | null;
}

interface StageChange {
  dealId: string;
  stageName: string; // the stage the deal entered
  stageOrder: number;
  changedOn: Day;
}
```

## Exports

Each function is exported from `@elements/metrics-sales`, and each type and
enum also from `@elements/metrics-sales/models`. These have the `@server`
build tag and call the hooks. A day left out is today.

| Function | Returns |
|---|---|
| `loadFacts(fromDay, toDay, withChanges = false)` | `SalesFacts` (`{ open, closed, changes, owners }`), from one call of each hook. |
| `overview(asOf?)` | `Overview`: the numbers of the stat cards. |
| `forecast(asOf?)` | `Forecast`: `quarters`, each with `months` and `total`, and `outsideCents` and `outsideDeals` for the open deals in no month. |
| `staleDeals(days = 30, asOf?)` | `StaleDeal[]`, the largest amount first. |
| `today()` | Today on the app server's clock. |

The functions below read no hook and no clock.

| Function | Returns |
|---|---|
| `overviewOf(facts, asOf, currency?)` | `Overview`. |
| `closedTotalsOf(closed, fromDay, toDay)` | `ClosedTotals`: `wonDeals`, `lostDeals`, `wonCents`, `lostCents`, `winRate`, `winRateByAmount`, `averageWonCents`, `cycleDays`. |
| `forecastOf(facts, asOf, quarters = 2)` | `Forecast`. |
| `forecastByOwnerOf(facts, asOf, quarters = 2)` | `OwnerForecast[]` (`{ ownerId, ownerName, forecast }`). The owners' figures add up to `forecastOf`. |
| `forecastSums(forecast)` | True when won plus weighted is the forecast in every month and quarter, and the months add up to their quarter. |
| `forecastMonthsOf(forecast)`, `monthFiguresOf(facts, month, asOf)` | The months of a forecast, and the four figures of one month. |
| `factsOfOwner(facts, ownerId)` | The facts of one owner's deals. |
| `pipelineByStageOf(open)` | `StagePipeline[]`: `stageName`, `stageOrder`, `deals`, `openCents`, `weightedCents`. |
| `wonByMonthOf(closed, asOf, months = 12)` | `WonMonth[]`: `month`, `deals`, `amountCents`, the oldest first. |
| `ownerTotalsOf(facts, asOf)` | `OwnerTotals[]`, the largest open pipeline first. |
| `staleDealsOf(facts, asOf, days = 30)` | `StaleDeal[]`: an `OpenDeal` with `ownerName`, `idleDays` and `overdueDays`. |
| `conversionOf(facts, fromDay, toDay)` | `StageConversion[]` (`stageName`, `stageOrder`, `entered`, `movedOn`, `rate`), or null when `facts.changes` is null. |
| `lossReasonsOf(closed, fromDay, toDay)` | `LossReason[]`: `reason`, `deals`, `amountCents`. |
| `monthDetailOf(facts, month, asOf)` | `MonthDetail`, or null for a month with no page. |
| `weightedOf(deal)` | A deal's weighted amount. |
| `pageOf(rows, page, pageSize = 25)` | `Paged<T>` (`{ rows, total, page, pageSize }`). |
| `dayOf(at)`, `monthOf(day)`, `quarterOf(at)`, `addMonths`, `addQuarters`, `monthsOfQuarter`, `firstDayOf`, `lastDayOf`, `daysBetween`, `isMonth` | Calendar arithmetic on days, months and quarters. |

| Template | Import | Attributes |
|---|---|---|
| `<ForecastStatement>` | `@elements/metrics-sales/templates/forecast-statement` | `forecast`, `rows`, `monthLink?`, `label?` |
| `<MonthStatement>` | `@elements/metrics-sales/templates/month-statement` | `rows`, `label?` |
| `<StageChart>` | `@elements/metrics-sales/templates/stage-chart` | `stages`, `currency?` |
| `<WonChart>` | `@elements/metrics-sales/templates/won-chart` | `months`, `currency?`, `onMonth?` |
| `<InfoTitle>` | `@elements/metrics-sales/templates/info-title` | `title`, `about` |

The `rows` of `<ForecastStatement>` are `forecastRows(forecast, currency)`,
the four rows from Open to Forecast, or `ownerRows(owners, team, currency,
ownerHref)`, a row for each owner. The `rows` of `<MonthStatement>` are
`monthRows(figures, currency)` or `ownerMonthRows(owners, figures,
currency)`. `statementNote(forecast, currency)` is the line under a
statement's title.

## Configuration

`configure(opts?: MetricsSalesOptions, hooks?: MetricsSalesHooks): void`

| Option | Type | Default | Meaning |
|---|---|---|---|
| `currency` | `string` | `"USD"` | The currency every amount is written in. |

## Permissions

| `MetricsSalesAction` | Asked for by |
|---|---|
| `Read` | The `load` function of each page. The functions under Exports do not call `authorize`. |

## Tests

`elements test` runs the package's tests. No test reads a database. One file
checks every figure the four pages print for 420 generated deals against a
direct computation.
