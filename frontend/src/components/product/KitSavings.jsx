import { kitOffer } from "../../utils/productOffer";
const money = (value) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export default function KitSavings({ product, quantity = 1 }) {
  const offer = kitOffer(product, quantity);
  if (!offer) return null;
  return <p className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-sm leading-6 text-emerald-800">
    Itens separados: {money(offer.separate)}. Economia de <strong>{money(offer.savings)}</strong> ({offer.percent.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%) no kit, antes do desconto no Pix.
  </p>;
}
