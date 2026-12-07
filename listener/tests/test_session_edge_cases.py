"""Edge cases found in captured online sessions: time restarts, post-SEND frames, spurious RTMTs."""

import os, sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from types import SimpleNamespace

from services import LobbyInfoService, ParticipantsService

from .mock_repo import MockRepo
from .packet_builder import (
    build_event_flbk,
    build_event_lgot,
    build_event_rtmt,
    build_event_send,
    build_event_send_code,
    build_lap_data_packet,
    build_participants_packet,
    build_session_packet,
)
from .test_dispatcher import SESSION_UID, _make_dispatcher, _send_participants

QUALIFYING = 5


def _session(dispatcher, session_time, frame_id, session_type=15):
    dispatcher.handle_packet(build_session_packet(
        session_uid=SESSION_UID, session_time=session_time, frame_id=frame_id,
        session_type=session_type,
    ))


def _lap_data(dispatcher, session_time, frame_id, **kwargs):
    dispatcher.handle_packet(build_lap_data_packet(
        session_uid=SESSION_UID, session_time=session_time, frame_id=frame_id,
        num_drivers=2, positions=[1, 2], **kwargs,
    ))


class TestSessionTimeRestart:
    def test_restart_after_formation_lap_moves_the_anchor(self):
        dispatcher, sessions_repo, *_ = _make_dispatcher()
        _session(dispatcher, 1.0, 1)
        _session(dispatcher, 140.0, 8400)
        assert sessions_repo.call_count("update_session_start") == 0

        _session(dispatcher, 0.3, 8810)
        assert sessions_repo.call_count("update_session_start") == 1

    def test_restart_is_seen_on_any_packet(self):
        dispatcher, sessions_repo, *_ = _make_dispatcher()
        _session(dispatcher, 1.0, 1)
        _send_participants(dispatcher)
        _lap_data(dispatcher, 140.0, 8400)
        _lap_data(dispatcher, 0.1, 8801)
        assert sessions_repo.call_count("update_session_start") == 1

    def test_flashback_is_not_a_restart(self):
        dispatcher, sessions_repo, *_ = _make_dispatcher()
        _session(dispatcher, 1.0, 1, session_type=QUALIFYING)
        _session(dispatcher, 60.0, 3600, session_type=QUALIFYING)
        dispatcher.handle_packet(build_event_flbk(
            session_uid=SESSION_UID, session_time=60.0, frame_id=3601,
            flashback_frame_identifier=100, flashback_session_time=2.0,
        ))
        _session(dispatcher, 2.2, 3700, session_type=QUALIFYING)
        assert sessions_repo.call_count("update_session_start") == 0


class TestFramesAfterSessionEnd:
    def test_frames_after_send_are_dropped(self):
        dispatcher, _, _, car_frame_repo, *_ = _make_dispatcher()
        _session(dispatcher, 1.0, 1, session_type=QUALIFYING)
        _send_participants(dispatcher)
        _lap_data(dispatcher, 10.0, 600)
        _lap_data(dispatcher, 10.1, 606)
        written = car_frame_repo.call_count("insert_batch")
        assert written > 0

        dispatcher.handle_packet(build_event_send(session_uid=SESSION_UID, session_time=11.0, frame_id=660))
        written = car_frame_repo.call_count("insert_batch")
        _lap_data(dispatcher, 11.5, 0)
        _lap_data(dispatcher, 11.6, 6)
        assert car_frame_repo.call_count("insert_batch") == written


class TestRetirementConfirmation:
    def _ready(self, session_type=QUALIFYING):
        dispatcher, *_ = _make_dispatcher()
        clock = [0.0]
        dispatcher._clock = lambda: clock[0]
        _session(dispatcher, 1.0, 1, session_type=session_type)
        _send_participants(dispatcher)
        retirements_repo = dispatcher._events_service._retirements_repo
        return dispatcher, retirements_repo, clock

    def _rtmt(self, dispatcher, session_time, frame_id, vehicle_index, reason):
        dispatcher.handle_packet(build_event_rtmt(
            session_uid=SESSION_UID, session_time=session_time, frame_id=frame_id,
            vehicle_index=vehicle_index, reason=reason,
        ))

    def test_rtmt_for_a_car_that_keeps_running_is_discarded(self):
        dispatcher, retirements_repo, clock = self._ready()
        self._rtmt(dispatcher, 20.0, 1200, vehicle_index=0, reason=6)
        clock[0] = 1.0
        _lap_data(dispatcher, 21.0, 1260)
        clock[0] = 6.0
        _lap_data(dispatcher, 26.0, 1560)
        _lap_data(dispatcher, 26.1, 1566)
        assert retirements_repo.call_count("insert") == 0
        assert not dispatcher._pending_retirements.get(str(SESSION_UID))

    def test_rtmt_is_written_once_the_car_stays_out(self):
        dispatcher, retirements_repo, clock = self._ready()
        self._rtmt(dispatcher, 20.0, 1200, vehicle_index=1, reason=3)
        clock[0] = 0.5
        _lap_data(dispatcher, 20.5, 1230, result_statuses={1: 7})
        _lap_data(dispatcher, 20.6, 1236, result_statuses={1: 7})
        assert retirements_repo.call_count("insert") == 0
        clock[0] = 5.5
        _lap_data(dispatcher, 25.5, 1530, result_statuses={1: 7})
        _lap_data(dispatcher, 25.6, 1536, result_statuses={1: 7})
        assert retirements_repo.call_count("insert") == 1
        assert retirements_repo.last_call("insert")[1]["reason"] == "TERMINAL_DAMAGE"

    def test_brief_retired_status_that_reverts_is_discarded(self):
        dispatcher, retirements_repo, clock = self._ready()
        self._rtmt(dispatcher, 20.0, 1200, vehicle_index=1, reason=6)
        clock[0] = 0.5
        _lap_data(dispatcher, 20.5, 1230, result_statuses={1: 7})
        _lap_data(dispatcher, 25.5, 1530)
        clock[0] = 5.5
        _lap_data(dispatcher, 25.6, 1536)
        assert retirements_repo.call_count("insert") == 0

    def test_formation_lap_rtmt_for_a_car_that_starts_the_race_is_discarded(self):
        dispatcher, retirements_repo, clock = self._ready(session_type=15)
        self._rtmt(dispatcher, 30.0, 1800, vehicle_index=1, reason=6)
        clock[0] = 10.0
        _lap_data(dispatcher, 40.0, 2400, result_statuses={1: 7})
        _lap_data(dispatcher, 41.0, 2460, result_statuses={1: 7})
        _lap_data(dispatcher, 1.5, 8970)
        assert retirements_repo.call_count("insert") == 0
        dispatcher.handle_packet(build_event_lgot(session_uid=SESSION_UID, session_time=2.0, frame_id=9000))
        _lap_data(dispatcher, 2.5, 9030)
        _lap_data(dispatcher, 2.6, 9036)
        assert retirements_repo.call_count("insert") == 0
        assert not dispatcher._pending_retirements.get(str(SESSION_UID))

    def test_session_end_writes_a_held_rtmt_whose_car_is_out(self):
        dispatcher, retirements_repo, clock = self._ready()
        self._rtmt(dispatcher, 20.0, 1200, vehicle_index=1, reason=3)
        clock[0] = 1.0
        _lap_data(dispatcher, 21.0, 1260, result_statuses={1: 7})
        dispatcher.handle_packet(build_event_send(session_uid=SESSION_UID, session_time=22.0, frame_id=1320))
        assert retirements_repo.call_count("insert") == 1


class TestOvertakeModeEvents:
    def test_oven_is_recorded_without_a_user_map(self):
        dispatcher, _, _, _, race_control_repo, _ = _make_dispatcher()
        _session(dispatcher, 1.0, 1)
        dispatcher.handle_packet(build_event_send_code(SESSION_UID, 3.0, 180, "OVEN"))
        assert race_control_repo.last_call("insert")[1]["event_code"] == "OVEN"


class TestLapCompletionIgnoresInLapStatus:
    def test_remote_car_reporting_in_lap_still_completes_laps(self):
        dispatcher, *_ = _make_dispatcher()
        tyre_sets = MockRepo()
        dispatcher._tyre_sets_service = tyre_sets
        _session(dispatcher, 1.0, 1, session_type=QUALIFYING)
        _send_participants(dispatcher)
        _lap_data(dispatcher, 50.0, 3000, current_lap_num=1, driver_status=2)
        _lap_data(dispatcher, 140.0, 8400, current_lap_num=2, driver_status=2, last_lap_times={0: 90000, 1: 90100})
        _lap_data(dispatcher, 140.1, 8406, current_lap_num=2, driver_status=2, last_lap_times={0: 90000, 1: 90100})
        assert tyre_sets.call_count("on_lap_complete") == 0
        _lap_data(dispatcher, 230.0, 13800, current_lap_num=3, driver_status=2, last_lap_times={0: 91000, 1: 91100})
        _lap_data(dispatcher, 230.1, 13806, current_lap_num=3, driver_status=2, last_lap_times={0: 91000, 1: 91100})
        assert tyre_sets.call_count("on_lap_complete") == 2


class TestLobbySnapshot:
    def _packet(self):
        player = SimpleNamespace(
            m_name="Driver", team_id=1, car_number=7, nationality=1, platform=1,
            tech_level=0, ready_status=1, your_telemetry=1, show_online_names=1, ai_controlled=0,
        )
        return SimpleNamespace(header=SimpleNamespace(session_uid=0), num_players=1, lobby_players=[player])

    def test_lobby_is_written_under_the_next_session_only(self):
        repo = MockRepo()
        service = LobbyInfoService(repo)
        service.handle_lobby_info_packet(self._packet())
        assert repo.call_count("upsert") == 0

        service.attach_to_session("42")
        service.attach_to_session("43")
        assert repo.call_count("upsert") == 1
        assert repo.last_call("upsert")[0][0] == "42"


class TestAnonymousDrivers:
    def test_returning_driver_is_matched_by_nationality_number_platform(self):
        entries_repo = MockRepo(
            find_weekend_driver_name=None,
            find_returning_driver_name="fox20072203",
            insert_entries_batch={0: 353},
        )
        service = ParticipantsService(entries_repo)
        service.handle_participants_packet(_unpacked_participants(["Player"]))
        names = [e["driver_name"] for e in entries_repo.last_call("insert_entries_batch")[0][0]]
        assert names == ["fox20072203"]
        assert entries_repo.call_count("max_player_number") == 0

    def test_unmatched_driver_gets_a_new_player_name(self):
        entries_repo = MockRepo(
            find_weekend_driver_name=None,
            find_returning_driver_name=None,
            insert_entries_batch={0: 400},
            max_player_number=7,
        )
        service = ParticipantsService(entries_repo)
        service.handle_participants_packet(_unpacked_participants(["Player"]))
        names = [e["driver_name"] for e in entries_repo.last_call("insert_entries_batch")[0][0]]
        assert names == ["Player 8"]


def _unpacked_participants(names):
    from packets import unpack_participants
    from packets.packet_header import PACKET_HEADER_FORMAT_SIZE, unpack_packet_header

    data = build_participants_packet(
        session_uid=SESSION_UID, session_time=1.0, frame_id=1,
        num_drivers=len(names), driver_names=names,
    )
    header = unpack_packet_header(data[:PACKET_HEADER_FORMAT_SIZE])
    return unpack_participants(header, data[PACKET_HEADER_FORMAT_SIZE:])


class TestPlayerCarParked:
    def test_lap_data_tracks_whether_the_player_is_in_the_garage(self):
        dispatcher, *_ = _make_dispatcher()
        _session(dispatcher, 1.0, 1, session_type=QUALIFYING)
        _send_participants(dispatcher)
        _lap_data(dispatcher, 2.0, 60, driver_status=0)
        _lap_data(dispatcher, 2.1, 66, driver_status=0)
        assert dispatcher._player_car_parked.get(str(SESSION_UID)) is True
        _lap_data(dispatcher, 3.0, 120, driver_status=4)
        _lap_data(dispatcher, 3.1, 126, driver_status=4)
        assert dispatcher._player_car_parked.get(str(SESSION_UID)) is False

    def test_a_retired_player_car_is_parked(self):
        dispatcher, *_ = _make_dispatcher()
        _session(dispatcher, 1.0, 1, session_type=QUALIFYING)
        _send_participants(dispatcher)
        _lap_data(dispatcher, 2.0, 60, result_statuses={0: 7, 1: 7})
        _lap_data(dispatcher, 2.1, 66, result_statuses={0: 7, 1: 7})
        assert dispatcher._player_car_parked.get(str(SESSION_UID)) is True


class TestLapCompletionFromLapData:
    def _ready(self, session_type=QUALIFYING):
        dispatcher, *_ = _make_dispatcher()
        _session(dispatcher, 1.0, 1, session_type=session_type)
        _send_participants(dispatcher)
        tyre_sets = MockRepo()
        dispatcher._tyre_sets_service = tyre_sets
        return dispatcher, dispatcher._lap_history_service._laps_repo, tyre_sets

    def test_first_frame_only_seeds(self):
        dispatcher, laps_repo, tyre_sets = self._ready()
        _lap_data(dispatcher, 50.0, 3000, current_lap_num=2, last_lap_times={0: 90000, 1: 90100})
        assert laps_repo.call_count("insert_lap_if_absent") == 0
        assert tyre_sets.call_count("on_lap_complete") == 0

    def test_lap_is_stored_with_the_previous_frames_number_and_sectors(self):
        dispatcher, laps_repo, tyre_sets = self._ready()
        _lap_data(dispatcher, 50.0, 3000, current_lap_num=1, last_lap_times={0: 0, 1: 0})
        _lap_data(dispatcher, 140.0, 8400, current_lap_num=2, last_lap_times={0: 90500, 1: 0})
        _lap_data(dispatcher, 140.1, 8406, current_lap_num=2, last_lap_times={0: 90500, 1: 0})
        assert laps_repo.call_count("insert_lap_if_absent") == 1
        lap = laps_repo.last_call("insert_lap_if_absent")[0][0]
        # builder: car 0 sector1 30000, sector2 28000
        assert lap == (str(SESSION_UID), 100, 1, 90500, 30000, 28000, 32500, True, True, True, True)
        assert tyre_sets.call_count("on_lap_complete") == 1
        assert tyre_sets.last_call("on_lap_complete")[0][3] == 1

    def test_invalid_previous_frame_marks_the_lap_invalid(self):
        dispatcher, laps_repo, _ = self._ready()
        _lap_data(dispatcher, 50.0, 3000, current_lap_num=1, last_lap_times={0: 0, 1: 0}, invalid_cars={0})
        _lap_data(dispatcher, 140.0, 8400, current_lap_num=2, last_lap_times={0: 90500, 1: 0})
        _lap_data(dispatcher, 140.1, 8406, current_lap_num=2, last_lap_times={0: 90500, 1: 0})
        assert laps_repo.last_call("insert_lap_if_absent")[0][0][7] is False

    def test_final_lap_completes_without_a_lap_number_increment(self):
        dispatcher, laps_repo, tyre_sets = self._ready()
        _lap_data(dispatcher, 50.0, 3000, current_lap_num=3, last_lap_times={0: 90000, 1: 90100})
        _lap_data(dispatcher, 140.0, 8400, current_lap_num=3, last_lap_times={0: 91234, 1: 90100})
        _lap_data(dispatcher, 140.1, 8406, current_lap_num=3, last_lap_times={0: 91234, 1: 90100})
        assert laps_repo.call_count("insert_lap_if_absent") == 1
        lap = laps_repo.last_call("insert_lap_if_absent")[0][0]
        assert lap[2] == 3 and lap[3] == 91234
        assert tyre_sets.last_call("on_lap_complete")[0][3] == 3

    def test_flashback_reseeds_the_state(self):
        dispatcher, laps_repo, _ = self._ready()
        _lap_data(dispatcher, 50.0, 3000, current_lap_num=2, last_lap_times={0: 90000, 1: 90100})
        dispatcher.handle_packet(build_event_flbk(
            session_uid=SESSION_UID, session_time=60.0, frame_id=3600,
            flashback_frame_identifier=100, flashback_session_time=40.0,
        ))
        _lap_data(dispatcher, 41.0, 3700, current_lap_num=1, last_lap_times={0: 95000, 1: 90100})
        assert laps_repo.call_count("insert_lap_if_absent") == 0


class TestDerivedClassificationTrigger:
    def _ready(self, session_type=15):
        dispatcher, *_ = _make_dispatcher()
        clock = [0.0]
        dispatcher._clock = lambda: clock[0]
        _session(dispatcher, 1.0, 1, session_type=session_type)
        _send_participants(dispatcher)
        repo = dispatcher._final_classification_service._final_classification_repo
        return dispatcher, repo, clock

    def _send(self, dispatcher):
        dispatcher.handle_packet(build_event_send(session_uid=SESSION_UID, session_time=22.0, frame_id=1320))

    def test_race_without_a_classification_is_derived_after_the_delay(self):
        dispatcher, repo, clock = self._ready()
        self._send(dispatcher)
        clock[0] = 59.0
        dispatcher.on_idle()
        assert repo.call_count("final_frame_state") == 0
        clock[0] = 61.0
        dispatcher.on_idle()
        assert repo.call_count("backfill_laps_from_frames") == 1

    def test_derivation_runs_once(self):
        dispatcher, repo, clock = self._ready()
        self._send(dispatcher)
        clock[0] = 61.0
        dispatcher.on_idle()
        dispatcher.on_idle()
        assert repo.call_count("backfill_laps_from_frames") == 1

    def test_a_received_classification_prevents_derivation(self):
        dispatcher, repo, clock = self._ready()
        self._send(dispatcher)
        dispatcher._final_classification_service._processed_sessions.add(str(SESSION_UID))
        clock[0] = 61.0
        dispatcher.on_idle()
        assert repo.call_count("backfill_laps_from_frames") == 0

    def test_qualifying_is_never_derived(self):
        dispatcher, repo, clock = self._ready(session_type=QUALIFYING)
        self._send(dispatcher)
        clock[0] = 61.0
        dispatcher.on_idle()
        assert repo.call_count("backfill_laps_from_frames") == 0

    def test_a_packet_also_runs_due_derivations(self):
        dispatcher, repo, clock = self._ready()
        self._send(dispatcher)
        clock[0] = 61.0
        _lap_data(dispatcher, 23.0, 1400)
        assert repo.call_count("backfill_laps_from_frames") == 1
