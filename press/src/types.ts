/** A statement the article may use. Every number the writer uses must come from the facts it cites. */
export interface Fact {
  id: string;
  text: string;
}

export interface ResultRow {
  position: number;
  driver: string;
  team: string | null;
  detail: string;
  points: number | null;
}

export interface SessionResults {
  session: string;
  rows: ResultRow[];
}

export interface StandingRow {
  position: number;
  driver: string;
  points: number;
  change: number;
}

/** Everything the writer and the page need for one weekend. */
export interface WeekendFacts {
  weekendLink: string;
  seasonLink: string | null;
  track: string;
  slug: string;
  facts: Fact[];
  results: SessionResults[];
  standings: StandingRow[];
}
