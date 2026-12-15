import test from 'node:test';
import assert from 'node:assert/strict';
import {deveBloquearEnterOS,resumirPainelOficina} from '../desk-core.mjs';
test('Enter no preço da OS não submete; Tab e botão de salvar seguem funcionando',()=>{
 const e={key:'Enter',target:{tagName:'INPUT',type:'text'}};
 assert.equal(deveBloquearEnterOS(e,'ordens'),true);
 assert.equal(deveBloquearEnterOS({...e,key:'Tab'},'ordens'),false);
 assert.equal(deveBloquearEnterOS({...e,target:{tagName:'BUTTON',type:'submit'}},'ordens'),false);
 assert.equal(deveBloquearEnterOS({...e,target:{tagName:'TEXTAREA'}},'ordens'),false);
 assert.equal(deveBloquearEnterOS(e,'cotacoes'),false);
 assert.equal(deveBloquearEnterOS({...e,isComposing:true},'ordens'),false);
});
test('dashboard conta OS, estoque com mínimo e títulos com saldo nas estruturas atuais',()=>{
 const item={tipo:'P',qtd:2,centavos:1250};
 const ordens=[['os-1',{status:'Entregue',data:'2026-12-02',itens:{i00:item}}],['os-2',{status:'Triagem',data:'2026-12-04',itens:{i00:item}}]];
 const estoque=[['p1',{saldo:1,minimo:2}],['p2',{saldo:0}]];
 const recebiveis=[['r1',{parcelas:{p1:{vencimento:'2026-12-10',centavos:1000,pagamentos:{a:{centavos:500}}},p2:{vencimento:'2026-12-09',centavos:1000,pagamentos:{a:{centavos:1000}}}}}]];
 assert.deepEqual(resumirPainelOficina({ordens,estoque,recebiveis,hoje:'2026-12-15'}),{emPatio:1,faturamento:2500,criticas:1,vencidas:1});
 assert.deepEqual(resumirPainelOficina({hoje:'2026-12-15'}),{emPatio:0,faturamento:0,criticas:null,vencidas:null});
});

import {confereFirebaseOficina} from '../core.mjs';
test('build e navegador rejeitam cruzamento entre o RTDB real e o de homologação',()=>{
 const cfg=(p)=>({projectId:p,apiKey:'ficticia',appId:'1:100:web:abcdef',authDomain:p+'.firebaseapp.com',databaseURL:'https://'+p+'-default-rtdb.firebaseio.com'});
 const prod=cfg('valencionardim'),qa=cfg('oficina-valencio-muse-qa');
 assert.equal(confereFirebaseOficina(prod).projectId,prod.projectId);
 assert.equal(confereFirebaseOficina(qa,'homologacao').projectId,qa.projectId);
 assert.throws(()=>confereFirebaseOficina(prod,'homologacao'),/ambiente declarado/);
 assert.throws(()=>confereFirebaseOficina(qa),/ambiente declarado/);
 assert.throws(()=>confereFirebaseOficina(qa,'desconhecido'),/ambiente declarado/);
});
