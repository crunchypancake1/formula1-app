"""Final classification service for handling Final Classification packets (Packet 8)."""

import json
import logging
import os
import time
from typing import Optional

from database.repositories import FinalClassificationRepository
from database.repositories.base import safe_enum_name
from enums import ActualTyreCompound, ResultStatus, VisualTyreCompound
from enums.session_types import SessionTypeIDs
from services.race_events import RaceEventPublisher
from utils.bounded_set import BoundedSet

# Session types that are races (including sprints)
RACE_SESSION_TYPES = {
    SessionTypeIDs.RACE.value,
    SessionTypeIDs.RACE_2.value,
    SessionTypeIDs.RACE_3.value,
    SessionTypeIDs.SPRINT_RACE.value,
}

# The races that end a weekend; the sprint has its own classification but no report of its own
MAIN_RACE_SESSION_TYPES = RACE_SESSION_TYPES - {SessionTypeIDs.SPRINT_RACE.value}

# result_status values for a car still in the race or past the flag
_RUNNING_STATUSES = {ResultStatus.ACTIVE.value, ResultStatus.FINISHED.value}


def _compound_code(enum_class, name: str) -> int:
    """Map a stored compound name back to the game's integer ('UNKNOWN_<n>' -> n)."""
    if name.startswith("UNKNOWN_"):
        return int(name[len("UNKNOWN_"):])
    return enum_class[name].value


class FinalClassificationService:
    """
    Handles Final Classification packets (Packet 8).

    Writes to race_classification or qualifying_classification table based on session type,
    then closes the session. Falls back to dead-letter queue on DB failure.
    Uses user_id (resolved from user_map) instead of car_index.
    """

    def __init__(
        self,
        final_classification_repo: FinalClassificationRepository,
        session_service,
        logger: Optional[logging.Logger] = None,
        dead_letter_dir: Optional[str] = None,
        race_events: Optional[RaceEventPublisher] = None,
    ):
        self._race_events = race_events
        self._final_classification_repo = final_classification_repo
        self._session_service = session_service
        self._logger = logger or logging.getLogger(__name__)
        self._processed_sessions = BoundedSet(max_size=100)
        self._dead_letter_dir = dead_letter_dir

    def handle_final_classification_packet(self, packet, user_map: dict[int, int]):
        """
        Process a Final Classification packet.

        Args:
            packet: FinalClassificationPacket from packets.unpack_final_classification()
            user_map: car_index -> user_id mapping for the session
        """
        session_uid = str(packet.header.session_uid)

        status_counts = {}
        for fc in packet.final_classifications:
            status_counts[fc.result_status] = status_counts.get(fc.result_status, 0) + 1
        self._logger.info(
            f"Session {session_uid}: FinalClassification packet received, "
            f"result_status distribution: {status_counts}"
        )

        if session_uid in self._processed_sessions:
            self._logger.debug(
                f"Session {session_uid}: Ignoring duplicate Final Classification packet"
            )
            return

        session_type = self._session_service.get_session_type(session_uid)
        if session_type is None:
            self._logger.error(
                f"Session {session_uid}: Session type unknown, cannot process final classification"
            )
            return

        is_race = session_type in RACE_SESSION_TYPES

        classifications = []
        for car_index, fc in enumerate(packet.final_classifications):
            if fc.result_status == 0:
                continue

            user_id = user_map.get(car_index)
            if user_id is None:
                self._logger.warning(
                    f"Session {session_uid}: Cannot resolve car_index {car_index} to user_id for classification"
                )
                continue

            classification = {
                "session_uid": session_uid,
                "user_id": user_id,
                "position": fc.position,
                "num_laps": fc.num_of_laps,
                "result_status": fc.result_status,
                "result_reason": fc.result_reason,
                "best_lap_time_ms": fc.best_lap_time_in_ms if fc.best_lap_time_in_ms > 0 else None,
                # What the game itself awarded. League points are derived from
                # position separately; this is kept as the raw record.
                "game_points": fc.points,
                "penalties_time": fc.penalties_time if fc.penalties_time != 255 else 0,
                "num_penalties": fc.num_of_penalties,
            }

            if is_race:
                num_stints = fc.num_of_tyre_stints
                end_laps = [
                    lap if lap != 255 else None
                    for lap in fc.tyre_stints_end_laps[:num_stints]
                ]
                classification.update({
                    "grid_position": fc.grid_position,
                    "num_pit_stops": fc.num_pit_stops,
                    "total_race_time": fc.total_race_time,
                    "num_tyre_stints": num_stints,
                    "tyre_stints_actual": fc.tyre_stints_actual[:num_stints],
                    "tyre_stints_visual": fc.tyre_stints_visual[:num_stints],
                    "tyre_stints_end_laps": end_laps,
                })

            classifications.append(classification)

        if not classifications:
            self._processed_sessions.add(session_uid)
            return

        try:
            if is_race:
                self._final_classification_repo.insert_race_classification_batch(classifications)
                self._logger.info(
                    f"Session {session_uid}: Inserted {len(classifications)} race classification records"
                )
            else:
                self._final_classification_repo.insert_qualifying_classification_batch(classifications)
                self._logger.info(
                    f"Session {session_uid}: Inserted {len(classifications)} qualifying classification records"
                )
        except Exception as e:
            self._logger.error(
                f"Session {session_uid}: DB write failed, writing dead letter: {e}",
                exc_info=True,
            )
            self._write_dead_letter(session_uid, classifications, is_race)
            return

        self._logger.info(f"Session {session_uid} completed (Final Classification received)")
        self._processed_sessions.add(session_uid)
        if session_type in MAIN_RACE_SESSION_TYPES:
            self._announce_race(session_uid)

    def has_processed(self, session_uid: str) -> bool:
        """Whether the game's Final Classification for this session has been handled."""
        return session_uid in self._processed_sessions

    def derive_race_classification(self, session_uid: str) -> int:
        """
        Build and store a race classification from the session's recorded frames.

        Used when the game sends none (a retired player gets no results telemetry).
        Existing rows, including the game's, are never overwritten. Returns the
        number of rows derived.
        """
        repo = self._final_classification_repo
        repo.backfill_laps_from_frames(session_uid)

        frames = repo.final_frame_state(session_uid)
        if not frames:
            return 0
        lap_stats = repo.lap_stats(session_uid)
        penalty_counts = repo.penalty_counts(session_uid)
        retirement_reasons = repo.latest_retirement_reasons(session_uid)
        stints = repo.tyre_stints(session_uid)

        rows = []
        for f in frames:
            user_id = f["user_id"]
            status = f["result_status"]
            stats = lap_stats.get(user_id)
            num_laps = stats["num_laps"] if stats else 0
            total = (
                stats["total_ms"] / 1000.0
                if stats and stats["contiguous"] and stats["total_ms"] is not None
                else None
            )
            user_stints = stints.get(user_id, [])
            running = status in _RUNNING_STATUSES
            rows.append({
                "session_uid": session_uid,
                "user_id": user_id,
                "_sort": (0 if running else 1, -num_laps, f["position"] or 255),
                "num_laps": num_laps,
                "grid_position": f["grid_position"] or 0,
                "num_pit_stops": f["num_pit_stops"] or 0,
                "result_status": safe_enum_name(ResultStatus, status or 0, self._logger),
                "result_reason": None if running else retirement_reasons.get(user_id),
                "best_lap_time_ms": stats["best_lap_time_ms"] if stats else None,
                "total_race_time": total,
                "penalties_time": f["penalties_seconds"] or 0,
                "num_penalties": penalty_counts.get(user_id, 0),
                "num_tyre_stints": len(user_stints),
                "tyre_stints_actual": [_compound_code(ActualTyreCompound, st[1]) for st in user_stints],
                "tyre_stints_visual": [_compound_code(VisualTyreCompound, st[2]) for st in user_stints],
                "tyre_stints_end_laps": [st[0] for st in user_stints],
            })

        rows.sort(key=lambda r: r["_sort"])
        for position, row in enumerate(rows, start=1):
            row["position"] = position
            del row["_sort"]

        repo.insert_derived_race_classification_batch(rows)
        self._logger.info(
            "Session %s: no Final Classification — derived %d results", session_uid, len(rows)
        )
        # The session type isn't known here (this also runs at startup); the press Worker
        # ignores sprints, so every derived race is announced.
        self._announce_race(session_uid)
        return len(rows)

    def _announce_race(self, session_uid: str) -> None:
        if self._race_events is None:
            return
        try:
            self._race_events.publish_race_finished(session_uid)
        except Exception as e:
            self._logger.error(f"Session {session_uid}: could not announce the race: {e}")

    def derive_missing(self, min_age_seconds: float) -> None:
        """Derive a classification for every ended race that has none (startup pass)."""
        for session_uid in self._final_classification_repo.sessions_missing_classification(
            min_age_seconds
        ):
            try:
                self.derive_race_classification(session_uid)
            except Exception as e:
                self._logger.error(
                    "Session %s: deriving the classification failed: %s", session_uid, e,
                    exc_info=True,
                )

    def _write_dead_letter(self, session_uid: str, classifications: list, is_race: bool):
        if not self._dead_letter_dir:
            self._logger.error("No dead-letter directory configured, data lost for session %s", session_uid)
            return

        try:
            os.makedirs(self._dead_letter_dir, exist_ok=True)
            filename = f"{session_uid}_{int(time.time())}.json"
            filepath = os.path.join(self._dead_letter_dir, filename)
            with open(filepath, "w") as f:
                json.dump({
                    "session_uid": session_uid,
                    "classifications": classifications,
                    "is_race": is_race
                }, f)
            self._logger.info("Dead letter written: %s", filepath)
        except Exception as e:
            self._logger.error("Failed to write dead letter for session %s: %s", session_uid, e)

    def replay_dead_letters(self):
        if not self._dead_letter_dir or not os.path.isdir(self._dead_letter_dir):
            return

        files = sorted(f for f in os.listdir(self._dead_letter_dir) if f.endswith(".json"))
        if not files:
            return

        self._logger.info("Replaying %d dead-letter file(s)", len(files))
        for filename in files:
            filepath = os.path.join(self._dead_letter_dir, filename)
            try:
                with open(filepath, "r") as f:
                    data = json.load(f)

                is_race = data["is_race"]
                if is_race:
                    self._final_classification_repo.insert_race_classification_batch(data["classifications"])
                else:
                    self._final_classification_repo.insert_qualifying_classification_batch(data["classifications"])

                session_uid = data["session_uid"]
                os.remove(filepath)
                self._logger.info("Replayed dead letter: %s (session %s)", filename, session_uid)
            except Exception as e:
                self._logger.error("Failed to replay dead letter %s: %s", filename, e)
