import { useEffect, useRef, useState } from 'react';
import { useCart } from '../context/CartContext';
import { useCommercialPolicy } from '../context/useCommercialPolicy';
import { createShippingQuote, validShippingQuote, selectedQuoteOption } from '../utils/shippingQuote';
import Formatter from '../utils/Formatter';
const API_URL = import.meta.env.VITE_API_URL || '/api';
const money = (value) => Number(value).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export default function ShippingEstimate({ items, onQuote }) {
  const { shippingQuote, setShippingQuote } = useCart();
  const policy = useCommercialPolicy();
  const [cep, setCep] = useState(shippingQuote?.cep || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const controller = useRef(null);
  useEffect(() => () => controller.current?.abort(), []);
  const valid = validShippingQuote(shippingQuote, items, policy, cep);
  const option = valid ? selectedQuoteOption(shippingQuote) : null;
  async function calculate(event) {
    event.preventDefault();
    if (cep.replace(/\D/g, '').length !== 8) { setError('Informe os oito dígitos do CEP.'); return; }
    controller.current?.abort();
    const request = new AbortController();
    controller.current = request;
    setLoading(true); setError('');
    try {
      const response = await fetch(`${API_URL}/shipping/cart-quote`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: request.signal, body: JSON.stringify({ cep, items: items.map((item) => ({ product_id: item.product_id ?? item.id, quantity: Number(item.quantity || 1) })) }) });
      const data = await response.json();
      if (!response.ok || !Array.isArray(data) || !data.length) throw new Error(data.error || 'Nenhuma opção de entrega encontrada.');
      const quote = createShippingQuote(items, policy, cep, data);
      setShippingQuote(quote);
      onQuote?.(quote);
    } catch (cause) { if (cause.name !== 'AbortError') setError(cause.message || 'Não foi possível simular a entrega.'); }
    finally { if (controller.current === request) setLoading(false); }
  }
  return <section className="shipping-estimate mt-5 rounded-2xl border border-[#f0dfe5] bg-[#fffafb] p-4">
    <h2 className="text-sm font-semibold text-[#43232d]">Simulação de entrega</h2>
    <form onSubmit={calculate} className="mt-3 flex gap-2">
      <input aria-label="CEP para simular entrega" inputMode="numeric" autoComplete="postal-code" placeholder="00000-000" className="h-11 min-w-0 flex-1 rounded-xl border px-3 text-sm" value={Formatter.cep(cep)} onChange={(event) => { setCep(event.target.value.replace(/\D/g, '').slice(0, 8)); setError(''); }} />
      <button className="shrink-0 rounded-xl bg-[#873c50] px-3 text-xs font-semibold text-white disabled:opacity-50" type="submit" disabled={loading || !policy.loaded}>{loading ? 'Consultando…' : 'Simular frete'}</button>
    </form>
    {error && <p role="alert" className="mt-2 text-xs text-red-600">{error}</p>}
    {option ? <div className="mt-3 text-sm leading-6 text-zinc-600">
      {shippingQuote.options.length > 1 && <select aria-label="Modalidade estimada" className="mb-2 w-full rounded-lg border p-2" value={option.name} onChange={(event) => setShippingQuote({ ...shippingQuote, selectedName: event.target.value })}>{shippingQuote.options.map((item) => <option key={item.name} value={item.name}>{item.name}</option>)}</select>}
      <p className="font-semibold text-[#43232d]">{option.name} — {Number(option.price) === 0 ? 'Grátis' : money(option.price)}</p>
      <p>CEP {Formatter.cep(shippingQuote.cep)} · {option.deadline}</p>
      <p className="mt-2 text-xs">Estimativa preservada. A modalidade, o valor e o prazo serão confirmados na etapa Entrega antes do pagamento.</p>
    </div> : <p className="mt-3 text-xs leading-5 text-zinc-500">{shippingQuote ? 'Consulte novamente para confirmar a entrega dos itens atuais.' : 'Consulte valor e prazo pelo CEP antes de informar seus dados.'}</p>}
  </section>;
}
