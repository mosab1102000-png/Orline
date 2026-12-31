# ORLINE 0.4.0 — additions and modified training rules
All actions remain DEMO-only. Existing API routes are unchanged.
- buybackCancel: customer/merchant or demo; {id}; requested/offered/expired only. Expired offers can be reinspected by inventory.
- posCancel: cashier or demo; {id} quote; only the cashier's open POS quote. Repeated posPay returns existing order without changing delivery metadata.
- deliveryReturn: inventory/demo; {id,note}; dispatched paid order, documented note; returns to READY and preserves previous dispatch history.
- refundReject: finance/demo; {id,note}; independently reviews a pending refund. Rejected record preserved; delivery may resume or a new refund request be created.
- refundRequest: requires paid and not dispatched, no concurrent pending refund; sets order.refundStatus=PENDING.
- refundApprove: validates intact allocation, paid order, not dispatched; marks REFUNDED and canceled delivery.
- deliverySelect, dispatchDelivery and deliverDemo are blocked during a pending refund.
- payDemo: retail app/gift only; POS/B2B have channel-specific confirmation.
- tradeOffer: can reissue EXPIRED/CANCELLED; synchronized status reflects actual order and quote.
- cashPosition provides cash, buybacks, suppliers, advances, committed, reserve, free, shortfall. Included in state for demo/manager/finance/auditor, null for other roles.
- operationalReview provides ok, issues, count and capped; same scope as liquidity. Checks structural allocation, journal and totals. Inconsistency prevents new movements. Oversight actions can persist investigation records even if reconciliation fails.
- count approval includes integrityIssues; reopening requires resolved incidents, a fresh matching count and structural reconciliation.
- HTTP client disconnection screen never swaps to anonymous local state. Explicit offline bundle remains separate.
- Prior v0.2 and v0.3 state migrated non-destructively for known records.
