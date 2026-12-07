import { useCommercialPolicy } from "../context/useCommercialPolicy";
export default function BusinessDetails() {
  const { public_content: content, business_hours: hours } = useCommercialPolicy();
  const email = String(content.contact_email || '').trim();
  return <div className="mt-5 space-y-1 text-sm leading-6 text-zinc-600">
    {content.company_name && <p>{content.company_name}</p>}
    {content.company_cnpj && <p>CNPJ: {content.company_cnpj}</p>}
    {content.company_address && <p>{content.company_address}</p>}
    {email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && <p><a className="underline" href={`mailto:${email}`}>{email}</a>{content.contact_email_label ? ` — ${content.contact_email_label}` : ''}</p>}
    {hours && <p>{hours}</p>}
    {content.response_time && <p>{content.response_time}</p>}
  </div>;
}
