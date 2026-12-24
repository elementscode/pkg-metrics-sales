import { count, dealsText, money, moneyWithCents, monthLong, monthName, quarterName } from "./format";
import { ABOUT } from "./metrics";
import { Forecast, ForecastFigures, Month, OwnerForecast, OwnerMonth } from "./models";

/*
 * The rows and columns of the forecast statement, which the overview and
 * the forecast page show with a column for each month, and the month page
 * shows for one month. Nothing here reads a hook or the clock.
 */

/**
 * How a row is drawn: a memo is shown for comparison and is not in the sum,
 * a line is added, and the total closes the lines over it.
 */
export type StatementLevel = "memo" | "line" | "total";

/** One row of the forecast statement before its figures are written. */
export interface StatementLine {
  label: string;

  /** What the row counts, for the row's info button. */
  about: string;
  level: StatementLevel;

  /** The row's amount of a month or a quarter. */
  value: (figures: ForecastFigures) => number;

  /** The deals behind the amount, or null for a row with no such count. */
  deals: ((figures: ForecastFigures) => number) | null;
}

/**
 * The rows of the forecast statement, in order: the open deals as a memo,
 * then what is won so far plus the weighted open deals, which is the
 * forecast.
 */
export const FORECAST_LINES: StatementLine[] = [
  {
    label: "Open",
    about: ABOUT.openExpected,
    level: "memo",
    value: (figures) => figures.openCents,
    deals: (figures) => figures.openDeals,
  },
  {
    label: "Won so far",
    about: ABOUT.wonSoFar,
    level: "line",
    value: (figures) => figures.wonCents,
    deals: (figures) => figures.wonDeals,
  },
  {
    label: "Weighted open",
    about: ABOUT.weightedOpen,
    level: "line",
    value: (figures) => figures.weightedCents,
    deals: null,
  },
  {
    label: "Forecast",
    about: ABOUT.forecast,
    level: "total",
    value: (figures) => figures.forecastCents,
    deals: null,
  },
];

/** One column of the statement: a month, or the sum of a quarter's months. */
export interface StatementColumn {
  /** The month, or null for the column of a quarter's sum. */
  month: Month | null;

  /** The column's heading, "Dec 26" or "Quarter", and its title in words. */
  label: string;
  title: string;

  /** True for the month of the "as of" day. */
  current: boolean;
}

/** One row of a statement as it is printed, a figure for each column. */
export interface StatementRow {
  label: string;

  /** What the row counts, or "" for a row with no info button. */
  about: string;
  level: StatementLevel;

  /** The link of the row's name, or "" for a name that is text. */
  href: string;
  cells: string[];
}

/** The columns of a forecast, in order: the three months of each quarter, then the quarter's sum. */
export function columnsOf(forecast: Forecast): StatementColumn[] {
  return forecast.quarters.flatMap((quarter) => {
    const months = quarter.months.map((each) => {
      return { month: each.month, label: monthName(each.month), title: monthLong(each.month), current: each.current };
    });

    return [...months, { month: null, label: "Quarter", title: quarterName(quarter.quarter), current: false }];
  });
}

/* The figures of a forecast in the order of its columns. */
function figuresOf(forecast: Forecast): ForecastFigures[] {
  return forecast.quarters.flatMap((quarter) => [...quarter.months, quarter.total]);
}

/* True when an amount of these figures is not a whole unit of the
   currency. The amounts of a statement are then all written with cents, so
   the amounts of a column add up as a person reads them. */
function hasCents(figures: ForecastFigures[]): boolean {
  return figures.some((each) => FORECAST_LINES.some((line) => line.value(each) % 100 !== 0));
}

/** An amount as a statement writes it: with cents when cents is true. */
export function statementFigure(value: number, withCents: boolean, currency: string): string {
  return withCents ? moneyWithCents(value, currency) : money(value, currency);
}

/**
 * The four rows of the forecast statement, with a figure for each column of
 * columnsOf.
 */
export function forecastRows(forecast: Forecast, currency: string): StatementRow[] {
  const figures = figuresOf(forecast);
  const withCents = hasCents(figures);

  return FORECAST_LINES.map((line) => {
    return {
      label: line.label,
      about: line.about,
      level: line.level,
      href: "",
      cells: figures.map((each) => statementFigure(line.value(each), withCents, currency)),
    };
  });
}

/**
 * The forecast owner by owner: a row for each owner with their forecast of
 * each column, and a last row with the forecast of the team, which the rows
 * over it add up to. ownerHref returns the link of an owner's name, or ""
 * for a name that is text.
 */
export function ownerRows(
  owners: OwnerForecast[],
  team: Forecast,
  currency: string,
  ownerHref: (ownerId: string | null) => string,
): StatementRow[] {
  const all = [...owners.map((each) => each.forecast), team].map(figuresOf);
  const withCents = all.some(hasCents);

  const rows: StatementRow[] = owners.map((each, index) => {
    return {
      label: each.ownerName,
      about: "",
      level: "line",
      href: ownerHref(each.ownerId),
      cells: all[index].map((figures) => statementFigure(figures.forecastCents, withCents, currency)),
    };
  });

  rows.push({
    label: "Forecast",
    about: ABOUT.forecastByOwner,
    level: "total",
    href: "",
    cells: figuresOf(team).map((figures) => statementFigure(figures.forecastCents, withCents, currency)),
  });

  return rows;
}

/**
 * The line under a statement's title: how its rows add up, and the open
 * deals that are in none of its months, when there are any.
 */
export function statementNote(forecast: Forecast, currency: string): string {
  const sum = "Won so far plus weighted open is the forecast.";

  if (forecast.outsideDeals === 0) {
    return sum;
  }

  const deals = forecast.outsideDeals === 1 ? "1 open deal" : `${count(forecast.outsideDeals)} open deals`;
  const verb = forecast.outsideDeals === 1 ? "is" : "are";
  const amount = money(forecast.outsideCents, currency);

  return `${sum} ${deals} worth ${amount} ${verb} in none of these months: expected earlier or later, or with no expected close day.`;
}

/** One row of the statement of a single month: a name, a quiet note and a figure. */
export interface MonthRow {
  label: string;
  about: string;
  level: StatementLevel;

  /** The deals behind the figure, as "12 deals", or "". */
  note: string;
  text: string;
}

/** The four rows of the forecast statement for the figures of one month. */
export function monthRows(figures: ForecastFigures, currency: string): MonthRow[] {
  const withCents = hasCents([figures]);

  return FORECAST_LINES.map((line) => {
    return {
      label: line.label,
      about: line.about,
      level: line.level,
      note: line.deals === null ? "" : dealsText(line.deals(figures)),
      text: statementFigure(line.value(figures), withCents, currency),
    };
  });
}

/**
 * The forecast of one month owner by owner: a row for each owner with
 * their forecast and the deals behind it, and a last row with the month's
 * forecast, which the rows over it add up to.
 */
export function ownerMonthRows(owners: OwnerMonth[], figures: ForecastFigures, currency: string): MonthRow[] {
  const withCents = hasCents([...owners, figures]);

  const rows: MonthRow[] = owners.map((each) => {
    return {
      label: each.ownerName,
      about: "",
      level: "line",
      note: dealsText(each.wonDeals + each.openDeals),
      text: statementFigure(each.forecastCents, withCents, currency),
    };
  });

  rows.push({
    label: "Forecast",
    about: ABOUT.forecastByOwner,
    level: "total",
    note: "",
    text: statementFigure(figures.forecastCents, withCents, currency),
  });

  return rows;
}
