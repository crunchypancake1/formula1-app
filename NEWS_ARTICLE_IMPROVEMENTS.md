# Race article improvements (future work, not started)

The article pipeline is `code/news/src/generate/` (see "News" in `CLAUDE.md` and the race reports section of
`DEPLOYMENT.md`). These are ideas for improving it; none are implemented.

## Driver profiles

Add a profile step to `generate`: one profile per driver, built in code from the stored data, before
anything is written. Each profile holds:

- the race's key events for that driver: collisions (with whom, which lap, severity), overtakes made and
  suffered, penalties and their cause, retirement;
- grid and finishing position, positions after lap 1 and the lowest and highest held;
- pit stops, stint lengths and tyre sets used;
- history from earlier races (results, wins, podiums, streaks) and the championship standings, once the
  app tracks standings.

The profiles are the writer's input. Whether they go to a refiner first (which picks the angle and the
facts worth using per driver) and then a writer, or straight to a writer, is to be settled by research:
what has worked for others generating sports match reports from structured data. The existing steps
stay after the writer: number and citation checks, sentence verification, one revision.

`dossier.ts` already builds a per-driver `d.<name>` roll-up of contact, penalties, overtakes and
positions; profiles would extend that into a full, separate step.
