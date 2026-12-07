import { Link } from "react-router-dom";
import MarkdownText from "../components/MarkdownText";
import BusinessDetails from "../components/BusinessDetails";
import { useCommercialPolicy } from "../context/useCommercialPolicy";
import { siteRoutes } from "../data/siteRoutes";
export default function PolicyPage({ slug }) {
  const { public_content: content, exchange_policy: exchangePolicy, loaded } = useCommercialPolicy();
  const route = siteRoutes[`/${slug}`];
  const text = route.contentKey === "returns_policy" ? exchangePolicy : content[route.contentKey];
  return <article className="home-container py-10 sm:py-16">
    <h1 className="font-display text-3xl text-[#43232d] sm:text-4xl">{route.heading}</h1>
    <div className="mt-6 rounded-2xl bg-white p-5 sm:p-8">
      {text ? <MarkdownText className="text-base leading-8 text-zinc-600">{text}</MarkdownText> : <p>{loaded ? 'Consulte as informações com nosso atendimento.' : 'Carregando...'}</p>}
      <BusinessDetails />
      <Link className="mt-6 inline-block font-semibold text-[#b74662]" to="/contato">Falar com o atendimento</Link>
    </div>
  </article>;
}
