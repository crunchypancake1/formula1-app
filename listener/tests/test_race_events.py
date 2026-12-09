import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

import json
from unittest.mock import MagicMock
from urllib.error import URLError

from services.race_events import RaceEventPublisher


def _publisher(opener):
    return RaceEventPublisher("acct", "queue", "token", opener=opener, sleep=lambda _: None)


def test_posts_message_to_queue_endpoint():
    opener = MagicMock()
    _publisher(opener).publish_race_finished("123").join()

    request = opener.call_args.args[0]
    assert request.full_url.endswith("/accounts/acct/queues/queue/messages")
    assert request.get_header("Authorization") == "Bearer token"
    assert json.loads(request.data)["body"]["session_uid"] == "123"


def test_retries_then_succeeds():
    opener = MagicMock(side_effect=[URLError("down"), URLError("down"), MagicMock()])
    _publisher(opener).publish_race_finished("123").join()
    assert opener.call_count == 3


def test_gives_up_after_three_attempts():
    opener = MagicMock(side_effect=URLError("down"))
    _publisher(opener).publish_race_finished("123").join()
    assert opener.call_count == 3
