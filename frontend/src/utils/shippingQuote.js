export const SHIPPING_QUOTE_STORAGE_KEY = 'helo_shipping_estimate';
export const SHIPPING_QUOTE_MAX_AGE = 30 * 60 * 1000;
export function shippingItemsKey(items) {
  const grouped = new Map();
  for (const item of items || []) {
    const id = Number(item.product_id ?? item.id ?? item.product?.id);
    const quantity = Number(item.quantity || 1);
    const price = Number(item.price ?? item.unit_price ?? item.product?.price);
    if (!(id > 0) || !Number.isFinite(price) || !Number.isSafeInteger(quantity) || quantity < 1) return '';
    const key = `${id}:${Math.round(price * 100)}:${Boolean(item.free_shipping ?? item.product?.free_shipping)}`;
    grouped.set(key, (grouped.get(key) || 0) + quantity);
  }
  return JSON.stringify([...grouped].sort(([a], [b]) => a.localeCompare(b)));
}
function policyKey(policy) {
  return JSON.stringify([Number(policy.free_shipping_minimum), policy.moto_uber_enabled !== false]);
}
export function createShippingQuote(items, policy, cep, options, now = Date.now()) {
  return { itemsKey: shippingItemsKey(items), policyKey: policyKey(policy), cep: String(cep).replace(/\D/g, ''), options, selectedName: options[0]?.name || '', createdAt: now };
}
export function validShippingQuote(quote, items, policy, cep = quote?.cep, now = Date.now()) {
  if (!policy.loaded || !quote || !Array.isArray(quote.options) || !quote.options.length || !items?.length) return false;
  const age = now - Number(quote.createdAt);
  return age >= 0 && age < SHIPPING_QUOTE_MAX_AGE && quote.cep?.length === 8 && quote.cep === String(cep || '').replace(/\D/g, '') && quote.itemsKey === shippingItemsKey(items) && quote.policyKey === policyKey(policy) && quote.options.every((option) => typeof option.name === 'string' && Number.isFinite(Number(option.price)) && Number(option.price) >= 0);
}
export function selectedQuoteOption(quote) {
  return quote?.options?.find((option) => option.name === quote.selectedName) || quote?.options?.[0] || null;
}
