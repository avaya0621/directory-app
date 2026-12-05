# Administrator dashboard

Planned sections: overview, operator lifecycle management, contacts, district/prakhand/profession master data, staged XLSX/CSV imports, filtered/full exports, operator reports, sync monitor, quota monitor, audit log, backup and restore.

Operations requiring complete contact data are served by the laptop API while it is online. Cloud operator administration and quota monitoring may remain available independently.

Import uses staging: parse rows, validate required values and Indian telephone numbers, detect intra-file duplicates, reserve D1 fingerprints, commit PostgreSQL idempotently, reconcile partial failures, then generate a rejected-row report. Do not mark an import complete before reconciliation.
