import test from 'node:test';
import assert from 'node:assert/strict';
import { kitPixComparison, selectRelatedProducts } from '../../frontend/src/utils/productOffer.js';
import { createShippingQuote, validShippingQuote, selectedQuoteOption, SHIPPING_QUOTE_MAX_AGE } from '../../frontend/src/utils/shippingQuote.js';
import { routeMetadata } from '../../frontend/src/data/siteRoutes.js';
const item=(id,price,category)=>({id,title:`Produto ${id}`,price,category,is_active:true});
const skincare=[item(3,37.99,'skincare'),item(4,46.99,'skincare'),item(5,37.99,'skincare')];
const kit={...item(2,107.9,'kit'),kit_items:skincare.map(product=>({item_product:product}))};
const hair=[item(6,29.9,'shampoo'),item(7,37.9,'redutor'),item(8,29.9,'finalizador')];
const hairKit={...item(1,129.9,'kit'),description:'Tratamento capilar para os cabelos'};
const catalog=[kit,...skincare,hairKit,...hair];
test('recommendations stay within the actual cart line and cover mixed carts',()=>{
 assert(selectRelatedProducts(catalog,{relatedIds:[1],excludedIds:[1]}).every(product=>hair.includes(product)));
 assert(selectRelatedProducts(catalog,{relatedIds:[2],excludedIds:[2]}).every(product=>skincare.includes(product)));
 const mixed=selectRelatedProducts(catalog,{relatedIds:[1,2],excludedIds:[1,2]});
 assert(mixed.some(product=>hair.includes(product)));assert(mixed.some(product=>skincare.includes(product)));
 assert.deepEqual(selectRelatedProducts(catalog,{relatedIds:[999]}),[]);
 assert.deepEqual(selectRelatedProducts(catalog,{relatedIds:[1],excludedIds:[1,...hair.map(p=>p.id)]}),[]);
});
test('Pix comparison applies the same discount to both choices, using checkout rounding',()=>{
 assert.deepEqual(kitPixComparison(kit,1,10),{separatePix:110.67,kitPix:97.11,savingsPix:13.56});
 assert.deepEqual(kitPixComparison(kit,3,10),{separatePix:332.02,kitPix:291.33,savingsPix:40.69});
 assert.equal(kitPixComparison(kit,1,0),null);
 assert.equal(kitPixComparison({...kit,price:130},1,10),null);
});
const items=[{product_id:2,price:107.9,quantity:1,free_shipping:true}];
const policy={loaded:true,free_shipping_minimum:90,moto_uber_enabled:true};
const options=[{name:'Transportadora',price:0,deadline:'6 dias úteis'}];
const now=Date.now();
test('product estimate survives route changes and refresh with normalized checkout data',()=>{
 const quote=JSON.parse(JSON.stringify(createShippingQuote(items,policy,'01001-000',options,now)));
 assert(validShippingQuote(quote,items,policy,'01001000',now));
 assert(validShippingQuote(quote,[{product_id:2,unit_price:107.9,quantity:1,product:{free_shipping:true}}],policy,undefined,now));
 assert.equal(selectedQuoteOption(quote).name,'Transportadora');
});
test('changed quantities, prices, destination, policies or expired quotes require recalculation',()=>{
 const quote=createShippingQuote(items,policy,'01001000',options,now);
 for(const modified of [[{...items[0],quantity:2}],[{...items[0],price:120}],[...items,{product_id:4,price:46.99,quantity:1}]])assert(!validShippingQuote(quote,modified,policy,undefined,now));
 assert(!validShippingQuote(quote,items,policy,'74976040',now));
 assert(!validShippingQuote(quote,items,{...policy,free_shipping_minimum:150},undefined,now));
 assert(!validShippingQuote(quote,items,{...policy,loaded:false},undefined,now));
 assert(!validShippingQuote(quote,items,policy,undefined,now+SHIPPING_QUOTE_MAX_AGE));
 assert(!validShippingQuote({...quote,options:[{name:'Bad',price:-1}]},items,policy,undefined,now));
});
test('category metadata uses editable copy, without overwriting the about page',()=>{
 assert.equal(routeMetadata('/produtos/cabelos',{cabelos_intro:'Linha capilar atual'}).description,'Linha capilar atual');
 assert.equal(routeMetadata('/produtos/skincare',{skincare_intro:'Rotina facial atual'}).description,'Rotina facial atual');
 assert.equal(routeMetadata('/sobre').title,'A Helô e o Grupo HRG | Helô Cosméticos');
 assert(!routeMetadata('/sobre').description.includes('frete'));
});
