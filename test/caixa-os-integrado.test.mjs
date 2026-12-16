import test from 'node:test';
import assert from 'node:assert/strict';
import {baixar,creditar,criarPlano,planoResumo,receberImediato,reunirCaixaComCreditos} from '../recebiveis-core.mjs';
const hoje='2026-12-15',aud={updatedBy:'gestor-teste',updatedAt:123};
const os={cliente:{nome:'Cliente fictício'},veiculo:{placa:'ABC1D23'}};
const base={id:'os-a',os,totalCentavos:44000,maoDeObraCentavos:20000,responsavel:'Técnico fictício',centavos:22000,pagador:'Cliente fictício',pagoEm:hoje,hoje};
const totalCaixa=(p)=>reunirCaixaComCreditos([],[[p.ordemId,p]]).reduce((s,[,m])=>s+m.centavos,0);

test('pagamento misto da OS em uma parcela: R$220 dinheiro, depois R$220 Pix, sem duplicar e comissão só da mão de obra',()=>{
 const dinheiro={...base,forma:'dinheiro',eventId:'primeiro'},pix={...base,forma:'pix',eventId:'segundo'};
 const parcial=receberImediato(null,dinheiro,aud),r1=planoResumo(parcial,hoje);
 assert.deepEqual([r1.saldo,r1.creditado,r1.prevista,r1.comissao,totalCaixa(parcial)],[22000,22000,10000,5000,22000]);
 assert.deepEqual(receberImediato(parcial,dinheiro,aud),parcial);
 const final=receberImediato(parcial,pix,aud),r2=planoResumo(final,hoje);
 assert.deepEqual([r2.saldo,r2.creditado,r2.prevista,r2.comissao,totalCaixa(final)],[0,44000,10000,10000,44000]);
 assert.deepEqual(receberImediato(final,pix,aud),final);
 assert.deepEqual(reunirCaixaComCreditos([],[[final.ordemId,final]]).map(([,m])=>[m.ordemId,m.forma]),[['os-a','dinheiro'],['os-a','pix']]);
 assert.throws(()=>receberImediato(parcial,{...dinheiro,centavos:100},aud),/outro recebimento/);
 assert.throws(()=>receberImediato(final,{...pix,eventId:'dupla-submissao'},aud),/passa do saldo/);
 assert.throws(()=>receberImediato(parcial,{...pix,totalCentavos:48000},aud),/autorizado mudou/);
});

test('Pix não é declarado como crédito automático em plano parcelado',()=>{
 const p=criarPlano({id:'os-a',os,centavos:44000,quantidade:2,primeira:hoje,meio:'pix',responsavel:'',bps:0},aud);
 assert.throws(()=>receberImediato(p,{...base,forma:'pix',eventId:'pix'},aud),/outro plano/);
 const espera=baixar(p,'p01','pix',{...base,forma:'pix'},aud);
 assert.equal(totalCaixa(espera),0);
 assert.equal(totalCaixa(creditar(espera,'p01','pix',hoje,hoje,aud)),22000);
});

test('caixa mantém registros legados e não duplica crédito de OS já recebida manualmente',()=>{
 const p=receberImediato(null,{...base,forma:'dinheiro',eventId:'primeiro'},aud);
 const manual=[['legado',{ordemId:'os-a',tipo:'recebimento',centavos:22000}],['despesa',{ordemId:'os-a',tipo:'despesa',centavos:8800}]];
 assert.deepEqual(reunirCaixaComCreditos(manual,[['os-a',p]]),manual);
 assert.equal(reunirCaixaComCreditos(manual.slice(1),[['os-a',p]]).length,2);
});

test('cálculo antigo sem base registrada mantém a interpretação original',()=>{
 const p=criarPlano({id:'legado',os,centavos:20000,quantidade:1,primeira:hoje,meio:'boleto',responsavel:'Equipe',bps:2500},aud);
 assert.equal(planoResumo(p,hoje).prevista,5000);
 assert.equal(Object.hasOwn(p.comissao,'maoDeObraCentavos'),false);
});
