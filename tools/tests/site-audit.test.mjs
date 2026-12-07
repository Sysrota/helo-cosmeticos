import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSeoPages } from '../site-seo.mjs';
import { kitOffer, productFamily } from '../../frontend/src/utils/productOffer.js';
const item = (id, price, category = 'skincare') => ({ id, title: `Produto ${id}`, price, category, is_active: true });
const kit = { ...item(2, 107.90, 'kit'), updated_at: '2026-12-07T00:00:00Z', images: [{ image_url: '/uploads/kit.png' }], kit_items: [46.99, 37.99, 37.99].map((price, index) => ({ item_product: item(index + 3, price) })), reviews: [{ rating: 5 }, { rating: 4 }] };
const config = { public_content: { home_title: 'Sua rotina atual', privacy_policy: 'Privacidade <segura>' }, payment_methods: [{ label: 'PIX', enabled: true }, { label: 'Boleto', enabled: true }, { label: 'Cartão', enabled: false }] };
const template = '<html><head><title>Home</title><meta name="description" content="Home"/><meta property="og:type" content="website"/><link rel="canonical" href="https://old/"/><script type="application/ld+json">{}</script></head><body><div id="root"></div></body></html>';
const generate = (products = [kit]) => buildSeoPages({ template, products, config, siteUrl: 'https://helocosmeticos.com' });
test('kit savings use current component and kit prices, with integer cent rounding', () => {
  assert.deepEqual(kitOffer(kit), { separate: 122.97, savings: 15.07, percent: 1507 / 12297 * 100 });
  assert.equal(kitOffer(kit, 3).savings, 45.21);
  assert.equal(kitOffer({ ...kit, price: 120 }).savings, 2.97);
  assert.equal(kitOffer({ ...kit, price: 130 }), null);
  assert.equal(kitOffer({ ...kit, kit_items: [{ item_product: null }] }), null);
});
test('recommendation families follow actual kit components', () => {
  assert.equal(productFamily(kit), 'skincare');
  assert.equal(productFamily({ ...kit, kit_items: [{ item_product: item(1, 20, 'shampoo') }] }), 'cabelos');
  assert.equal(productFamily(item(9, 30, 'finalizador')), 'cabelos');
});
test('product schema uses current price, actual approved rating and canonical URL', () => {
  const html = generate().pages.get('/produto/2');
  const schema = JSON.parse(html.match(/<script[^>]*application\/ld\+json[^>]*>(.*?)<\/script>/)[1]);
  assert.equal(schema['@type'], 'Product');
  assert.equal(schema.offers.price, '107.90');
  assert.equal(schema.aggregateRating.ratingValue, 4.5);
  assert.equal(schema.offers.availability, 'https://schema.org/InStock');
  assert.match(html, /<h1>Produto 2<\/h1>/);
  assert.match(html, /content="product"/);
  assert.equal((html.match(/rel="canonical"/g) || []).length, 1);
  assert.doesNotMatch(html, /OnlineStore/);
});
test('routes have their own initial HTML, policies are escaped, checkout is noindex', () => {
  const { pages } = generate();
  assert.match(pages.get('/produtos'), /<h1>Nossos produtos<\/h1>/);
  assert.match(pages.get('/produtos'), /href="https:\/\/helocosmeticos.com\/produtos"/);
  assert.match(pages.get('/politica-de-privacidade'), /Privacidade &lt;segura&gt;/);
  assert.match(pages.get('/checkout'), /content="noindex, follow"/);
  assert.match(pages.get('/'), /PIX, Boleto/);
  assert.doesNotMatch(pages.get('/'), /PIX, Boleto, Cartão/);
  assert.match(pages.get('/produtos/skincare'), /Produto 2/);
  assert.doesNotMatch(pages.get('/produtos/cabelos'), /Produto 2/);
});
test('sitemap excludes inactive products and private routes; no invented ratings', () => {
  const { pages, sitemap, robots } = generate([{ ...kit, is_active: false, reviews: [] }]);
  assert.doesNotMatch(sitemap, /produto\/2|carrinho|checkout|acompanhar-pedido/);
  assert.match(sitemap, /produtos\/skincare/);
  assert.match(robots, /Sitemap: https:\/\/helocosmeticos.com\/sitemap.xml/);
  assert.doesNotMatch(pages.get('/produto/2'), /aggregateRating/);
  assert.match(pages.get('/produto/2'), /OutOfStock/);
});
