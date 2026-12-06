# Schema v2 addenda

v1 files (gta6-data.schema.json, validate_data.py, migrate_preview.py, progress-store.js, examples/, README.md) are unchanged.

- gta6-data.schema_v2.json: same roots as v1, plus optional early_win on Common, and lead fields status (confirmed or unconfirmed), added_date, confirmed_date, and optional promoted_section.
- validate_data_v2.py: validates those rules. Usage: `python3 validate_data_v2.py ../migration_preview_v2`
- progress-store.js is still the seam. LocalStore ships at launch. Remote stores are Phase 2.

Run on the v2 dry run (247 records, 0 errors, 66 warnings):

    python3 validate_data_v2.py ../migration_preview_v2
