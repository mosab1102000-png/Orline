# ORLINE v0.3.0 — automated test report
Executed `npm run prepare:native` then `npm test` using installed Node v24.24.0 on 11 Dec 2026.
**35 tests passed, 0 failed, 0 skipped.**
 
Coverage includes:
- Existing 29 functional tests (API, persisted state, private role isolation, inventory, quotes, fees, physical sale, buyback, purchase, QC, count, refunds, POS, finance, backup, synthetic English OCR, pricing pair, cashflow, delivery and simulated DOM preview).
- QR matrix compared pixel-for-module with 3 independent fixtures generated using Python ReportLab QR encoder under fixed version 2, EC L, byte mode, mask 0. Includes ID 32 bytes max. No physical camera or scanner test.
- Gold cost-per-fine-gram and indicative buyback gap.
- CSV UTF8 + numeric and text cell serialization, formula-prefix protection for common spreadsheet interpretation cases.
- Report and receipt isolation from other account projections; delivered passport omits owner and acquisition cost.
- Migration from v0.2 and no gate activation.
- Readiness training workflow, permissions, independent review, gate invariants.
- Updated HTTP end-to-end test includes passport, manager -> finance readiness, visible evidence isolation and serving new modules.
- Simulated DOM generates all 22 screens and 14 business panels, renders purchase, supplier, receipt, QR, compare, analyses, reports and readiness.
 
Limitations: No visual browser rendering or device test, no performance load test, no production security certification. Native asset bundling succeeded; actual Android/iOS compilation and signing could not be performed in this environment (SDKs/toolchains absent). No connected production providers, no real transactions.
Full console results: test-results-v03.txt.
