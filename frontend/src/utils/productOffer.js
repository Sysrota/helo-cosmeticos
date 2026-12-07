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
