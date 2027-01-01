# ORLINE — Integration manifest (January 2027)

Integration branch `claude/orline-integration-2027-01`, built from `main` @ `46e08b7`.
Requested by the owner on #9 (comment 8286914928). Synthetic lab only: no real money, real payment
provider, real prices, private study or personal data. **Not merged.** Merging needs the blockers below
cleared, an independent Grok review, and the owner's explicit approval.

## 1. Pull requests

| PR | Branch | Head merged | Base | Status | What it brings |
|---|---|---|---|---|---|
| #3 | claude/orline-001-splash-recovery | `23d5d4e` | main | included | Start-up guard `boot.js`, retry, no-JS static fallback |
| #6 | codex/orline-native-simulator-smoke | `25e8c22` | #3 | included (draft upstream) | Android SDK fix, native simulator launch evidence |
| #8 | claude/orline-android-emulator | `74b3d6d` | #6 | included | Android emulator runner, WebView CDP 6/6, offline reopen, HTTP ≥ 400 retry |
| #24 | claude/orline-ios-webview-errors | `07275bf` | #8 | included | iOS connected-mode HTTP errors, ignored self-cancellations, content-crash reload, DEBUG config |
| #2 | codex/orline-coverage-price-shocks | `4026c4c` | main | included | ±8 % symmetric price-shock coverage |
| #22 | claude/orline-concurrency-in-npm-test | `c780087` | main | included | SQLite `busy_timeout`, concurrency test in `npm test` |
| #23 | claude/orline-browser-test-refresh | `dd18006` | main | included | `tests/browser_test.py` matches current UI |
| #12 | claude/orline-academy-search-normalize | `7c1a1e7` | main | included | Arabic search variants (ة/ه, ؤ/ئ, ٱ) |
| #10 | claude/orline-tx-no-self-paydemo | `be63092` | main | included | Team accounts pay only via sandbox session |
| #11 | claude/orline-tx-price-freshness | `d8d1921` | main | included | Payment session respects reference age |
| #14 | claude/orline-tx-open-quote-cap | `494a402` | main | included | Open-quote cap, requestId kept across ambiguous retries, full-intent replay check |
| #15 | claude/orline-tx-reference-review | `f35e752` | main | included | Reference price needs an independent reviewer; margin floor 0 |
| #13 | claude/orline-sku-fine-gram | `c04412e` | main | included | SKU contribution per fine gram |
| #17–#21 | — | — | — | **deferred** | Need owner decisions (payment provider, custody pricing); not started |

No PR was duplicated: #3, #6 and #8 were merged once in chain order, and #24 adds only its own
commits on top of #8.

## 2. Conflicts and their resolution

| Merge | File | Resolution |
|---|---|---|
| #14 | `public/app.js` `act()` | #3 replaced `AbortSignal.timeout` with `timeoutSignal` (older WebViews), and #14 marked lost or unreadable responses `{ambiguous:true}`. **Both kept.** |
| #10, #11, #14 | `ORLINE_Demo.html` and the Android/iOS copies | Generated files. Rebuilt from the merged source with `node scripts/prepare-native.mjs`; the three copies are identical. |

All other merges were clean. One cross-PR interaction was already fixed earlier on #11 (`d8d1921`):
its test refreshed the price in a way #15 forbids.

## 3. Verification on the integrated tree

| Check | Result |
|---|---|
| `npm test` | 128 tests: 127 pass, 1 skipped (OCR: no Tesseract), 0 fail |
| Start-up failure lab (Chromium) | 10/10 |
| Lost-response UI retry lab (`scripts/quote-retry-lab.mjs`) | PASS: same requestId, one unit reserved |
| Full HTTP cycle (`scripts/integration-cycle-lab.mjs`) | 18/18: price review, quote, sandbox payment, idempotent confirm, lost response, refund maker-checker, delivery, stock/quote limits, isolation, academy, settlement MATCHED, restart, count/close MATCHED |
| Browser E2E (`tests/browser_test.py`) | PASS |
| `test:load` (100 clients) | 0 unexpected errors |
| `test:restore`, `release:preflight` | exit 0 |
| CI run 53175070958 on `3682503` (workflow_dispatch, targets=all) | tests ✅ · android-debug ✅ (install, `Status: ok`, WebView CDP 6/6) · ios-connected ✅ (503, drop, healthy, assets: 4/4) · ios-simulator ✅ on attempt 2 (attempt 1 cancelled: no macOS runner acquired, capacity constraint, not a test failure) |

Evidence files are in `docs/evidence/integration/`. The commit after `3682503` adds only this manifest (docs-only).

## 4. Not run / limits
- Real phone (Android or iPhone): **NOT RUN**. Emulators and simulators only.
- iOS retry button tap: not automated (needs XCUITest). The alert and a healthy relaunch are proven.
- Private study traceability: NOT VERIFIED (study not in the repository).
- No real payment provider, live price feed, signing, store submission or public release.

## 5. P0 / P1 before any merge
1. **P0 — the repository is public** (`visibility=public`). The owner asked for the repository's privacy to be secured before merge. Owner action.
2. **P0 — independent Grok review** of the integrated SHA, then owner approval.
3. **P1 — owner decisions:**
   - the default reference age in team mode (#11, still 86 400 s);
   - the open-quote limit (#14, 3);
   - a cap on `feedPair` movement (#15);
   - the negative SKU calculator defaults (#13);
   - #4 price shock and #2 alignment with the study.

## 6. Rollback
- The merge is a single merge commit into `main`. To roll back, run `git revert -m 1 <merge-sha>` on a new branch and open a PR. No force push, and no branch deletion.
- The source PR branches stay untouched, so any single PR can be re-applied or left out.
- No data migration needs reverting beyond in-memory defaults. The only stored-state change is `minGrossMarginBps` going from −1 to 0 in `ensureEnterprise`. After a revert, old code reads 0 as "floor at cost", which is stricter but valid.
