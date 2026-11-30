ÃƒÂ¯Ã‚Â»Ã‚Â¿# Normalized inspection storage implementation plan

Goal: normalize authoritative source payloads and preserve every existing site connection and history record.

Architecture: schema5 narrow heads plus canonical revision payloads and old-shape source_rows view. Schema4/5-compatible importer first; explicit migration afterward. Existing Postgres connection pool/namespace mapping retained.

Spec: ../specs/2026-11-29-normalized-inspection-storage-design.md

- [x] Implement tested populated migration, exact current/revision parity rejection, FK protection, idempotence, canonical restoration including newly ingested records and safe lock failure.
- [x] Adapt migrate/import writes and rollback probe for schema4/5 while preserving all reader/export/backup contracts. Run full regression tests.
- [x] Independently benchmark equivalent outputs and derived projection benefit against canonical raw aggregation; report >18% gate, actual sample distributions and evidence limitations.
- [x] Review auth/guest links, publication checks, query response parity and migration recovery from fresh frame; lint/build and five-width journeys.
- [x] Publish compatible app PR/deployment, verify live identity/flows, then apply explicit locked production migration with pre/post manifest and readback; abort safely on drift or timeout. Publish final measured result and recovery instructions.
