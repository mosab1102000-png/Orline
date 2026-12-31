# ORLINE v0.4.0 — Test report, 11 Dec 2026
Node.js v24.24.0. Executed syntax checks, native asset bundling and the full test suite.
**53 passed / 0 failed / 0 skipped**. 18 additional tests; existing scenario assertions were also expanded for updated behavior.
## Evidence
- Original 35 regression tests still pass; mismatch-close test explicitly verifies mandatory fresh matching count under updated policy, migration assertion updated to current version.
- 15 additional data and business workflow tests in tests/v04.test.mjs: refund hold/reject; dispatched-return-refund; advances allocation; repeated POS confirmation; POS cancellation; B2B expiration/cancellation and state synchronization; buyback expiry/reinspect/cancel; count commitment hold; persistent mismatch incident; simple-close hold; allocation integrity review; 13-week alignment; migration; 25 consecutive sales/refunds; combined commitments.
- 3 additional simulated-DOM tests: v0.3 migration and new workflow rendering, corrupt local data retention, API outage without local fallback.
- Extended team HTTP test: real local server/SQLite with role authentication, POS duplicate, return, refund queue, delivery block, refund, privacy of financial state.
- Prior 22-screen/14-panel simulated-render test still passes.
- Bundled HTML copied identically to Android and iOS project resources; archive contents verified.
- QR encoding reference tests, synthetic English OCR, accounting, backup, and API session isolation pass.
## Not tested here
Physical devices, full visual browser rendering, Android APK or iOS IPA compilation/signing, production performance, production security certification, actual suppliers, gold custody, real prices, real payments. Chromium wrapper was present but its executable was missing. Do not deploy to real customers.
See test-results-v04.txt for complete test run.
