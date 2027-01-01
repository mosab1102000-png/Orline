// Test helper: team accounts pay through a sandbox payment session (paymentStart + APPROVE),
// never by self-declaring payDemo. Returns the resulting order.
import {operate} from '../public/enterprise.js';
export function sandboxPay(s, quoteId, actor, now) {
  const intent = operate(s, 'paymentStart', {quoteId}, now, actor);
  const paid = operate(s, 'paymentConfirm', {id: intent.id, outcome: 'APPROVE'}, now, actor);
  if (paid.status !== 'PAID') throw Error('sandbox payment not approved: ' + paid.status);
  return s.orders.find(o => o.id === paid.orderId);
}
