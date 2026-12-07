export function productFamily(product) {
  const categories = product?.kit_items?.map((item) => item.item_product?.category).filter(Boolean) || [];
  if (product?.category === "skincare" || (categories.length && categories.every((category) => category === "skincare"))) return "skincare";
  if (["shampoo", "redutor", "finalizador", "condicionador", "mascara"].includes(product?.category) || (categories.length && categories.every((category) => ["shampoo", "redutor", "finalizador", "condicionador", "mascara"].includes(category)))) return "cabelos";
  if (product?.category === "kit" && !categories.length) {
    const text = [product.title, product.subtitle, product.description].filter(Boolean).join(' ').toLowerCase();
    if (/facial|skincare/.test(text)) return 'skincare';
    if (/cabelo|capilar/.test(text)) return 'cabelos';
  }
  return product?.category || "";
}
export function kitOffer(product, quantity = 1) {
  const items = product?.kit_items || [];
  if (items.length < 2 || items.some((item) => !item.item_product?.is_active || !(Number(item.item_product.price) > 0))) return null;
  const separate = Math.round(items.reduce((total, item) => total + Number(item.item_product.price), 0) * 100);
  const price = Math.round(Number(product.price) * 100);
  if (!(separate > price)) return null;
  return { separate: separate * quantity / 100, savings: (separate - price) * quantity / 100, percent: (separate - price) / separate * 100 };
}

export function selectRelatedProducts(catalog, { family, families = [], relatedIds = [], excludedIds = [], limit = 3 } = {}) {
  const excluded = new Set(excludedIds.map(Number));
  const sources = catalog.filter((product) => relatedIds.map(Number).includes(Number(product.id)));
  const allowed = new Set([family, ...families, ...sources.map(productFamily)].filter(Boolean));
  const candidates = catalog.filter((product) => product.is_active !== false && !excluded.has(Number(product.id)) && allowed.has(productFamily(product)));
  const selected = [];
  // Round-robin by family gives mixed carts relevant choices from both lines.
  const groups = [...allowed].map((line) => candidates.filter((product) => productFamily(product) === line));
  while (selected.length < limit && groups.some((group) => group.length)) {
    for (const group of groups) {
      if (selected.length >= limit) break;
      if (group.length) selected.push(group.shift());
    }
  }
  return selected;
}

export function kitPixComparison(product, quantity, discountPercent) {
  const offer = kitOffer(product, quantity);
  const discount = Number(discountPercent);
  if (!offer || !Number.isFinite(discount) || discount <= 0 || discount >= 100) return null;
  // The backend rounds the discount on each order subtotal before subtracting it.
  const discountedCents = (value) => Math.round((value - Number((value * discount / 100).toFixed(2))) * 100);
  const separatePix = discountedCents(offer.separate);
  const kitPix = discountedCents(Number(product.price) * quantity);
  if (separatePix <= kitPix) return null;
  return { separatePix: separatePix / 100, kitPix: kitPix / 100, savingsPix: (separatePix - kitPix) / 100 };
}
