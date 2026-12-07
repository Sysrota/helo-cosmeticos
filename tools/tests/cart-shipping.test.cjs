// Run after `npm --prefix backend run build`; database and carriers are stubbed, with no network calls.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createRequire } = require('node:module');
const path = require('node:path');
process.env.DATABASE_URL = 'postgresql://test:test@127.0.0.1:1/test';
const backendRequire = createRequire(path.resolve(__dirname, '../../backend/package.json'));
const axios = backendRequire('axios');
const { prisma } = require('../../backend/dist/config/prisma.js');
const { calculateCartShipping } = require('../../backend/dist/modules/shipping/shipping.service.js');
const manda = require('../../backend/dist/modules/shipping/manda-bem/manda-bem.service.js');
const products = [
 { id: 2, price:107.9, is_active:true, free_shipping:true, weight:.4, width:15, height:20, length:10 },
 { id: 3, price:37.99, is_active:true, free_shipping:false, weight:.1, width:5, height:15, length:4 },
 { id: 4, price:46.99, is_active:true, free_shipping:false, weight:.2, width:5, height:15, length:4 },
 { id: 6, price:29.9, is_active:false, free_shipping:false, weight:.2, width:5, height:15, length:4 },
];
let minimum=90, payload;
const original={get:axios.get,post:axios.post,findMany:prisma.product.findMany,upsert:prisma.storeConfig.upsert,manda:manda.quoteMandaBemShipping};
axios.get=async()=>({data:{cep:'01001000',localidade:'São Paulo',uf:'SP'}});
axios.post=async(url,body)=>{assert(url.includes('melhorenvio.com.br'));payload=body;return{data:[{id:1,name:'Express',company:{name:'Transportadora'},price:17.91,delivery_time:6}]}};
prisma.product.findMany=async({where})=>products.filter(product=>product.is_active && where.id.in.includes(product.id));
prisma.storeConfig.upsert=async()=>({free_shipping_minimum:minimum,moto_uber_enabled:false,pix_discount_percent:10,card_interest_free_installments:3,card_max_installments:12,payment_methods:[]});
manda.quoteMandaBemShipping=async()=>[];
test('cart quotes use current server prices, package dimensions and commercial rules',async(t)=>{
 t.after(async()=>{axios.get=original.get;axios.post=original.post;prisma.product.findMany=original.findMany;prisma.storeConfig.upsert=original.upsert;manda.quoteMandaBemShipping=original.manda;await prisma.$disconnect()});
 await t.test('ignores forged client price and applies threshold only to real subtotal',async()=>{
  const paid=await calculateCartShipping({cep:'01001-000',items:[{product_id:4,quantity:1,price:999999}]});
  assert.equal(paid[0].price,17.91);assert.equal(payload.options.insurance_value,46.99);
  const free=await calculateCartShipping({cep:'01001000',items:[{product_id:4,quantity:2,price:.01}]});
  assert.equal(free[0].price,0);assert.equal(payload.options.insurance_value,93.98);assert.equal(payload.package.weight,.4);assert.equal(payload.package.length,8);
 });
 await t.test('combines duplicate quantities and respects product-specific free shipping',async()=>{
  const duplicated=await calculateCartShipping({cep:'01001000',items:[{product_id:4,quantity:1},{product_id:4,quantity:1}]});assert.equal(duplicated[0].price,0);assert.equal(payload.options.insurance_value,93.98);
  minimum=999;
  const free=await calculateCartShipping({cep:'01001000',items:[{product_id:2,quantity:1}]});assert.equal(free[0].price,0);
  const mixed=await calculateCartShipping({cep:'01001000',items:[{product_id:2,quantity:1},{product_id:4,quantity:1}]});assert.equal(mixed[0].price,17.91);
  minimum=90;
 });
 await t.test('rejects invalid quantities, missing products and empty carts',async()=>{
  for(const quantity of [0,-1,1.5,100]) await assert.rejects(calculateCartShipping({cep:'01001000',items:[{product_id:4,quantity}]}),/inválida/);
  await assert.rejects(calculateCartShipping({cep:'01001000',items:[{product_id:4,quantity:98},{product_id:4,quantity:2}]}),/excedida/);
  await assert.rejects(calculateCartShipping({cep:'01001000',items:[{product_id:6,quantity:1}]}),/indisponível/);
  await assert.rejects(calculateCartShipping({cep:'01001000',items:[]}),/Informe/);
  await assert.rejects(calculateCartShipping({cep:'123',items:[{product_id:4,quantity:1}]}),/Informe/);
 });
});
