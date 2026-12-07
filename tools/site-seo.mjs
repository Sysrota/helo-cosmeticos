import { siteRoutes, routeMetadata } from '../frontend/src/data/siteRoutes.js';
import { productFamily, kitOffer, kitPixComparison } from '../frontend/src/utils/productOffer.js';
export const escapeHtml = (value) => String(value ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const json = (value) => JSON.stringify(value).replace(/</g, '\\u003c');
const money = (value) => Number(value).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export function buildSeoPages({ template, products, config, siteUrl }) {
  const content = { ...config.public_content, returns_policy: config.exchange_policy || "" };
  const pages = new Map();
  const active = products.filter((product) => product.is_active);
  const url = (pathname) => new URL(pathname, `${siteUrl}/`).href;
  const store = {
    '@context': 'https://schema.org', '@type': 'OnlineStore', name: 'Helô Cosméticos', url: url('/'), logo: url('/helo-logo.png'),
    parentOrganization: { '@type': 'Organization', name: 'Grupo HRG', url: 'https://grupohrg.com.br' },
    paymentAccepted: (config.payment_methods || []).filter((method) => method.enabled !== false).map((method) => method.label).join(', '), currenciesAccepted: 'BRL',
    ...(content.contact_email ? { email: content.contact_email } : {}),
    ...(content.company_cnpj ? { taxID: content.company_cnpj } : {}),
  };
  function render(pathname, { title, description, image = '/helo-logo.png', type = 'website', noindex = false, body, schema }) {
    const canonical = url(pathname);
    const tags = [
      ['name', 'description', description], ['name', 'robots', noindex ? 'noindex, follow' : 'index, follow'],
      ['property', 'og:type', type], ['property', 'og:title', title], ['property', 'og:description', description], ['property', 'og:url', canonical],
      ['property', 'og:image', url(image)], ['property', 'og:image:secure_url', url(image)], ['property', 'og:image:alt', title],
      ['name', 'twitter:title', title], ['name', 'twitter:description', description], ['name', 'twitter:image', url(image)], ['name', 'twitter:image:alt', title],
    ];
    let html = template.replace(/<title>.*?<\/title>/s, `<title>${escapeHtml(title)}</title>`)
      .replace(/<script\b[^>]*type="application\/ld\+json"[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace(/<link\s+rel="canonical"[^>]*>/gi, '')
      .replace(/<meta\s+(?:name|property)="(?:description|robots|og:(?:type|title|description|url|image[^" ]*)|twitter:(?:title|description|image[^" ]*))"[^>]*>/gi, '');
    const head = tags.map(([attr, name, value]) => `<meta ${attr}="${name}" content="${escapeHtml(value)}" />`).join('\n');
    html = html.replace('</head>', `${head}\n<link rel="canonical" href="${escapeHtml(canonical)}" />\n<script type="application/ld+json" data-page-url="${escapeHtml(canonical)}">${json(schema || store)}</script>\n</head>`);
    html = html.replace(/<div id="root">[\s\S]*?<\/div>/, `<div id="root"><main>${body}</main></div>`);
    pages.set(pathname, html);
  }
  function listing(items) {
    return `<ul>${items.map((product) => `<li><a href="/produto/${product.id}">${escapeHtml(product.title)}</a> — ${money(product.price)}</li>`).join('')}</ul>`;
  }
  const business = [content.company_name, content.company_cnpj && `CNPJ: ${content.company_cnpj}`, content.company_address, content.contact_email, config.business_hours].filter(Boolean).map((line) => `<p>${escapeHtml(line)}</p>`).join('');
  for (const [pathname, route] of Object.entries(siteRoutes)) {
    const heading = pathname === '/' ? content.home_title || route.heading : route.heading;
    const description = routeMetadata(pathname, content).description;
    const items = pathname.endsWith('/skincare') ? active.filter((product) => productFamily(product) === 'skincare') : pathname.endsWith('/cabelos') ? active.filter((product) => productFamily(product) === 'cabelos') : active;
    const body = `<h1>${escapeHtml(heading)}</h1><p>${escapeHtml(description)}</p>` +
      (route.contentKey ? `<div style="white-space:pre-wrap">${escapeHtml(content[route.contentKey] || '')}</div>${business}` : '') +
      (pathname === '/' || pathname.startsWith('/produtos') ? listing(items) : '') +
      (pathname === '/contato' || pathname === '/sobre' ? business : '') +
      '<nav><a href="/produtos">Produtos</a> <a href="/contato">Contato</a> <a href="/politica-de-privacidade">Privacidade</a> <a href="/termos-de-uso">Termos de uso</a> <a href="/trocas-e-devolucoes">Trocas e devoluções</a> <a href="/politica-de-envio">Envio</a></nav>';
    render(pathname, { ...route, description, body });
  }
  for (const product of products) {
    const pathname = `/produto/${product.id}`;
    const image = product.images?.[0]?.image_url || product.image_url || '/helo-logo.png';
    const description = String(product.meta_description || product.subtitle || product.description || product.title).replace(/\s+/g, ' ').trim().slice(0, 180);
    const approved = product.reviews || [];
    const schema = {
      '@context': 'https://schema.org', '@type': 'Product', name: product.title, description, image: [url(image)], sku: String(product.id), brand: { '@type': 'Brand', name: 'Helô Cosméticos' },
      offers: { '@type': 'Offer', url: url(pathname), price: Number(product.price).toFixed(2), priceCurrency: 'BRL', availability: product.is_active ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock', seller: { '@type': 'Organization', name: content.company_name || 'Helô Cosméticos' } },
      ...(approved.length ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: Number((approved.reduce((sum, review) => sum + review.rating, 0) / approved.length).toFixed(2)), reviewCount: approved.length } } : {}),
    };
    const offer = kitOffer(product);
    const pix = config.payment_methods?.some((method) => method.id === 'pix' && method.enabled !== false) ? kitPixComparison(product, 1, config.pix_discount_percent) : null;
    const body = `<h1>${escapeHtml(product.sales_title || product.title)}</h1><img src="${escapeHtml(url(image))}" alt="${escapeHtml(product.title)}" width="400" height="400" /><p>${money(product.price)}</p>` +
      (offer ? `<p>Itens separados: ${money(offer.separate)}. Economia de ${money(offer.savings)} no kit.</p>` : '') +
      (pix ? `<p>Comparando ambos no Pix: itens separados por ${money(pix.separatePix)} e kit por ${money(pix.kitPix)}. Economia de ${money(pix.savingsPix)}.</p>` : '') +
      `<p>${escapeHtml(product.subtitle)}</p><p>${escapeHtml(product.description)}</p>` +
      (product.kit_items?.length ? `<h2>O que vem no kit</h2>${listing(product.kit_items.map((item) => item.item_product).filter(Boolean))}${product.kit_items.filter((item) => item.item_product).map(({ item_product: component }) => `<h3>${escapeHtml(component.title)}</h3>${[['Composição / ingredientes', component.composicao], ['Precauções e restrições', component.restricoes], ['Como usar', component.dicas_uso]].filter(([, text]) => text).map(([label, text]) => `<h4>${label}</h4><p>${escapeHtml(text)}</p>`).join('')}`).join('')}` : '') +
      [['Como usar', product.dicas_uso], ['Composição / ingredientes', product.composicao], ['Indicações', product.indicacoes], ['Precauções e restrições', product.restricoes], ['Perguntas frequentes', product.faq]].filter(([, value]) => value).map(([title, value]) => `<h2>${title}</h2><p>${escapeHtml(value)}</p>`).join('');
    render(pathname, { title: `${product.title} | Helô Cosméticos`, description, image, type: 'product', noindex: !product.is_active, body, schema });
  }
  const urls = [...Object.entries(siteRoutes).filter(([, route]) => !route.noindex).map(([pathname]) => ({ pathname })), ...active.map((product) => ({ pathname: `/produto/${product.id}`, modified: product.updated_at }))];
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map(({ pathname, modified }) => `<url><loc>${escapeHtml(url(pathname))}</loc>${modified ? `<lastmod>${new Date(modified).toISOString()}</lastmod>` : ''}</url>`).join('')}</urlset>`;
  const sitemapIndex = `<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><sitemap><loc>${escapeHtml(url('/sitemap.xml'))}</loc></sitemap></sitemapindex>`;
  const robots = `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /checkout\nDisallow: /carrinho\nDisallow: /acompanhar-pedido\nDisallow: /carrinho-ai\nDisallow: /api/\nSitemap: ${url('/sitemap.xml')}\n`;
  return { pages, sitemap, sitemapIndex, robots };
}
