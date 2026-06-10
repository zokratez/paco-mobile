# Goals 2.0 Data Model (SAM-83)

Status: design proposal for a file-only migration. Do not apply until Sam and
Claude verify the schema against the production database.

## Intent

Goals 2.0 turns the current nutrition-target columns into an extensible goal
system. A goal is a typed target, owned by one user, whose progress is derived
from existing log tables whenever possible. The first version should not store
daily progress snapshots; it should compute progress on demand from logs.

## Core Shape

Each row in `public.user_goals` represents one active, paused, completed, or
archived goal.

- `goal_type`: extensible text identifier such as `protein_daily`,
  `water_daily`, `weight_target`, `food_logging_streak`, `dose_adherence`,
  `steps_daily`, or `active_energy_daily`.
- `target_value`: numeric goal target.
- `target_unit`: display and calculation unit, for example `g`, `ml`, `kg`,
  `days`, `percent`, `steps`, or `kcal`.
- `source`: `user` or `paco_recommended`.
- `status`: `active`, `paused`, `completed`, or `archived`.
- `starts_at` / `ends_at`: optional date boundaries for streaks and campaigns.
- `metadata`: optional JSON for goal-specific calculation details.

## Progress Derivation

Progress should be computed from existing user-owned tables and HealthKit
signals, never from untrusted client totals.

| goal_type | target unit | progress source | derivation |
| --- | --- | --- | --- |
| `protein_daily` | `g` | `food_photos.protein_g` | Sum today's protein. |
| `water_daily` | `ml` | `water_entries.amount_ml` | Sum today's water. |
| `weight_target` | `kg` | `weight_entries.weight_kg` | Compare latest weight to target; direction inferred from start vs target. |
| `food_logging_streak` | `days` | `food_photos.eaten_at` | Count unique days with food logs inside the active window. |
| `dose_adherence` | `percent` | `doses.taken_at`, `doses.frequency` | Logged doses divided by expected doses in the active window. |
| `steps_daily` | `steps` | HealthKit step count | Native-only, same-day HealthKit value. |
| `active_energy_daily` | `kcal` | HealthKit active energy | Native-only, same-day HealthKit value. |

## Compatibility With Existing Profile Targets

The existing `profiles.daily_calorie_target`, `protein_target_g`,
`carbs_target_g`, and `fat_target_g` columns remain the fast path for current
nutrition UI. Goals 2.0 can mirror those values into `user_goals` later, but
the migration should not remove or reinterpret them.

## Safety

- No goal writes happen without explicit user confirmation.
- PACO may recommend target ranges as `paco_recommended`, but copy must frame
  them as literature/common guidance to verify with the user's clinician.
- Sensor-derived goals are native-only.
