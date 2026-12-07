import { kitOffer, kitPixComparison } from "../../utils/productOffer";
import { useCommercialPolicy } from "../../context/useCommercialPolicy";
const money = (value) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export default function KitSavings({ product, quantity = 1 }) {
  const { pixEnabled, pix_discount_percent: percent } = useCommercialPolicy();
  const offer = kitOffer(product, quantity);
  if (!offer) return null;
  const pix = pixEnabled ? kitPixComparison(product, quantity, percent) : null;
  return <div className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-sm leading-6 text-emerald-800">
    <p>Itens separados: {money(offer.separate)}. Economia de <strong>{money(offer.savings)}</strong> ({offer.percent.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%) no kit, antes do desconto no Pix.</p>
    {pix && <p className="mt-2">Comparando ambos no Pix: itens separados por {money(pix.separatePix)} e kit por {money(pix.kitPix)}. Você economiza <strong>{money(pix.savingsPix)}</strong>.</p>}
  </div>;
}
