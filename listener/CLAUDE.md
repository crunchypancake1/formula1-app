# Listener

```bash
source .venv/bin/activate
export POSTGRES_PASSWORD=$(grep '^POSTGRES_PASSWORD=' ../.env | cut -d= -f2-)
pytest
pyright
```

Every test needs the compose Postgres on `localhost:7005` (`docker compose up -d`
at the repo root). Without it the autouse cleanup fixture fails and *every* test
skips, which looks like a green run: expect 0 skipped.

`docker compose up -d` runs the last image published to GHCR; use `--build` to
run the working tree.

For drivers with Your Telemetry restricted, the game sends zeros in place of the
withheld fields. Store NULL or skip the row; never persist those zeros.

Build packets in service tests with `tests/factories.py`, not `SimpleNamespace`.
