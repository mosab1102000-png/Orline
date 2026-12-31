# ORLINE v0.2.0 — Test Report
11 ديسمبر 2026. Node.js 24 في بيئة Linux.

## نتائج منفذة
29 / 29 automated tests passed; no skipped tests. تفاصيل التشغيل في docs/test-results-v02.txt.

- Core: integer gold pricing, stock reservation expiry, oversell prevention, simulated payment/delivery idempotency, cancellation, price pause, buyback acceptance/settlement, informational portfolio, daily close, alerts, digital issuance absent.
- Enterprise: multi-role procurement and independent approval, physical receipt and cost allocation, owner visibility, financial reconciliation, revenue only after delivery, merchant/gift orders, duplicate refund/settlement prevention, liquidity reserve, item-level count, matching/nonmatching count, suspension, dual-source pricing halt, KYC/support training isolation, 36M/13W projection and accounting identity, POS and delivery workflow.
- Team API: login, demo registration restricted to customer, isolation between customers, real server-side roles, shared stock, checkout, POS, independent count review, logout.
- Guest API: isolated session, order, delivery, buyback, reconciliation and persistence after restart.
- OCR: Tesseract read tested English sample invoice and extracted 5.00 and 35000.
- Reference feed: timestamp/schema and conversion, no link to orders; live MT5 not executed.
- SQLite: backup copy verified, existing output not overwritten.
- Standalone preview: compiled JS executed with a simulated DOM; rendered 18 main screen modules, 14 Business tabs, legacy admin finance and populated sample order/procurement.
- Native: Android XML and iOS Info.plist parsed and bundled HTML present; Java/Swift compilation not executed.

## Limitations and outstanding verification
- Chromium binary absent even though launcher exists. Actual visual layout, touch, responsive behavior, service worker install, and full browser E2E remain unverified. A simulated DOM smoke test is not a browser UI test. Browser automation script is included for a compatible environment and may need adjustments for the new version.
- No Android SDK/Gradle, no Apple Xcode environment or signing credentials. No APK/IPA/AAB produced; no physical-device/Simulator tests.
- No external provider contracts or credentials. No real payments, bank settlements, KYC screening, tax documents, live exchange rate or trading execution.
- No independent security review or production load test. All code and data belong to a private training simulation. Do not expose publicly.
