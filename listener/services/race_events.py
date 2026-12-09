"""Tells Cloudflare that a race has been classified, so the press Worker can write the report."""

import json
import logging
import threading
import time
from datetime import datetime, timezone
from typing import Callable, Optional
from urllib.request import Request, urlopen

_API_URL = "https://api.cloudflare.com/client/v4/accounts/{account_id}/queues/{queue_id}/messages"
_ATTEMPTS = 3
_RETRY_DELAY_SECONDS = 5.0
_TIMEOUT_SECONDS = 10


class RaceEventPublisher:
    """
    Publishes one message per classified race to a Cloudflare Queue over its REST API.

    The send runs on its own thread so the UDP loop never waits on the network, and a
    failure is logged and dropped: the listener's job is capturing telemetry, and a missed
    message only means the report has to be started by hand.
    """

    def __init__(
        self,
        account_id: str,
        queue_id: str,
        api_token: str,
        logger: Optional[logging.Logger] = None,
        opener: Callable = urlopen,
        sleep: Callable[[float], None] = time.sleep,
    ):
        self._url = _API_URL.format(account_id=account_id, queue_id=queue_id)
        self._api_token = api_token
        self._logger = logger or logging.getLogger(__name__)
        self._opener = opener
        self._sleep = sleep

    def publish_race_finished(self, session_uid: str) -> threading.Thread:
        message = {
            "session_uid": session_uid,
            "classified_at": datetime.now(timezone.utc).isoformat(),
        }
        thread = threading.Thread(
            target=self._send, args=(message,), name="race-event-publisher", daemon=True
        )
        thread.start()
        return thread

    def _send(self, message: dict) -> bool:
        request = Request(
            self._url,
            data=json.dumps({"body": message}).encode("utf-8"),
            headers={
                "Authorization": f"Bearer {self._api_token}",
                "Content-Type": "application/json",
            },
            method="POST",
        )
        for attempt in range(1, _ATTEMPTS + 1):
            try:
                with self._opener(request, timeout=_TIMEOUT_SECONDS) as response:
                    if 200 <= response.status < 300:
                        self._logger.info(
                            f"Session {message['session_uid']}: race-finished event published"
                        )
                        return True
                    error = f"HTTP {response.status}"
            except Exception as e:
                error = str(e)
            self._logger.warning(
                f"Session {message['session_uid']}: publishing race-finished failed "
                f"(attempt {attempt}/{_ATTEMPTS}): {error}"
            )
            if attempt < _ATTEMPTS:
                self._sleep(_RETRY_DELAY_SECONDS)
        self._logger.error(
            f"Session {message['session_uid']}: giving up on the race-finished event"
        )
        return False
