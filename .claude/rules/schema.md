---
paths:
  - "schema/**"
---

No database is deployed yet, so there are no migrations: each `.sql` file is its
table's whole definition. Edit the `CREATE TABLE` in place, never append
`ALTER TABLE`; the database is recreated (`docker compose down -v`).

A table with a new FK dependency goes into `SCHEMA_EXECUTION_ORDER` in
`run_schema.py`; files are not applied in name order.

Durations are INTEGER, not BIGINT: the Workers read BIGINT as strings.
