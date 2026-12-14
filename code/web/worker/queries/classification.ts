import {
  provisionalResults,
  qualifyingClassification,
  raceClassification,
  type SessionRow,
  type Sql,
} from "@f1/db";
import { sessionKind, type BoardRow } from "../../shared/board";
import type { Classification } from "../../shared/classification";
import { fromProvisional, fromQualifying, fromRace } from "../classification";

/**
 * What a finished session shows: the game's classification, the one the
 * listener derived from frames, or a provisional standing from each car's last
 * frame when neither exists. Null for practice.
 */
export async function sessionClassification(
  sql: Sql,
  session: SessionRow,
  board: readonly BoardRow[]
): Promise<Classification | null> {
  const kind = sessionKind(session.session_type);
  if (kind === "practice") return null;

  const byUser = new Map(board.map((r) => [r.user_id, r]));
  if (kind === "race") {
    const rows = await raceClassification(sql, session.session_uid);
    if (rows.length > 0) return fromRace(rows, byUser);
  } else {
    const rows = await qualifyingClassification(sql, session.session_uid);
    if (rows.length > 0) return fromQualifying(rows, byUser);
  }
  return fromProvisional(await provisionalResults(sql, session), byUser);
}
