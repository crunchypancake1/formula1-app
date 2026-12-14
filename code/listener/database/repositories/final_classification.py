"""Repository for classification tables (race and qualifying)."""

import logging
from typing import Optional

from database.client import PostgresClient
from database.repositories.base import RepositoryBase, safe_enum_name
from enums import ResultReason, ResultStatus


class FinalClassificationRepository(RepositoryBase):
    """Manages race_classification and qualifying_classification tables."""

    def __init__(self, postgres_client: PostgresClient, logger: Optional[logging.Logger] = None):
        super().__init__(postgres_client, logger)

    def insert_race_classification_batch(self, classifications: list):
        """
        Insert multiple race classification records in a batch.

        Each classification should be a dict with user_id and all required race-specific fields.
        """
        if not classifications:
            return

        sql = """
            INSERT INTO telemetry.race_classification (
                session_uid, user_id, position, num_laps, grid_position,
                num_pit_stops, result_status, result_reason,
                best_lap_time_ms, game_points, total_race_time, penalties_time,
                num_penalties, num_tyre_stints,
                tyre_stints_actual, tyre_stints_visual, tyre_stints_end_laps, source
            ) VALUES (
                %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, 'game'
            )
            ON CONFLICT (session_uid, user_id) DO UPDATE SET
                position = EXCLUDED.position,
                num_laps = EXCLUDED.num_laps,
                grid_position = EXCLUDED.grid_position,
                num_pit_stops = EXCLUDED.num_pit_stops,
                result_status = EXCLUDED.result_status,
                result_reason = EXCLUDED.result_reason,
                best_lap_time_ms = EXCLUDED.best_lap_time_ms,
                game_points = EXCLUDED.game_points,
                total_race_time = EXCLUDED.total_race_time,
                penalties_time = EXCLUDED.penalties_time,
                num_penalties = EXCLUDED.num_penalties,
                num_tyre_stints = EXCLUDED.num_tyre_stints,
                tyre_stints_actual = EXCLUDED.tyre_stints_actual,
                tyre_stints_visual = EXCLUDED.tyre_stints_visual,
                tyre_stints_end_laps = EXCLUDED.tyre_stints_end_laps,
                source = 'game'
        """

        params_list = [
            (
                c["session_uid"],
                c["user_id"],
                c["position"],
                c["num_laps"],
                c["grid_position"],
                c["num_pit_stops"],
                safe_enum_name(ResultStatus, c["result_status"], self._logger),
                safe_enum_name(ResultReason, c["result_reason"], self._logger) if c.get("result_reason") is not None else None,
                c["best_lap_time_ms"],
                c["game_points"],
                c["total_race_time"],
                c["penalties_time"],
                c["num_penalties"],
                c["num_tyre_stints"],
                c["tyre_stints_actual"],
                c["tyre_stints_visual"],
                c["tyre_stints_end_laps"],
            )
            for c in classifications
        ]

        self._execute_many_strict(sql, params_list, table_name="telemetry.race_classification")

    def insert_qualifying_classification_batch(self, classifications: list):
        """
        Insert multiple qualifying classification records in a batch.

        Each classification should be a dict with user_id and qualifying-specific fields.
        """
        if not classifications:
            return

        sql = """
            INSERT INTO telemetry.qualifying_classification (
                session_uid, user_id, position, num_laps,
                best_lap_time_ms, result_status, result_reason,
                game_points, penalties_time, num_penalties
            ) VALUES (
                %s, %s, %s, %s, %s, %s, %s, %s, %s, %s
            )
            ON CONFLICT (session_uid, user_id) DO UPDATE SET
                position = EXCLUDED.position,
                num_laps = EXCLUDED.num_laps,
                best_lap_time_ms = EXCLUDED.best_lap_time_ms,
                result_status = EXCLUDED.result_status,
                result_reason = EXCLUDED.result_reason,
                game_points = EXCLUDED.game_points,
                penalties_time = EXCLUDED.penalties_time,
                num_penalties = EXCLUDED.num_penalties
        """

        params_list = [
            (
                c["session_uid"],
                c["user_id"],
                c["position"],
                c["num_laps"],
                c["best_lap_time_ms"],
                safe_enum_name(ResultStatus, c["result_status"], self._logger),
                safe_enum_name(ResultReason, c["result_reason"], self._logger)
                if c.get("result_reason") is not None else None,
                c["game_points"],
                c["penalties_time"],
                c["num_penalties"],
            )
            for c in classifications
        ]

        self._execute_many_strict(sql, params_list, table_name="telemetry.qualifying_classification")

    # -- Derived classification (race sessions the game sends no classification for) --

    _RACE_SESSION_NAMES = ("RACE", "RACE_2", "RACE_3", "SPRINT_RACE")

    def sessions_missing_classification(self, min_age_seconds: float) -> list[str]:
        """Race sessions that ended at least min_age_seconds ago and have no classification row."""
        sql = """
            SELECT s.session_uid
            FROM telemetry.sessions s
            WHERE s.session_type = ANY(%s)
              AND EXISTS (
                  SELECT 1 FROM telemetry.events_race_control e
                  WHERE e.session_uid = s.session_uid AND e.event_code = 'SEND'
                    AND e.created_at < NOW() - make_interval(secs => %s)
              )
              AND NOT EXISTS (
                  SELECT 1 FROM telemetry.race_classification c
                  WHERE c.session_uid = s.session_uid
              )
        """
        return [r[0] for r in self._fetch_all(sql, (list(self._RACE_SESSION_NAMES), min_age_seconds))]

    def backfill_laps_from_frames(self, session_uid: str) -> int:
        """
        Insert laps found in car_frame that have no laps row.

        Applies the dispatcher's lap completion rule: a lap ends on the frame where
        last_lap_time_ms changes to a new non-zero value, taking its number, sectors
        and validity from the previous frame.
        """
        sql = """
            WITH f AS (
                SELECT cf.user_id,
                       COALESCE(cf.last_lap_time_ms, 0) AS last_lap,
                       LAG(COALESCE(cf.last_lap_time_ms, 0)) OVER w AS prev_last,
                       LAG(cf.current_lap_num) OVER w AS prev_lap,
                       LAG(cf.sector1_time_ms) OVER w AS prev_s1,
                       LAG(cf.sector2_time_ms) OVER w AS prev_s2,
                       LAG(cf.current_lap_invalid) OVER w AS prev_invalid
                FROM telemetry.car_frame cf
                JOIN telemetry.sessions s ON s.session_uid = cf.session_uid
                WHERE cf.session_uid = %s AND cf.timestamp >= s.session_start_utc
                WINDOW w AS (PARTITION BY cf.user_id ORDER BY cf.overall_frame_identifier)
            )
            INSERT INTO telemetry.laps (
                session_uid, user_id, lap_number, lap_time_ms,
                sector1_time_ms, sector2_time_ms, sector3_time_ms,
                is_valid, sector1_valid, sector2_valid, sector3_valid
            )
            SELECT %s, user_id, prev_lap, last_lap, prev_s1, prev_s2,
                   CASE WHEN prev_s1 IS NULL OR prev_s2 IS NULL
                             OR last_lap - prev_s1 - prev_s2 <= 0
                        THEN NULL ELSE last_lap - prev_s1 - prev_s2 END,
                   NOT COALESCE(prev_invalid, FALSE),
                   NOT COALESCE(prev_invalid, FALSE),
                   NOT COALESCE(prev_invalid, FALSE),
                   NOT COALESCE(prev_invalid, FALSE)
            FROM f
            WHERE prev_last IS NOT NULL AND prev_lap IS NOT NULL
              AND last_lap > 0 AND last_lap <> prev_last
            ON CONFLICT (session_uid, user_id, lap_number) DO NOTHING
        """
        return self._execute(sql, (session_uid, session_uid), table_name="telemetry.laps")

    def final_frame_state(self, session_uid: str) -> list[dict]:
        """Each driver's last car_frame values, with the stats the derived classification needs."""
        sql = """
            SELECT DISTINCT ON (cf.user_id)
                   cf.user_id, cf.result_status, cf.position, cf.grid_position,
                   cf.num_pit_stops, cf.penalties_seconds
            FROM telemetry.car_frame cf
            JOIN telemetry.sessions s ON s.session_uid = cf.session_uid
            WHERE cf.session_uid = %s AND cf.timestamp >= s.session_start_utc
            ORDER BY cf.user_id, cf.overall_frame_identifier DESC
        """
        rows = self._fetch_all(sql, (session_uid,))
        return [
            {
                "user_id": r[0], "result_status": r[1], "position": r[2],
                "grid_position": r[3], "num_pit_stops": r[4], "penalties_seconds": r[5],
            }
            for r in rows
        ]

    def lap_stats(self, session_uid: str) -> dict[int, dict]:
        """user_id -> {num_laps, best_lap_time_ms, total_ms, contiguous} from the laps table."""
        sql = """
            SELECT user_id, COUNT(*), MIN(lap_time_ms) FILTER (WHERE is_valid),
                   SUM(lap_time_ms), MAX(lap_number), COUNT(lap_time_ms),
                   MIN(lap_number)
            FROM telemetry.laps WHERE session_uid = %s AND lap_number > 0
            GROUP BY user_id
        """
        stats = {}
        for uid, count, best, total, max_lap, timed, min_lap in self._fetch_all(sql, (session_uid,)):
            stats[uid] = {
                "num_laps": count,
                "best_lap_time_ms": best,
                "total_ms": int(total) if total is not None else None,
                "contiguous": min_lap == 1 and max_lap == count and timed == count,
            }
        return stats

    def penalty_counts(self, session_uid: str) -> dict[int, int]:
        """user_id -> penalties that are not warnings."""
        sql = """
            SELECT user_id, COUNT(*) FROM telemetry.events_penalties
            WHERE session_uid = %s AND penalty_type <> 'WARNING' GROUP BY user_id
        """
        return {r[0]: r[1] for r in self._fetch_all(sql, (session_uid,))}

    def latest_retirement_reasons(self, session_uid: str) -> dict[int, str]:
        """user_id -> reason of the driver's latest retirement event."""
        sql = """
            SELECT DISTINCT ON (user_id) user_id, reason
            FROM telemetry.events_retirements WHERE session_uid = %s
            ORDER BY user_id, overall_frame_identifier DESC
        """
        return {r[0]: r[1] for r in self._fetch_all(sql, (session_uid,))}

    def tyre_stints(self, session_uid: str) -> dict[int, list[tuple]]:
        """user_id -> [(end_lap, actual_compound, visual_compound)] in stint order."""
        sql = """
            SELECT user_id, end_lap, actual_compound, visual_compound
            FROM telemetry.tyre_stints WHERE session_uid = %s
            ORDER BY user_id, stint_number
        """
        stints: dict[int, list[tuple]] = {}
        for uid, end_lap, actual, visual in self._fetch_all(sql, (session_uid,)):
            stints.setdefault(uid, []).append((end_lap, actual, visual))
        return stints

    def insert_derived_race_classification_batch(self, rows: list[dict]) -> None:
        """Insert derived rows; any existing row, including a game one, is kept."""
        if not rows:
            return
        sql = """
            INSERT INTO telemetry.race_classification (
                session_uid, user_id, position, num_laps, grid_position,
                num_pit_stops, result_status, result_reason,
                best_lap_time_ms, game_points, total_race_time, penalties_time,
                num_penalties, num_tyre_stints,
                tyre_stints_actual, tyre_stints_visual, tyre_stints_end_laps, source
            ) VALUES (
                %s, %s, %s, %s, %s, %s, %s, %s, %s, NULL, %s, %s, %s, %s, %s, %s, %s, 'derived'
            )
            ON CONFLICT (session_uid, user_id) DO NOTHING
        """
        params_list = [
            (
                r["session_uid"], r["user_id"], r["position"], r["num_laps"],
                r["grid_position"], r["num_pit_stops"], r["result_status"], r["result_reason"],
                r["best_lap_time_ms"], r["total_race_time"], r["penalties_time"],
                r["num_penalties"], r["num_tyre_stints"],
                r["tyre_stints_actual"], r["tyre_stints_visual"], r["tyre_stints_end_laps"],
            )
            for r in rows
        ]
        self._execute_many_strict(sql, params_list, table_name="telemetry.race_classification")
