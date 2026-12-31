# API additions — ORLINE 0.3.0 (private training only)
In addition to API_V02.md, these actions use the existing authenticated POST /api/team/action request shape {action,payload}. Anonymous isolated demo also exercises them with the unrestricted demo actor.
- readinessSubmit: manager, payload {key,ref}; key is one of legal/supplier/security/payments/digital/pricing/insurance/finance/mobile, ref is synthetic non-sensitive text (5–120 chars); one pending review per gate.
- readinessReview: finance or compliance (not submitter), payload {id,decision,note}. Decisions PRACTICE_REVIEWED or NEEDS_REWORK only; pending item required.
- launchEvidence in GET /api/team/state is populated for manager/finance/compliance/auditor only. Customer, merchant, other actors receive an empty list. These actions do not mutate actual gates or allow production.
- Passport endpoint unchanged: GET /api/team/passport?id=ORL-... (authenticated). Returns public training fields only, and only for simulated delivered unit. The QR is generated client-side and includes raw ORL tracking ID; no resolving or opening arbitrary URL.
- Report export is entirely client-side from authorized projection. CSV is not an official ledger attachment or invoice. CSV columns are in public/reports.js; numeric money exported in EGP, timestamps ISO UTC, each data row labeled DEMO_ONLY.
- Added public/qr.js and public/reports.js for static delivery, service worker cache updated.
