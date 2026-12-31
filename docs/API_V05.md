# ORLINE v0.5.0 — sandbox integration contracts
DEMO only. Prior endpoints remain supported for regression/training; no real payments or digital balance.
- paymentStart: customer/merchant/demo {quoteId}; derives immutable integer piastre amount from active quote, same open intent on repetition, provider ORLINE_SANDBOX.
- paymentConfirm: {id,outcome:APPROVE|DECLINE}; synthetic result only; transactional payment exactly once; repeats return existing terminal state. Expired/cancelled quote cannot create order; terminal refund state retained.
- paymentCancel: {id}; cancel open intent, not necessarily reserved quote. Can create a new intent before quote expiry.
- paymentIntents scoped per account to customers/merchants and to management, finance, auditor; no payment card information, real webhook, external provider charges, or provider keys.
- noticeRead {id}, noticeReadAll {}; in-app latest status feed from authorized projection. Read markers scoped per actor. No remote push.
- GET /api/team/verification: customer/merchant training state. POST /api/team/verification/start: returns synthetic code in testInbox only, 120-second validity, 30-second resend cooldown and four starts per window. POST /api/team/verification/confirm {challengeId,code}: at most five incorrect valid-format attempts per challenge. SQLite HMAC digest, expires on restart unless exercise completed. No real phone, OTP delivery, identity proof, or added privileges.
- GET /api/market/reference: distinct SANDBOX_REFERENCE_ONLY, configured REFERENCE_ONLY, STALE/INVALID/UNAVAILABLE statuses. Explicit units checked and synthetic/configured sources cannot mix. Read-only never sets checkout price.
- Optional TLS via ORLINE_TLS_CERT and ORLINE_TLS_KEY, Secure cookies in TLS, private lab for non-loopback. No production configuration.
- Eight CSV reports now include sandbox payment reconciliation.
