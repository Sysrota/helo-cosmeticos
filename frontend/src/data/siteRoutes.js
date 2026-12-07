export const siteRoutes = {
  '/': { title: 'Helô Cosméticos | Skincare e cabelos', heading: 'Helô Cosméticos', description: 'Cosméticos Helô para cuidados com a pele e os cabelos. Conheça os produtos, valores e condições de entrega disponíveis na loja.' },
  '/produtos': { title: 'Produtos | Helô Cosméticos', heading: 'Nossos produtos', description: 'Conheça os produtos Helô para skincare e cabelos. Consulte preços atuais, composição dos kits e condições de pagamento.' },
  '/produtos/skincare': { title: 'Skincare | Helô Cosméticos', heading: 'Skincare', description: 'Conheça os cuidados faciais Helô: limpeza, esfoliação, hidratação e kits para sua rotina.' },
  '/produtos/cabelos': { title: 'Cabelos | Helô Cosméticos', heading: 'Cabelos', description: 'Conheça a linha capilar Helô: shampoo, redutor de volume, finalizador e kits.' },
  '/sobre': { title: 'A Helô e o Grupo HRG | Helô Cosméticos', heading: 'A Helô', description: 'Conheça a história da Helô Cosméticos, marca de beleza e cuidado do Grupo HRG.' },
  '/contato': { title: 'Contato e atendimento | Helô Cosméticos', heading: 'Contato e atendimento', description: 'Fale com a Helô Cosméticos para esclarecer dúvidas sobre produtos, pedidos, pagamentos e entregas.' },
  '/acompanhar-pedido': { title: 'Acompanhar pedido | Helô Cosméticos', heading: 'Acompanhe seu pedido', description: 'Consulte o andamento e a entrega do seu pedido Helô Cosméticos.', noindex: true },
  '/carrinho': { title: 'Seu carrinho | Helô Cosméticos', heading: 'Seu carrinho', description: 'Confira os produtos selecionados antes de finalizar sua compra Helô Cosméticos.', noindex: true },
  '/checkout': { title: 'Finalizar compra | Helô Cosméticos', heading: 'Finalizar compra', description: 'Revise os dados, a entrega e o pagamento do seu pedido.', noindex: true },
  '/politica-de-privacidade': { title: 'Política de privacidade | Helô Cosméticos', heading: 'Política de privacidade', description: 'Saiba como os dados são utilizados na loja Helô Cosméticos e como exercer seus direitos.', contentKey: 'privacy_policy' },
  '/termos-de-uso': { title: 'Termos de uso | Helô Cosméticos', heading: 'Termos de uso', description: 'Consulte as condições de uso e de compra na loja Helô Cosméticos.', contentKey: 'terms_of_use' },
  '/trocas-e-devolucoes': { title: 'Trocas e devoluções | Helô Cosméticos', heading: 'Trocas e devoluções', description: 'Consulte orientações para arrependimento, trocas, devoluções e atendimento pós-venda Helô.', contentKey: 'returns_policy' },
  '/politica-de-envio': { title: 'Política de envio | Helô Cosméticos', heading: 'Política de envio', description: 'Entenda como consultar os valores e os prazos de entrega da Helô Cosméticos.', contentKey: 'shipping_policy' },
};

export function routeMetadata(pathname, content = {}) {
  const route = siteRoutes[pathname];
  if (!route) return null;
  const key = pathname === '/' ? 'home_intro' : pathname === '/produtos' ? 'catalog_intro' : pathname.startsWith('/produtos/') ? `${pathname.split('/').at(-1)}_intro` : '';
  return { ...route, description: String(content[key] || route.description).replace(/\s+/g, ' ').trim().slice(0, 180) };
}
