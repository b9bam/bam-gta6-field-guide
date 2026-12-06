# Schema folder

- gta6-data.schema.json: JSON Schema 2020-12 for schema_version 2. Validation roots: ItemsFile, CheatsFile, TipsFile, LeadsFile, ChaptersFile, Progress.
- validate_data.py: reference validator with the cross field rules (verification status versus sources, redirect URLs, id removal with --previous). Needs `pip install jsonschema`.
- migrate_preview.py: read only dry run of the move from the current site data to version 2. Writes to ../migration_preview/ only.
- progress-store.js: the backend neutral ProgressStore contract (in comments) and the shared pure functions normalize, setDone, setChapter and mergeProgress.
- examples/: tips.sample.json, progress.v1.sample.json, progress.v2.sample.json.

Run: python3 validate_data.py ../migration_preview
