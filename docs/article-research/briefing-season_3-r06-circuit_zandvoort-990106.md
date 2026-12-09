# Briefing: Dutch Grand Prix (Season 3, round 6)

Circuit Zandvoort, 2026-11-29. 16 drivers. Sprint weekend: no. Weekend id `990106`.

Cite facts as [[fact-id]] after the sentence that uses them. Only what is here, in an investigator dossier, or in a tool result you can name may be stated as fact.

## Roster

| key | name | team | # |
|---|---|---|---|
| freja_flat_out | Freja_Flat_Out | Alpine '26 | 10 |
| mikkel_m | Mikkel_M | Alpine '26 | 31 |
| emil_on_ice | Emil_on_Ice | Aston Martin '26 | 14 |
| pitwallpeter | PitWallPeter | Aston Martin '26 | 18 |
| nanna_n | Nanna_N | Audi '26 | 27 |
| tobias_turbo | Tobias_Turbo | Audi '26 | 5 |
| oliver_apex | Oliver_Apex | Ferrari '26 | 16 |
| rasmus_r | Rasmus_R | Ferrari '26 | 55 |
| latebrakelasse | LateBrakeLasse | McLaren '26 | 4 |
| jonas_slipstream | Jonas_Slipstream | McLaren '26 | 81 |
| kasper_racing | Kasper_Racing | Mercedes '26 | 7 |
| nobrakesniels | NoBrakesNiels | Mercedes '26 | 66 |
| mads_gt | Mads_GT | Red Bull Racing '26 | 3 |
| speedysofie | SpeedySofie | Red Bull Racing '26 | 21 |
| sune_sends_it | Sune_Sends_It | Williams '26 | 23 |
| bigboxbjorn | BigBoxBjorn | Williams '26 | 2 |

## Storyline candidates (ranked)

| id | score | kind | title | evidence |
|---|---|---|---|---|
| S1 | 106 | comeback | Oliver_Apex climbs from P16 to P2 | race.result.oliver_apex, race.start.oliver_apex |
| S2 | 100 | winner | Mads_GT wins | race.result.mads_gt, race.summary, record.mads_gt |
| S3 | 97 | title_fight | Mads_GT and Kasper_Racing level on points; Mads_GT ahead on countback | champ.summary, champ.driver.mads_gt |
| S4 | 90 | hotspot | 3 incidents at Turn 1 (Tarzan) this weekend, 5 across league visits | hotspot.1, incident.race.1, incident.race.2, incident.race.3 |
| S5 | 85 | teammate_clash | Team-mates BigBoxBjorn and Sune_Sends_It collide | incident.race.2, h2h.bigboxbjorn.sune_sends_it |
| S6 | 74 | comeback | Emil_on_Ice climbs from P14 to P8 | race.result.emil_on_ice, race.start.emil_on_ice |
| S7 | 70 | repeat_contact | NoBrakesNiels in a collision for the 3rd round running | record.nobrakesniels |
| S8 | 70 | repeat_penalty | LateBrakeLasse penalised for the 4th round running | record.latebrakelasse |
| S9 | 65 | teammate_clash | Team-mates Tobias_Turbo and Nanna_N collide | incident.race.3, h2h.tobias_turbo.nanna_n |
| S10 | 65 | win_streak | Mads_GT makes it 2 wins in a row | record.mads_gt |
| S11 | 50 | battle | LateBrakeLasse vs Jonas_Slipstream for 10 laps | race.battle.1 |
| S12 | 50 | battle | SpeedySofie vs Rasmus_R for 10 laps | race.battle.2 |
| S13 | 48 | battle | BigBoxBjorn vs PitWallPeter for 9 laps | race.battle.3 |
| S14 | 45 | slow_stop | Slow stop for Kasper_Racing on lap 16 | race.result.kasper_racing, race.pit.kasper_racing.16 |
| S15 | 40 | podium_streak | Kasper_Racing: 7 podiums in a row | record.kasper_racing |
| S16 | 40 | podium_streak | Mads_GT: 4 podiums in a row | record.mads_gt |
| S17 | 35 | dominant_pole | Kasper_Racing on pole by 0.401s | quali.pole |
| S18 | 35 | safety_car | Full safety car laps 1-3 | race.safety_car.1 |

## race.result

| fact id | driver | position | position_text | grid | positions_gained | status | reason | laps | race_time | gap_to_winner | laps_down | best_lap | pit_stops | tyres | time_penalty_s | penalties | laps_led | overtakes_made | points |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| race.result.mads_gt | Mads_GT | 1 | 1st | 3 | 2 | FINISHED |  | 36 | 45:01.740 |  |  | 1:11.415 | 1 | Medium (laps 1-18) > Hard (laps 19-36) |  |  | 32 | 2 | 40 |
| race.result.oliver_apex | Oliver_Apex | 2 | 2nd | 16 | 14 | FINISHED |  | 36 |  | +5.700s |  | 1:10.895 | 1 | Hard (laps 1-19) > Medium (laps 20-36) |  |  | 1 | 6 | 33 |
| race.result.kasper_racing | Kasper_Racing | 3 | 3rd | 1 | -2 | FINISHED |  | 36 |  | +15.639s |  | 1:11.540 | 1 | Medium (laps 1-16) > Hard (laps 17-36) |  |  | 2 | 1 | 28 |
| race.result.jonas_slipstream | Jonas_Slipstream | 4 | 4th | 4 | 0 | FINISHED |  | 36 |  | +32.105s |  | 1:11.872 | 1 | Medium (laps 1-20) > Hard (laps 21-36) |  |  | 1 | 1 | 24 |
| race.result.latebrakelasse | LateBrakeLasse | 5 | 5th | 2 | -3 | FINISHED |  | 36 |  | +34.291s |  | 1:11.939 | 1 | Medium (laps 1-19) > Hard (laps 20-36) | 5 | [{"lap": 30, "type": "TIME_PENALTY", "infringement": "CORNER_CUTTING_GAINED_TIME", "seconds": 5}] |  | 0 | 22 |
| race.result.rasmus_r | Rasmus_R | 6 | 6th | 9 | 3 | FINISHED |  | 36 |  | +35.364s |  | 1:12.200 | 1 | Medium (laps 1-20) > Hard (laps 21-36) |  |  |  | 6 | 20 |
| race.result.speedysofie | SpeedySofie | 7 | 7th | 5 | -2 | FINISHED |  | 36 |  | +36.517s |  | 1:12.214 | 1 | Medium (laps 1-16) > Hard (laps 17-36) |  |  |  | 3 | 18 |
| race.result.emil_on_ice | Emil_on_Ice | 8 | 8th | 14 | 6 | FINISHED |  | 36 |  | +40.342s |  | 1:12.520 | 1 | Medium (laps 1-19) > Hard (laps 20-36) |  |  |  | 3 | 16 |
| race.result.nobrakesniels | NoBrakesNiels | 9 | 9th | 7 | -2 | FINISHED |  | 36 |  | +40.506s |  | 1:12.036 | 1 | Medium (laps 1-18) > Hard (laps 19-36) | 5 | [{"lap": 1, "type": "TIME_PENALTY", "infringement": "BIG_COLLISION", "seconds": 5}] |  | 7 | 14 |
| race.result.sune_sends_it | Sune_Sends_It | 10 | 10th | 8 | -2 | FINISHED |  | 36 |  | +57.812s |  | 1:12.365 | 1 | Medium (laps 1-19) > Hard (laps 20-36) |  |  |  | 5 | 12 |
| race.result.mikkel_m | Mikkel_M | 11 | 11th | 15 | 4 | FINISHED |  | 36 |  | +58.977s |  | 1:12.236 | 1 | Medium (laps 1-19) > Hard (laps 20-36) |  |  |  | 5 | 8 |
| race.result.pitwallpeter | PitWallPeter | 12 | 12th | 12 | 0 | FINISHED |  | 36 |  | +59.849s |  | 1:12.517 | 1 | Medium (laps 1-19) > Hard (laps 20-36) |  |  |  | 4 | 7 |
| race.result.bigboxbjorn | BigBoxBjorn | 13 | 13th | 10 | -3 | FINISHED |  | 36 |  | +60.648s |  | 1:12.350 | 1 | Medium (laps 1-19) > Hard (laps 20-36) |  |  |  | 4 | 6 |
| race.result.nanna_n | Nanna_N | 14 | 14th | 11 | -3 | FINISHED |  | 35 |  |  | 1 | 1:12.330 | 1 | Medium (laps 1-17) > Hard (laps 18-35) |  |  |  | 1 | 5 |
| race.result.tobias_turbo | Tobias_Turbo | 15 | 15th | 13 | -2 | FINISHED |  | 35 |  |  | 1 | 1:12.940 | 1 | Medium (laps 1-17) > Hard (laps 18-35) |  |  |  | 1 | 4 |
| race.result.freja_flat_out | Freja_Flat_Out | 16 | DID_NOT_FINISH | 6 | -10 | DID_NOT_FINISH | TERMINAL_DAMAGE | 0 |  |  |  |  | 0 | Medium (laps 1-0) |  |  |  | 0 | 0 |

## race

| fact id | session | laps | winner | winning_margin | finishers | retirements | lead_changes | leaders | safety_car_periods | overtakes_total | fastest_lap | flashbacks_used | driver | lap | time |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| race.summary | Race | 36 | Mads_GT | +5.700s | 15 | ["Freja_Flat_Out"] | 4 | {"Mads_GT": 32, "Kasper_Racing": 2, "Oliver_Apex": 1, "Jonas_Slipstream": 1} | 1 | 49 | {"driver": "Oliver_Apex", "lap": 20, "time": "1:10.895"} |  |  |  |  |
| race.fastest_lap |  |  |  |  |  |  |  |  |  |  |  |  | Oliver_Apex | 20 | 1:10.895 |

## race.lead_change

| fact id | lap | new_leader | previous_leader |
|---|---|---|---|
| race.lead_change.1 | 3 | Mads_GT | Kasper_Racing |
| race.lead_change.2 | 18 | Oliver_Apex | Mads_GT |
| race.lead_change.3 | 19 | Jonas_Slipstream | Oliver_Apex |
| race.lead_change.4 | 20 | Mads_GT | Jonas_Slipstream |

## race.safety_car

| fact id | type | from_lap | to_lap |
|---|---|---|---|
| race.safety_car.1 | FULL | 1 | 3 |

## race.battle

| fact id | drivers | from_lap | to_lap | laps_within_a_second | closest_gap | ahead_at_end | position_swapped |
|---|---|---|---|---|---|---|---|
| race.battle.1 | ["LateBrakeLasse", "Jonas_Slipstream"] | 4 | 15 | 10 | 0.018s | LateBrakeLasse | False |
| race.battle.2 | ["SpeedySofie", "Rasmus_R"] | 5 | 15 | 10 | 0.204s | Rasmus_R | True |
| race.battle.3 | ["BigBoxBjorn", "PitWallPeter"] | 27 | 36 | 9 | 0.075s | PitWallPeter | True |
| race.battle.4 | ["BigBoxBjorn", "Sune_Sends_It"] | 22 | 31 | 8 | 0.187s | Sune_Sends_It | True |
| race.battle.5 | ["NoBrakesNiels", "Rasmus_R"] | 29 | 36 | 8 | 0.142s | Rasmus_R | True |
| race.battle.6 | ["BigBoxBjorn", "Emil_on_Ice"] | 8 | 13 | 6 | 0.017s | Emil_on_Ice | True |

## race.pit

| fact id | driver | lap | from | to | time_lost | slow_stop | under_safety_car | extra_vs_typical |
|---|---|---|---|---|---|---|---|---|
| race.pit.mads_gt.18 | Mads_GT | 18 | Medium | Hard | 22.2s |  |  |  |
| race.pit.oliver_apex.19 | Oliver_Apex | 19 | Hard | Medium | 19.2s |  |  |  |
| race.pit.kasper_racing.16 | Kasper_Racing | 16 | Medium | Hard | 25.0s | True |  | 3.8s |
| race.pit.jonas_slipstream.20 | Jonas_Slipstream | 20 | Medium | Hard | 20.5s |  |  |  |
| race.pit.latebrakelasse.19 | LateBrakeLasse | 19 | Medium | Hard | 21.3s |  |  |  |
| race.pit.rasmus_r.20 | Rasmus_R | 20 | Medium | Hard | 18.1s |  |  |  |
| race.pit.speedysofie.16 | SpeedySofie | 16 | Medium | Hard | 17.6s |  |  |  |
| race.pit.emil_on_ice.19 | Emil_on_Ice | 19 | Medium | Hard | 10.9s |  |  |  |
| race.pit.nobrakesniels.18 | NoBrakesNiels | 18 | Medium | Hard | 10.0s |  |  |  |
| race.pit.sune_sends_it.19 | Sune_Sends_It | 19 | Medium | Hard | 20.5s |  |  |  |
| race.pit.mikkel_m.19 | Mikkel_M | 19 | Medium | Hard | 21.2s |  |  |  |
| race.pit.pitwallpeter.19 | PitWallPeter | 19 | Medium | Hard | 22.1s |  |  |  |
| race.pit.bigboxbjorn.19 | BigBoxBjorn | 19 | Medium | Hard | 21.9s |  |  |  |
| race.pit.nanna_n.17 | Nanna_N | 17 | Medium | Hard | 22.2s |  |  |  |
| race.pit.tobias_turbo.17 | Tobias_Turbo | 17 | Medium | Hard | 23.3s |  |  |  |

## race.pace

| fact id | driver | median_racing_lap | pace_rank | slower_than_best_pace_by | clean_laps |
|---|---|---|---|---|---|
| race.pace.mads_gt | Mads_GT | 1:11.840 | 1 |  | 31 |
| race.pace.oliver_apex | Oliver_Apex | 1:11.969 | 2 | 0.129s | 31 |
| race.pace.kasper_racing | Kasper_Racing | 1:12.242 | 3 | 0.402s | 31 |
| race.pace.latebrakelasse | LateBrakeLasse | 1:12.790 | 4 | 0.950s | 31 |
| race.pace.jonas_slipstream | Jonas_Slipstream | 1:12.811 | 5 | 0.971s | 31 |
| race.pace.rasmus_r | Rasmus_R | 1:12.972 | 6 | 1.132s | 31 |
| race.pace.speedysofie | SpeedySofie | 1:12.997 | 7 | 1.157s | 31 |
| race.pace.nobrakesniels | NoBrakesNiels | 1:13.037 | 8 | 1.197s | 31 |
| race.pace.sune_sends_it | Sune_Sends_It | 1:13.069 | 9 | 1.229s | 30 |
| race.pace.emil_on_ice | Emil_on_Ice | 1:13.210 | 10 | 1.370s | 31 |
| race.pace.mikkel_m | Mikkel_M | 1:13.385 | 11 | 1.545s | 31 |
| race.pace.pitwallpeter | PitWallPeter | 1:13.425 | 12 | 1.585s | 31 |
| race.pace.bigboxbjorn | BigBoxBjorn | 1:13.439 | 13 | 1.599s | 31 |
| race.pace.tobias_turbo | Tobias_Turbo | 1:13.710 | 14 | 1.870s | 29 |
| race.pace.nanna_n | Nanna_N | 1:13.942 | 15 | 2.102s | 29 |

## race.start

| fact id | driver | grid | position_after_lap_1 | change_on_lap_1 |
|---|---|---|---|---|
| race.start.mads_gt | Mads_GT | 3 | 2 | 1 |
| race.start.oliver_apex | Oliver_Apex | 16 | 9 | 7 |
| race.start.kasper_racing | Kasper_Racing | 1 | 1 | 0 |
| race.start.jonas_slipstream | Jonas_Slipstream | 4 | 4 | 0 |
| race.start.latebrakelasse | LateBrakeLasse | 2 | 3 | -1 |
| race.start.rasmus_r | Rasmus_R | 9 | 5 | 4 |
| race.start.speedysofie | SpeedySofie | 5 | 6 | -1 |
| race.start.emil_on_ice | Emil_on_Ice | 14 | 11 | 3 |
| race.start.nobrakesniels | NoBrakesNiels | 7 | 15 | -8 |
| race.start.sune_sends_it | Sune_Sends_It | 8 | 7 | 1 |
| race.start.mikkel_m | Mikkel_M | 15 | 14 | 1 |
| race.start.pitwallpeter | PitWallPeter | 12 | 12 | 0 |
| race.start.bigboxbjorn | BigBoxBjorn | 10 | 8 | 2 |
| race.start.nanna_n | Nanna_N | 11 | 10 | 1 |
| race.start.tobias_turbo | Tobias_Turbo | 13 | 13 | 0 |

## quali.result

| fact id | driver | position | best_lap | gap_to_pole | eliminated_in | laps | laps_invalidated | no_time_set |
|---|---|---|---|---|---|---|---|---|
| quali.result.kasper_racing | Kasper_Racing | 1 | 1:10.233 |  |  | 4 |  |  |
| quali.result.latebrakelasse | LateBrakeLasse | 2 | 1:10.634 | +0.401s |  | 5 | 1 |  |
| quali.result.mads_gt | Mads_GT | 3 | 1:10.675 | +0.442s |  | 4 |  |  |
| quali.result.jonas_slipstream | Jonas_Slipstream | 4 | 1:10.985 | +0.752s |  | 6 |  |  |
| quali.result.speedysofie | SpeedySofie | 5 | 1:11.058 | +0.825s |  | 5 | 1 |  |
| quali.result.freja_flat_out | Freja_Flat_Out | 6 | 1:11.058 | +0.825s |  | 5 |  |  |
| quali.result.nobrakesniels | NoBrakesNiels | 7 | 1:11.081 | +0.848s |  | 5 | 1 |  |
| quali.result.sune_sends_it | Sune_Sends_It | 8 | 1:11.125 | +0.892s |  | 4 |  |  |
| quali.result.rasmus_r | Rasmus_R | 9 | 1:11.272 | +1.039s |  | 5 | 1 |  |
| quali.result.bigboxbjorn | BigBoxBjorn | 10 | 1:11.368 | +1.135s |  | 5 |  |  |
| quali.result.nanna_n | Nanna_N | 11 | 1:11.402 | +1.169s |  | 4 |  |  |
| quali.result.pitwallpeter | PitWallPeter | 12 | 1:11.421 | +1.188s |  | 5 | 1 |  |
| quali.result.tobias_turbo | Tobias_Turbo | 13 | 1:11.496 | +1.263s |  | 6 |  |  |
| quali.result.emil_on_ice | Emil_on_Ice | 14 | 1:11.534 | +1.301s |  | 4 |  |  |
| quali.result.mikkel_m | Mikkel_M | 15 | 1:11.649 | +1.416s |  | 4 | 1 |  |
| quali.result.oliver_apex | Oliver_Apex | 16 | 1:12.729 | +2.496s |  | 6 | 1 |  |

## quali

| fact id | driver | lap | margin | second | format |
|---|---|---|---|---|---|
| quali.pole | Kasper_Racing | 1:10.233 | 0.401s | LateBrakeLasse | short |

## quali.teammates

| fact id | team | ahead | behind | gap |
|---|---|---|---|---|
| quali.teammates.alpine_26 | Alpine '26 | Freja_Flat_Out | Mikkel_M | 0.591s |
| quali.teammates.aston_martin_26 | Aston Martin '26 | PitWallPeter | Emil_on_Ice | 0.113s |
| quali.teammates.audi_26 | Audi '26 | Nanna_N | Tobias_Turbo | 0.094s |
| quali.teammates.ferrari_26 | Ferrari '26 | Rasmus_R | Oliver_Apex | 1.457s |
| quali.teammates.mclaren_26 | McLaren '26 | LateBrakeLasse | Jonas_Slipstream | 0.351s |
| quali.teammates.mercedes_26 | Mercedes '26 | Kasper_Racing | NoBrakesNiels | 0.848s |
| quali.teammates.red_bull_racing_26 | Red Bull Racing '26 | Mads_GT | SpeedySofie | 0.383s |
| quali.teammates.williams_26 | Williams '26 | Sune_Sends_It | BigBoxBjorn | 0.243s |

## incident.race

| fact id | type | session | drivers | severity | session_time_s | location | corner | corner_label | lap_distance_m | sector | lap | speed_kph | outcome | penalty | damage | id |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| incident.race.1 | collision | race | ["NoBrakesNiels", "Freja_Flat_Out"] | heavy | 6.6 | at Turn 1 (Tarzan) | 1 | Turn 1 (Tarzan) | 332 | 1 | 1 | 159 | ["Freja_Flat_Out retired (TERMINAL_DAMAGE)"] | {"driver": "NoBrakesNiels", "type": "TIME_PENALTY", "seconds": 5, "infringement": "BIG_COLLISION"} | {"NoBrakesNiels": "withheld (telemetry restricted)", "Freja_Flat_Out": {"front_wing_after_pct": 0, "rear_wing_after_pct": 0}} | race.1 |
| incident.race.2 | collision | race | ["BigBoxBjorn", "Sune_Sends_It"] | medium | 1054.7 | at Turn 1 (Tarzan) | 1 | Turn 1 (Tarzan) | 322 | 1 | 14 | 203 | [] |  | {"BigBoxBjorn": {"front_wing_after_pct": 0, "rear_wing_after_pct": 0}, "Sune_Sends_It": {"front_wing_after_pct": 0, "rear_wing_after_pct": 0}} | race.2 |
| incident.race.3 | collision | race | ["Tobias_Turbo", "Nanna_N"] | medium | 2047.3 | at Turn 1 (Tarzan) | 1 | Turn 1 (Tarzan) | 328 | 1 | 27 | 174 | [] |  | {"Tobias_Turbo": "withheld (telemetry restricted)", "Nanna_N": {"front_wing_after_pct": 0, "rear_wing_after_pct": 0}} | race.3 |

## hotspot

| fact id | corner | incidents_this_weekend | incident_ids | incidents_on_earlier_league_visits | earlier | drivers_involved | on_lap_one |
|---|---|---|---|---|---|---|---|
| hotspot.1 | Turn 1 (Tarzan) | 3 | ["incident.race.1", "incident.race.2", "incident.race.3"] | 2 | [{"season": "Season 2", "round": 1, "lap": 1, "drivers": ["NoBrakesNiels", "Mikkel_M"], "type": "collision"}, {"season": "Season 2", "round": 1, "lap": 19, "drivers": ["Sune_Sends_It", "Emil_on_Ice"], "type": "collision"}] | ["BigBoxBjorn", "Emil_on_Ice", "Freja_Flat_Out", "Mikkel_M", "Nanna_N", "NoBrakesNiels", "Sune_Sends_It", "Tobias_Turbo"] | 2 |

## champ.driver

| fact id | driver | position | points | points_this_weekend | position_before | points_before | gap_to_leader | gap_to_leader_before | wins |
|---|---|---|---|---|---|---|---|---|---|
| champ.driver.mads_gt | Mads_GT | 1 | 222 | 40 | 2 | 182 | 0 | 12 | 3 |
| champ.driver.kasper_racing | Kasper_Racing | 2 | 222 | 28 | 1 | 194 | 0 | 0 | 3 |
| champ.driver.oliver_apex | Oliver_Apex | 3 | 181 | 33 | 3 | 148 | 41 | 46 | 0 |
| champ.driver.jonas_slipstream | Jonas_Slipstream | 4 | 147 | 24 | 4 | 123 | 75 | 71 | 0 |
| champ.driver.latebrakelasse | LateBrakeLasse | 5 | 144 | 22 | 5 | 122 | 78 | 72 | 0 |
| champ.driver.nobrakesniels | NoBrakesNiels | 6 | 122 | 14 | 6 | 108 | 100 | 86 | 0 |
| champ.driver.speedysofie | SpeedySofie | 7 | 106 | 18 | 8 | 88 | 116 | 106 | 0 |
| champ.driver.freja_flat_out | Freja_Flat_Out | 8 | 94 | 0 | 7 | 94 | 128 | 100 | 0 |
| champ.driver.rasmus_r | Rasmus_R | 9 | 89 | 20 | 9 | 69 | 133 | 125 | 0 |
| champ.driver.sune_sends_it | Sune_Sends_It | 10 | 60 | 12 | 10 | 48 | 162 | 146 | 0 |
| champ.driver.emil_on_ice | Emil_on_Ice | 11 | 58 | 16 | 11 | 42 | 164 | 152 | 0 |
| champ.driver.pitwallpeter | PitWallPeter | 12 | 47 | 7 | 12 | 40 | 175 | 154 | 0 |
| champ.driver.bigboxbjorn | BigBoxBjorn | 13 | 42 | 6 | 13 | 36 | 180 | 158 | 0 |
| champ.driver.mikkel_m | Mikkel_M | 14 | 39 | 8 | 14 | 31 | 183 | 163 | 0 |
| champ.driver.nanna_n | Nanna_N | 15 | 27 | 5 | 15 | 22 | 195 | 172 | 0 |
| champ.driver.tobias_turbo | Tobias_Turbo | 16 | 23 | 4 | 16 | 19 | 199 | 175 | 0 |

## champ

| fact id | rounds_counted | leader | leader_before | leader_changed | gap_p1_p2 | second | gap_p1_p2_before | second_before | season | after_round |
|---|---|---|---|---|---|---|---|---|---|---|
| champ.summary | 6 | Mads_GT | Kasper_Racing | True | 0 | Kasper_Racing | 12 | Mads_GT | Season 3 | 6 |

## champ.team

| fact id | position | team | points | gap_to_leader |
|---|---|---|---|---|
| champ.team.mercedes_26 | 1 | Mercedes '26 | 344 | 0 |
| champ.team.red_bull_racing_26 | 2 | Red Bull Racing '26 | 328 | 16 |
| champ.team.mclaren_26 | 3 | McLaren '26 | 291 | 53 |
| champ.team.ferrari_26 | 4 | Ferrari '26 | 270 | 74 |
| champ.team.alpine_26 | 5 | Alpine '26 | 133 | 211 |
| champ.team.aston_martin_26 | 6 | Aston Martin '26 | 105 | 239 |
| champ.team.williams_26 | 7 | Williams '26 | 102 | 242 |
| champ.team.audi_26 | 8 | Audi '26 | 50 | 294 |

## record

| fact id | driver | career | season | streaks | firsts |
|---|---|---|---|---|---|
| record.kasper_racing | Kasper_Racing | {"rounds": 7, "wins": 4, "podiums": 7, "poles": 5, "dnfs": 0, "sprint_wins": 0, "best_finish": 1, "first_round": "Season 2 R1"} | {"rounds": 6, "wins": 3, "podiums": 6, "poles": 4, "collisions": 0, "penalised_rounds": 0, "dnfs": 0} | {"wins": 0, "podiums": 7, "points": 7, "poles": 1, "rounds_with_collision": 0, "rounds_with_penalty": 0, "dnfs": 0, "without_points": 0} | {} |
| record.nobrakesniels | NoBrakesNiels | {"rounds": 7, "wins": 0, "podiums": 0, "poles": 0, "dnfs": 0, "sprint_wins": 0, "best_finish": 4, "first_round": "Season 2 R1"} | {"rounds": 6, "wins": 0, "podiums": 0, "poles": 0, "collisions": 3, "penalised_rounds": 2, "dnfs": 0} | {"wins": 0, "podiums": 0, "points": 7, "poles": 0, "rounds_with_collision": 3, "rounds_with_penalty": 1, "dnfs": 0, "without_points": 0} | {} |
| record.mads_gt | Mads_GT | {"rounds": 7, "wins": 3, "podiums": 6, "poles": 2, "dnfs": 0, "sprint_wins": 1, "best_finish": 1, "first_round": "Season 2 R1"} | {"rounds": 6, "wins": 3, "podiums": 5, "poles": 2, "collisions": 0, "penalised_rounds": 0, "dnfs": 0} | {"wins": 2, "podiums": 4, "points": 7, "poles": 0, "rounds_with_collision": 0, "rounds_with_penalty": 0, "dnfs": 0, "without_points": 0} | {"rounds_since_previous_win": 1} |
| record.speedysofie | SpeedySofie | {"rounds": 7, "wins": 0, "podiums": 0, "poles": 0, "dnfs": 0, "sprint_wins": 0, "best_finish": 6, "first_round": "Season 2 R1"} | {"rounds": 6, "wins": 0, "podiums": 0, "poles": 0, "collisions": 0, "penalised_rounds": 0, "dnfs": 0} | {"wins": 0, "podiums": 0, "points": 7, "poles": 0, "rounds_with_collision": 0, "rounds_with_penalty": 0, "dnfs": 0, "without_points": 0} | {} |
| record.oliver_apex | Oliver_Apex | {"rounds": 7, "wins": 0, "podiums": 6, "poles": 0, "dnfs": 0, "sprint_wins": 1, "best_finish": 2, "first_round": "Season 2 R1"} | {"rounds": 6, "wins": 0, "podiums": 5, "poles": 0, "collisions": 0, "penalised_rounds": 0, "dnfs": 0} | {"wins": 0, "podiums": 1, "points": 7, "poles": 0, "rounds_with_collision": 0, "rounds_with_penalty": 0, "dnfs": 0, "without_points": 0} | {"best_finish_yet": true} |
| record.rasmus_r | Rasmus_R | {"rounds": 7, "wins": 0, "podiums": 0, "poles": 0, "dnfs": 1, "sprint_wins": 0, "best_finish": 6, "first_round": "Season 2 R1"} | {"rounds": 6, "wins": 0, "podiums": 0, "poles": 0, "collisions": 1, "penalised_rounds": 0, "dnfs": 1} | {"wins": 0, "podiums": 0, "points": 2, "poles": 0, "rounds_with_collision": 0, "rounds_with_penalty": 0, "dnfs": 0, "without_points": 0} | {} |
| record.latebrakelasse | LateBrakeLasse | {"rounds": 7, "wins": 0, "podiums": 1, "poles": 0, "dnfs": 0, "sprint_wins": 0, "best_finish": 2, "first_round": "Season 2 R1"} | {"rounds": 6, "wins": 0, "podiums": 1, "poles": 0, "collisions": 0, "penalised_rounds": 4, "dnfs": 0} | {"wins": 0, "podiums": 0, "points": 7, "poles": 0, "rounds_with_collision": 0, "rounds_with_penalty": 4, "dnfs": 0, "without_points": 0} | {} |
| record.jonas_slipstream | Jonas_Slipstream | {"rounds": 7, "wins": 0, "podiums": 1, "poles": 0, "dnfs": 0, "sprint_wins": 0, "best_finish": 2, "first_round": "Season 2 R1"} | {"rounds": 6, "wins": 0, "podiums": 1, "poles": 0, "collisions": 0, "penalised_rounds": 0, "dnfs": 0} | {"wins": 0, "podiums": 0, "points": 7, "poles": 0, "rounds_with_collision": 0, "rounds_with_penalty": 0, "dnfs": 0, "without_points": 0} | {} |
| record.emil_on_ice | Emil_on_Ice | {"rounds": 7, "wins": 0, "podiums": 0, "poles": 0, "dnfs": 1, "sprint_wins": 0, "best_finish": 8, "first_round": "Season 2 R1"} | {"rounds": 6, "wins": 0, "podiums": 0, "poles": 0, "collisions": 1, "penalised_rounds": 0, "dnfs": 1} | {"wins": 0, "podiums": 0, "points": 7, "poles": 0, "rounds_with_collision": 0, "rounds_with_penalty": 0, "dnfs": 0, "without_points": 0} | {} |
| record.pitwallpeter | PitWallPeter | {"rounds": 7, "wins": 0, "podiums": 0, "poles": 0, "dnfs": 0, "sprint_wins": 0, "best_finish": 10, "first_round": "Season 2 R1"} | {"rounds": 6, "wins": 0, "podiums": 0, "poles": 0, "collisions": 0, "penalised_rounds": 0, "dnfs": 0} | {"wins": 0, "podiums": 0, "points": 7, "poles": 0, "rounds_with_collision": 0, "rounds_with_penalty": 0, "dnfs": 0, "without_points": 0} | {} |
| record.freja_flat_out | Freja_Flat_Out | {"rounds": 7, "wins": 0, "podiums": 0, "poles": 0, "dnfs": 1, "sprint_wins": 0, "best_finish": 4, "first_round": "Season 2 R1"} | {"rounds": 6, "wins": 0, "podiums": 0, "poles": 0, "collisions": 1, "penalised_rounds": 0, "dnfs": 1} | {"wins": 0, "podiums": 0, "points": 0, "poles": 0, "rounds_with_collision": 1, "rounds_with_penalty": 0, "dnfs": 1, "without_points": 1} | {} |
| record.mikkel_m | Mikkel_M | {"rounds": 7, "wins": 0, "podiums": 0, "poles": 0, "dnfs": 1, "sprint_wins": 0, "best_finish": 11, "first_round": "Season 2 R1"} | {"rounds": 6, "wins": 0, "podiums": 0, "poles": 0, "collisions": 0, "penalised_rounds": 0, "dnfs": 0} | {"wins": 0, "podiums": 0, "points": 6, "poles": 0, "rounds_with_collision": 0, "rounds_with_penalty": 0, "dnfs": 0, "without_points": 0} | {"best_finish_yet": true} |
| record.sune_sends_it | Sune_Sends_It | {"rounds": 7, "wins": 0, "podiums": 0, "poles": 0, "dnfs": 0, "sprint_wins": 0, "best_finish": 9, "first_round": "Season 2 R1"} | {"rounds": 6, "wins": 0, "podiums": 0, "poles": 0, "collisions": 3, "penalised_rounds": 1, "dnfs": 0} | {"wins": 0, "podiums": 0, "points": 7, "poles": 0, "rounds_with_collision": 1, "rounds_with_penalty": 0, "dnfs": 0, "without_points": 0} | {} |
| record.bigboxbjorn | BigBoxBjorn | {"rounds": 7, "wins": 0, "podiums": 0, "poles": 0, "dnfs": 0, "sprint_wins": 0, "best_finish": 11, "first_round": "Season 2 R1"} | {"rounds": 6, "wins": 0, "podiums": 0, "poles": 0, "collisions": 3, "penalised_rounds": 0, "dnfs": 0} | {"wins": 0, "podiums": 0, "points": 7, "poles": 0, "rounds_with_collision": 1, "rounds_with_penalty": 0, "dnfs": 0, "without_points": 0} | {} |
| record.nanna_n | Nanna_N | {"rounds": 6, "wins": 0, "podiums": 0, "poles": 0, "dnfs": 0, "sprint_wins": 0, "best_finish": 14, "first_round": "Season 3 R1"} | {"rounds": 6, "wins": 0, "podiums": 0, "poles": 0, "collisions": 1, "penalised_rounds": 0, "dnfs": 0} | {"wins": 0, "podiums": 0, "points": 6, "poles": 0, "rounds_with_collision": 1, "rounds_with_penalty": 0, "dnfs": 0, "without_points": 0} | {} |
| record.tobias_turbo | Tobias_Turbo | {"rounds": 7, "wins": 0, "podiums": 0, "poles": 0, "dnfs": 0, "sprint_wins": 0, "best_finish": 14, "first_round": "Season 2 R1"} | {"rounds": 6, "wins": 0, "podiums": 0, "poles": 0, "collisions": 1, "penalised_rounds": 0, "dnfs": 0} | {"wins": 0, "podiums": 0, "points": 7, "poles": 0, "rounds_with_collision": 1, "rounds_with_penalty": 0, "dnfs": 0, "without_points": 0} | {} |

## h2h.nobrakesniels

| fact id | drivers | race_finishes_ahead | qualifying_ahead | earlier_contacts | same_team |
|---|---|---|---|---|---|
| h2h.nobrakesniels.freja_flat_out | ["NoBrakesNiels", "Freja_Flat_Out"] | {"NoBrakesNiels": 3, "Freja_Flat_Out": 3} | {"NoBrakesNiels": 4, "Freja_Flat_Out": 2} | [] | False |

## h2h.bigboxbjorn

| fact id | drivers | race_finishes_ahead | qualifying_ahead | earlier_contacts | same_team |
|---|---|---|---|---|---|
| h2h.bigboxbjorn.sune_sends_it | ["BigBoxBjorn", "Sune_Sends_It"] | {"BigBoxBjorn": 1, "Sune_Sends_It": 5} | {"BigBoxBjorn": 1, "Sune_Sends_It": 5} | [{"season": "Season 3", "round": 1, "track": "Bahrain International Circuit", "session": "race", "lap": null, "location": null}, {"season": "Season 3", "round": 3, "track": "Albert Park", "session": "race", "lap": null, "location": null}] | True |

## h2h.tobias_turbo

| fact id | drivers | race_finishes_ahead | qualifying_ahead | earlier_contacts | same_team |
|---|---|---|---|---|---|
| h2h.tobias_turbo.nanna_n | ["Tobias_Turbo", "Nanna_N"] | {"Tobias_Turbo": 1, "Nanna_N": 4} | {"Tobias_Turbo": 3, "Nanna_N": 2} | [] | True |

## track

| fact id | track | earlier_league_visits |
|---|---|---|
| track.history | Circuit Zandvoort | [{"weekend": "880021", "season": "Season 2", "round": 1, "date": "2026-06-14", "winner": "Kasper_Racing", "pole": "Kasper_Racing", "podium": ["Kasper_Racing", "Mads_GT", "Oliver_Apex"], "incidents": [{"lap": 1, "location": "at Turn 1 (Tarzan)", "drivers": ["NoBrakesNiels", "Mikkel_M"]}, {"lap": 19, "location": "at Turn 1 (Tarzan)", "drivers": ["Sune_Sends_It", "Emil_on_Ice"]}]}] |
