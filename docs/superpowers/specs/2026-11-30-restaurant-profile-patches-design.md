# Restaurant profile patch design

Approved by Tyler in Buzz eaa5db8e4bc08ee0038c4df2f62c1231ee41c6ba2d1e890af947c78035e98301 against OUTBOX/NAUSEATED_FACE_BADGES/DESKTOP_PROFILE_AND_BADGE_POPUP_V1.png. Follow-up ae51813768e31c06c34cdff237a350614c44d95b56b41e92bd9fd2e52cf7334f explicitly retains inspection performance over time.

Implement the approved dark editorial business profile: large identity/address, latest dated saved inspection, stitched earned patches with real text counts, interactive evidence dialog, prominent existing history chart, compact expandable full inspection records, and city discovery. Reflow at 1440,1200,768,390,360px. Keep real source/native results and complete official wording; no synthetic production metrics/photos or current-safety claims. Existing chart links and selection remain intact. Modal contains occurrence inspection dates, records, official findings, scores, source links; no criteria explanation or invented award dates.

Use pure read-time evidence derivation from existing complete saved inspections for validated King County inspection-based badges (clean, red, recurrence episodes, numeric improvement transitions). Label retrospective counts as saved history, not a lifetime award ledger. Re-evaluate on each profile load. Unsupported sources do not inherit King County semantics. Pass/fail count-based comeback strategy remains approved in principle, but requires a source contract establishing comparable routine visits and complete counts; current Montgomery normalized strings cannot honestly supply this contract.

Monthly rank badges require immutable finalized jurisdiction reports and completeness evidence unavailable in current store; never infer historical placements from current ranks. Closure badge counting remains pending Tyler's grace policy; do not publish a guessed count. These are explicit release limitations, not silent zeroes. Keep data available in full history.

Alternatives: generic dashboard loses approved editorial identity; current expanded record wall obscures scanning; chosen hierarchy preserves chart/evidence and uses source-backed patches. No schema/import/auth changes or production data writes. Save source art and assets with provenance.

## Live award launch - Tyler, November 30

Events 1f227274ace4986b4b02c485a7dbebfd168b65cbf88e6ec26029de5179798244 and fbd45904e21ced1d0b3e34fa088cbbd76845db23803466d22a660e0ce46b58e7 authorize supported November badge issuance and scheduled checks beginning December 1. This supersedes the read-time retrospective model above.

Use additive badge_awards, badge_reports and badge_award_changes tables in the existing namespace. Preserve source records exactly. Inspection evidence may predate November for comparisons, but occurrences first earned before November do not count. Store actual issue timestamps, separate from inspection dates. Bootstrap November through the existing production bearer authorization on POST /api/badges/check?bootstrap=november. Public page reads never initialize schema or issue awards.

Daily checks are scheduled 14:10 UTC, gated until December 1 Pacific, and also follow successful King County refreshes beginning December 1. Gate issuance on today's latest successful complete full-source King County import, rejected_count zero and no active quarantined records. Use the same advisory lock as ingestion. Source failure or lock contention retains all issued records.

Finalize every unfinalized completed month from November, preserving immutable period reports. Counters count distinct months for monthly badges. Corrections may withdraw awards with audit history, without rewriting the original report or filling its vacated positions. Inspection-based evidence updates in-place under stable occurrence keys; continuing repeat episodes do not increment. Closure awards remain disabled until grace rules are specified. Non-King-County source strategies remain unavailable until semantically validated.

## November launch report and closure grace correction

Tyler event0d75dad7e36aec3b0ea2e9d14d4c6ad868bd961d172b658944c561a95bb78dbd sets closure grace to two weeks and requests badges for businesses on the existing ranking. His screenshot explicitly coversOctober1-31, currently published inNovember. Seed that completed October report as the November launch edition, retain reportMonth2026-10, issueTimestampactual. November inspection awards still beginNovember1; November report finalizes afterDecember1. Monthly tie ordering follows published business name then canonical ID, with latest date for equal representative scores.

Closure rule: dated explicit official closure action; first action anchors a14-calendar-day no-stacking window. Supporting closure records inside that window extend evidence only. Next distinct closure action on/after day14 may start the next occurrence; no current closure/reopening claim. Counts do not increase with daily checks. This anchor/application is Gaia's stated implementation choice in reply c29c193a5761c249df5e48f6c863dfb438a89e3ddef9022822da3d00dac5e9d6, not an unstated owner instruction.
