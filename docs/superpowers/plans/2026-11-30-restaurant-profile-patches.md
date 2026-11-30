# Restaurant Profile Patches Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Implement Tyler's approved evidence-backed restaurant profile and preserve the interactive history chart.
**Architecture:** Pure backend derivation produces serializable patch occurrences from the existing profile, with no database writes. A client patch gallery owns the native accessible dialog. Server profile retains the chart and full evidence in progressively disclosed records.
**Tech Stack:** Next.js 16, React 19, TypeScript, Node test, CSS, existing PostgreSQL read contract.
**Spec:** ../specs/2026-11-30-restaurant-profile-patches-design.md

## Global Constraints
- Preserve source records, native scores, identities, historical context, chart, account paths and links.
- No production database writes or invented historical award timestamps; counts cover saved inspections only.
- Monthly placements and closure grace-policy awards stay unavailable until their evidence/rules exist.
- Unsupported jurisdictions receive no inferred King County badges.
- Verify at 1440,1200,768,390,360px; evidence dialog must support keyboard, Escape, focus restoration and overflow.

## Review Focus
- Duplicate inspections/dates must not inflate counts or establish longitudinal improvement.
- Missing scores, absent/incomplete findings and non-routine visits must not imply a perfect inspection.
- Continuing recurrence extends one episode; missing comparison data must not end an episode.
- Missing/unsupported award data must not display zero or fabricate rank/closure history.
- Very long records and large counts must not overflow mobile or trap the close control.

## Task 1: source-backed patch evidence
Files: backend/profile-patches.mjs, backend/profile-patches.test.mjs.
Interface: buildProfilePatches(profile,{today}) returns {supported,patches}, patches contain id,name,occurrences with inspectionIds/date and optional code. No award dates.
- [x] Write and run failing tests for strict clean, red deduplication, recurrence continuation/reset, adjacent score improvement, same-day ambiguity, missing data, unsupported jurisdictions and future/invalid dates.
- [x] Implement pure derivation for validated King County events; retain exact IDs for evidence lookup.
- [x] Run full backend suite and frontend suite.

## Task 2: profile and patch dialog
Files: src/components/ProfilePatches.tsx, src/components/RestaurantProfile.tsx, src/app/restaurants/[state]/[slug]/page.tsx, src/app/globals.css, public/images/patches/.
Interfaces: RestaurantProfile consumes existing profile type and related establishments; ProfilePatches consumes serialized evidence and inspection records. Native dialog provides focus handling; full record URLs reuse inspectionPath.
- [x] Save approved-style transparent atlas with blank counter areas and provenance.
- [x] Build profile hero/latest strip, gallery/dialog, retained chart and expandable inspection timeline. Move city discovery into desktop sidebar, flowing below history on mobile. Preserve source notices and guest module.
- [x] Improve listing result preview using existing latestResult only, without extra database reads or invented badge counts.
- [x] Run lint, TypeScript/build, full frontend tests and five-width browser journeys with isolated fixture data; test dialog open/close/Escape, exact evidence links, chart and disclosure interactions.

## Task 3: review and publish
- [x] Review branch against approved design and constraints, fix material findings, rerun affected complete checks.
- [x] Commit only task files with configured Gaia identity, inspect outgoing attribution, push feature branch and create PR linked to current Buzz channel.
- [x] Report verified SHA, evidence paths, limitations and release state. Deployment must not run schema migration or alter source records.

## Execution ledger

Ruling: user approved implementation via "yes 100% go"; proceed inline without another plan approval cycle. Existing isolated linked worktree reused on gaia/restaurant-history-patches.
Ruling: November launch and December checks supersede retrospective derivation; implement additive persisted ledger and authenticated cron route, monthly report snapshots and audit. No source migrations or record rewrites.
- Backend baseline: 174/174 pass at base026b0b9.
- Added strict eligibility, launch date, idempotence, SQL schema, corrections, monthly catchup and immutable report coverage. Full suite187/187 pass before latest refresh hook, to be rerun before commit.
- Frontend12/12, lint, TypeScript and production build pass.
- Isolated browser fixture passes1440,1200,768,390,360: no horizontal overflow, chart retained, dialog has both Clean Plate records, Escape closes, trigger focus restores, timeline expands; no page errors. Fixture route must be removed before commit.
- Independent review found missing SQL column, correlated scan, deferred-month loss and stale correction dates; all corrected and database-tested.

Final local checks: backend187/187, frontend12/12, lint, production build, independent review and five-width fixture QA passed. Deployment and live issuance remain to verify.


## November launch report and closure grace correction

Tyler event0d75dad7e36aec3b0ea2e9d14d4c6ad868bd961d172b658944c561a95bb78dbd sets closure grace to two weeks and requests badges for businesses on the existing ranking. His screenshot explicitly coversOctober1-31, currently published inNovember. Seed that completed October report as the November launch edition, retain reportMonth2026-10, issueTimestampactual. November inspection awards still beginNovember1; November report finalizes afterDecember1. Monthly tie ordering follows published business name then canonical ID, with latest date for equal representative scores.

Closure rule: dated explicit official closure action; first action anchors a14-calendar-day no-stacking window. Supporting closure records inside that window extend evidence only. Next distinct closure action on/after day14 may start the next occurrence; no current closure/reopening claim. Counts do not increase with daily checks. This anchor/application is Gaia's stated implementation choice in reply c29c193a5761c249df5e48f6c863dfb438a89e3ddef9022822da3d00dac5e9d6, not an unstated owner instruction.

Latest verification:190/190 backend tests,12/12 frontend tests, lint and production build pass; focused16/16 independently reviewed. Tablet chart now uses full content width. November launch seeds the currently published completed October report. Closure grace resolved to14days. Award initialization remains blocked by automatic approval review; no production award/source writes.

