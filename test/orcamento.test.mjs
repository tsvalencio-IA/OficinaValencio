import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {itensDaGrade,resumirPainelOficina} from '../desk-core.mjs';
import {historicoOrcamento,itensCobraveis,salvarOrcamento,valoresOrdem} from '../orcamento-core.mjs';
const aud={em:'2026-12-15T21:00:00.000Z',por:'u_teste'};
const item=(tipo,desc,centavos,decisao)=>({tipo,desc,qtd:1,centavos,...(decisao?{decisao}:{})});
const dados={i00:item('S','Mão de obra',30000,'aprovado'),i01:item('P','Peça',10000,'aprovado'),i02:item('S','Serviço não aceito',8000,'recusado')};
test('total cobrável e comissão excluem recusado e comissão exclui peça',()=>{
 const os=salvarOrcamento(null,dados,aud);
 assert.deepEqual(valoresOrdem(os),{orcado:48000,cobravel:40000,maoDeObra:30000,recusado:8000,pendente:0});
 assert.equal(os.cobravelCentavos,40000);assert.equal(valoresOrdem(os).maoDeObra/2,15000);
 assert.deepEqual(itensCobraveis(os).map(i=>i.id),['i00','i01']);
 assert.equal(resumirPainelOficina({ordens:[['os',{...os,data:'2026-12-15',status:'Entregue'}]],hoje:'2026-12-15'}).faturamento,40000);
});
test('legado é mantido intacto até decisão explícita e preservado na primeira revisão',()=>{
 const old={itens:{i00:item('S','Mão de obra',30000),i01:item('P','Peça',10000),i02:item('S','Serviço',8000)}};
 assert.equal(valoresOrdem(old).cobravel,48000);
 assert.deepEqual(salvarOrcamento(old,old.itens,aud),old);
 const novo=salvarOrcamento(old,dados,aud);
 assert.equal(novo.versaoOrcamento,2);
 const [anterior,atual]=historicoOrcamento(novo.historicoOrcamento);
 assert.equal(anterior.itens[2].decisao,'legado');
 assert.equal(atual.itens[2].decisao,'recusado');
});
test('reabrir/salvar igual não gera outra versão; revisar mantém decisões e valores antigos',()=>{
 const old=salvarOrcamento(null,dados,aud);
 assert.deepEqual(salvarOrcamento(JSON.parse(JSON.stringify(old)),structuredClone(dados),aud),old);
 assert.throws(()=>salvarOrcamento(old,{...dados,i00:{...dados.i00,centavos:31000}},aud),/Pendente/);
 const novo=salvarOrcamento(old,{...dados,i00:{...dados.i00,centavos:31000,decisao:'pendente'}},aud);
 assert.equal(valoresOrdem(novo).cobravel,10000);
 assert.equal(novo.versaoOrcamento,2);
 assert.ok(novo.historicoOrcamento.startsWith(old.historicoOrcamento));
 assert.equal(historicoOrcamento(novo.historicoOrcamento)[0].itens[0].centavos,30000);
 assert.throws(()=>salvarOrcamento(old,{i00:dados.i00,i01:dados.i01},aud),/remover/);
});
test('linhas retêm identificadores estáveis e não recadastram aprovado depois de mover na grade',()=>{
 const fiscal={chave:'1'.repeat(44),item:1};
 const r=itensDaGrade([{id:'i02',tipo:'P',desc:'A',qtd:1,valor:'100,00',decisao:'recusado',nf:fiscal},
  {tipo:'S',desc:'B',qtd:1,valor:'300,00',decisao:'aprovado'}]);
 assert.deepEqual(Object.keys(r),['i02','i00']);assert.equal(r.i02.decisao,'recusado');assert.deepEqual(r.i02.nf,fiscal);
});
test('nova OS sem decisão não permite cobrar e regra registra congelamento do orçamento com cobrança',()=>{
 const os=salvarOrcamento(null,{i00:item('S','Por aprovar',30000)},aud);
 assert.equal(os.itens.i00.decisao,'pendente');assert.equal(os.cobravelCentavos,0);assert.equal(valoresOrdem(os).pendente,30000);
 const ordens=JSON.parse(readFileSync(new URL('../database.rules.json',import.meta.url))).rules.oficina.ordens.$id;
 assert.match(ordens['.validate'],/beginsWith/);assert.match(ordens['.validate'],/oficina\/recebiveis/);
 assert.match(ordens.itens.$linha.decisao['.validate'],/recusado/);
});
