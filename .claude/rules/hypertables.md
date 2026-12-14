---
paths:
  - "code/listener/database/**"
  - "code/packages/db/src/**"
  - "code/web/worker/queries/**"
  - "code/web/worker/bot/queries/**"
  - "code/news/src/**"
---

`car_frame`, `car_frame_damage`, `car_frame_motion_ex` and `session_timeline` are
hypertables partitioned on `timestamp`. A query on them must bound `timestamp`
(`>= sessions.session_start_utc`), or it scans every chunk in the table's history.
