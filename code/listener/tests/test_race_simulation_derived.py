"""Derived race classification and frame-based lap backfill, against the race scenario's rows."""

import pytest

from database.repositories import FinalClassificationRepository
from services import FinalClassificationService

from utils.bounded_set import BoundedSet

from .scenario import NUM_DRIVERS, SESSION_UID, generate_race_scenario

_UID = str(SESSION_UID)


def _all(db_client, sql, params=()):
    with db_client.connection() as conn:
        with conn.cursor() as cur:
            cur.execute(sql, params)
            return cur.fetchall()


def _run(db_client, sql, params=()):
    with db_client.connection() as conn:
        with conn.cursor() as cur:
            cur.execute(sql, params)
        conn.commit()


class TestDerivedClassification:
    @pytest.fixture(scope="class", autouse=True)
    def run_simulation(self, dispatcher):
        for packet_bytes in generate_race_scenario():
            dispatcher.handle_packet(packet_bytes)

    @pytest.fixture
    def service(self, db_client, logger):
        repo = FinalClassificationRepository(db_client, logger)
        return FinalClassificationService(repo, None, logger), repo

    def test_backfill_adds_missing_laps_and_keeps_existing_ones(self, db_client, service):
        svc, repo = service
        # Lap Data now reports a new last lap time each time the lap number increments.
        _run(db_client, """
            UPDATE telemetry.car_frame SET last_lap_time_ms = 80000 + current_lap_num * 1000
            WHERE session_uid = %s AND timestamp >= (
                SELECT session_start_utc FROM telemetry.sessions WHERE session_uid = %s)
        """, (_UID, _UID))
        _run(db_client, "DELETE FROM telemetry.laps WHERE session_uid = %s AND lap_number = 2", (_UID,))
        before = {r[0]: r[1] for r in _all(
            db_client,
            "SELECT lap_number, MIN(lap_time_ms) FROM telemetry.laps WHERE session_uid = %s GROUP BY 1",
            (_UID,))}

        repo.backfill_laps_from_frames(_UID)

        rows = _all(db_client, """
            SELECT user_id, lap_number, lap_time_ms FROM telemetry.laps
            WHERE session_uid = %s AND lap_number = 2
        """, (_UID,))
        assert len(rows) == NUM_DRIVERS
        assert all(r[2] == 83000 for r in rows)
        after = {r[0]: r[1] for r in _all(
            db_client,
            "SELECT lap_number, MIN(lap_time_ms) FROM telemetry.laps WHERE session_uid = %s GROUP BY 1",
            (_UID,))}
        for lap_number, lap_time in before.items():
            assert after[lap_number] == lap_time

    def test_derives_when_no_classification_exists_and_the_game_one_replaces_it(
        self, db_client, dispatcher, service,
    ):
        svc, repo = service
        _run(db_client, "DELETE FROM telemetry.race_classification WHERE session_uid = %s", (_UID,))

        assert svc.derive_race_classification(_UID) == NUM_DRIVERS
        rows = _all(db_client, """
            SELECT position, source, num_laps, result_status FROM telemetry.race_classification
            WHERE session_uid = %s ORDER BY position
        """, (_UID,))
        assert [r[0] for r in rows] == list(range(1, NUM_DRIVERS + 1))
        assert {r[1] for r in rows} == {"derived"}
        assert all(r[2] >= 1 for r in rows)

        # A real classification replaces the derived rows.
        dispatcher._final_classification_service._processed_sessions = BoundedSet()
        for packet_bytes in generate_race_scenario():
            dispatcher.handle_packet(packet_bytes)
        sources = {r[0] for r in _all(
            db_client, "SELECT source FROM telemetry.race_classification WHERE session_uid = %s", (_UID,))}
        assert sources == {"game"}

    def test_derivation_never_overwrites_existing_rows(self, db_client, service):
        svc, _ = service
        before = _all(db_client, """
            SELECT user_id, position, source FROM telemetry.race_classification
            WHERE session_uid = %s ORDER BY user_id""", (_UID,))
        svc.derive_race_classification(_UID)
        after = _all(db_client, """
            SELECT user_id, position, source FROM telemetry.race_classification
            WHERE session_uid = %s ORDER BY user_id""", (_UID,))
        assert before == after

    def test_startup_pass_finds_ended_races_without_a_classification(self, db_client, service):
        svc, repo = service
        _run(db_client, """
            INSERT INTO telemetry.events_race_control
                (session_uid, overall_frame_identifier, event_code, session_time, created_at)
            VALUES (%s, 2000000000, 'SEND', 100.0, NOW() - INTERVAL '5 minutes')
        """, (_UID,))
        assert _UID not in repo.sessions_missing_classification(60.0)

        _run(db_client, "DELETE FROM telemetry.race_classification WHERE session_uid = %s", (_UID,))
        assert _UID in repo.sessions_missing_classification(60.0)

        svc.derive_missing(60.0)
        assert _UID not in repo.sessions_missing_classification(60.0)
        assert _all(db_client, "SELECT DISTINCT source FROM telemetry.race_classification WHERE session_uid = %s",
                    (_UID,)) == [("derived",)]
