# ORLINE v0.2 API (private demo only)
GET /api/health, GET /api/state, POST /api/action use isolated demo session. POST JSON {action,payload}.
Team: POST /api/team/login {id,password}; POST /api/team/register {alias,name,password} (always customer); GET /api/team/me; GET /api/team/state; POST /api/team/action; POST /api/team/logout. Authentication via HttpOnly cookie with session token hash persisted; state projection scopes roles and owner.
GET /api/team/passport?id=... gives demo record without customer identity.
POST /api/ocr {image: base64 PNG/JPEG} performs local OCR on a synthetic English test image; 700KB and dimension caps, bounded process and temporary cleanup. GET /api/market/reference reads configured file paths only, never affects orders.

Amounts are integer piastres, weight milligrams, purity ppm. All actions enforce simulation and validation. See public/enterprise.js for role matrix and actions.
## Action list
Core: quote/cancelQuote/payDemo (quoteId), deliverDemo (orderId), addGold/removeGold (own record), buybackRequest/inspectDemo/acceptBuyback/settleBuybackDemo, profile, alert/deleteAlert, goal/deleteGoal, ticket, simulatePrice, closeDay (guest only). 
Procurement: createRFQ (productId,qty), submitSupplierQuote (rfqId, supplierId for guest, unitCost,delivery,days), createPO (quoteId), approvePO (id), receivePO (id,serials[],branchId), qcRelease (id,pass,note), payPO (id).
POS: posQuote (customerId,productId,qty), posPay (id quote).
Delivery: deliverySelect (id,mode PICKUP/DELIVERY), dispatchDelivery (id), deliverDemo (orderId).
Trade: tradeRequest (name,productId,qty), tradeOffer (id), tradeAccept (id).
Gifts: giftQuote (productId,qty,recipient,message); same physical order path.
Branches: branchCreate (name), moveStock (id,branchId).
Reconciliation: countOpen, countSubmit (id,rows:[{id,mg,purity,branchId}],cash), closeApprove (id), freezeOps (frozen), incidentResolve (id,reason).
Finance: expense (amount,reason), refundRequest (id of order,reason), refundApprove (id of refund).
Compliance: kycRequest/kycReview (id,decision), complianceCase (ref,reason), complianceResolve (id,note). No real KYC.
Marketing/support: marketingRecord (name,spend,buyers,mg,contribution), supportReply (id,message).
Portfolio: familyGoal (name,target,current), deleteFamilyGoal, invoiceImport(name,mg,purity,cost,note), learn(lesson).
Risk: feedPair(a,b), simulated prices. Gold issuance and real payments intentionally absent.

A production API must split aggregate routes, sanitize projections further, enforce verified identities and authorization independently, implement provider idempotency and finalized ledger persistence, and pass independent security and operational reviews before use.
