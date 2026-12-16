import test from 'node:test';
import assert from 'node:assert/strict';
import {movimenta,estadoPecaOS,movimentaPecaOS,respostaPecas,pesquisarPecas,entradaXmlEstoque} from '../inventory.mjs';
const peca={referencia:'ABC-1',descricao:'Peça teste',saldo:1,movimentos:{compra:{tipo:'compra',data:'2026-12-15',quantidade:1,fornecedor:'Fornecedor teste',centavos:12000,autor:'g1',gravadoEm:1}}};
const os=(ordemId,placa='TST1A23')=>({ordemId,veiculoId:'carro-'+ordemId,placa,data:'2026-12-15',tipo:'aplicacao',id:estadoPecaOS(peca,ordemId).id,quantidade:1});
test('aplicação 1→0, segunda OS concurrente não remaneja a baixa e retry é idempotente',()=>{
 const d=os('a');
 const p=movimentaPecaOS(peca,d,'g1',2);
 assert.equal(p.saldo,0);assert.equal(peca.saldo,1);
 assert.equal(p.movimentos[d.id].ordemId,'a');
 assert.equal(p.movimentos[d.id].placa,'TST1A23');
 assert.equal(p.movimentos[d.id].autor,'g1');
 assert.equal(movimentaPecaOS(p,d,'outro',3),p);
 assert.throws(()=>movimentaPecaOS(p,{...d,quantidade:2},'outro',3),/outra sessão/);
 assert.throws(()=>movimentaPecaOS(p,os('b','TST1B23'),'outro',3),/Não há saldo suficiente/);
 assert.equal(Object.keys(p.movimentos).length,2);
 assert.equal(pesquisarPecas([['p',p]],'TST-1A23').length,1);
 assert.match(respostaPecas([['p',p]],'TST-1A23'),/OS #A/);
});
test('estorno devolve saldo uma vez, mantém histórico e permite nova aplicação com novo ID',()=>{
 const d=os('a'); const p=movimentaPecaOS(peca,d,'g1',2);
 const est={...d,tipo:'estorno',id:d.id+'_est',motivo:'Peça não instalada'};
 const s=movimentaPecaOS(p,est,'g2',3);
 assert.equal(s.saldo,1);assert.equal(s.movimentos[est.id].estornoDe,d.id);
 assert.equal(s.movimentos[d.id].autor,'g1');assert.equal(s.movimentos[est.id].autor,'g2');
 assert.equal(movimentaPecaOS(s,est,'g2',5),s);
 assert.equal(movimentaPecaOS(s,d,'g1',5),s);
 const nova={...d,id:estadoPecaOS(s,'a').id};
 assert.notEqual(nova.id,d.id);
 assert.equal(movimentaPecaOS(s,nova,'g3',6).saldo,0);
});
test('estorno de outra OS ou sem motivo não interfere no saldo',()=>{
 const d=os('a'); const p=movimentaPecaOS(peca,d,'g1',2);
 assert.throws(()=>movimentaPecaOS(p,{...d,tipo:'estorno',id:d.id+'_est'},'g1',3),/motivo/);
 assert.throws(()=>movimentaPecaOS(p,{...d,tipo:'estorno',id:'os_b_1_est',ordemId:'b',motivo:'Engano'},'g1',3),/Não há/);
 assert.equal(p.saldo,0);
});
test('registro de estoque originado por arquivo XML é idempotente por chave + linha',()=>{
 const nf={chave:'0'.repeat(44),numero:'990002',data:'2026-12-15',fornecedor:'Teste'};
 const item={referencia:'NF-2',descricao:'Fictício',qtd:1,idx:1,custoTotal:12000};
 const d=entradaXmlEstoque(nf,item);const first=movimenta(null,d,d.idMov,'g1',1);
 assert.equal(first.saldo,1);assert.deepEqual(first.movimentos[d.idMov].nf,{chave:nf.chave,numero:'990002',item:1});
 assert.equal(movimenta(first,d,d.idMov,'g2',2),first);
 const pend=entradaXmlEstoque(nf,{...item,custoTotal:9900});
 assert.throws(()=>movimenta(first,pend,pend.idMov,'g2',2),/dados diferentes/);
 assert.throws(()=>entradaXmlEstoque(nf,{...item,qtd:0.25}),/inteiras/);
 assert.match(respostaPecas([['p',first]],'990002'),/NF 990002/);
});
