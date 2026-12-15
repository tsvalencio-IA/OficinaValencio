import {test} from 'node:test';
import assert from 'node:assert/strict';
import {historicoLocal,pesquisaGeral,filtrarPatio,filtroRecebimento} from '../nav-core.mjs';
import {fase} from '../desk-core.mjs';
test('Voltar recupera OS e cotação abertas, sem ficar preso ao mesmo item',()=>{
 const h=historicoLocal(),ordem={key:'ordens',id:'os1',os:''},cot={key:'cotacoes',id:'',os:'os1'},est={key:'estoque',id:'',os:''};
 h.ir(ordem);h.ir(ordem);h.ir(cot);h.ir(est);
 assert.equal(h.voltar(),cot);assert.equal(h.voltar(),ordem);assert.equal(h.voltar().key,'patio');assert.equal(h.voltar(),null);
 h.ir(est);h.limpar();assert.equal(h.anterior(),null);
});
const clientes=[['c1',{nome:'João Dé',telefone:'(17) 99991-2345'}]],veiculos=[['v1',{placa:'ABC1D23',clienteId:'c1',marca:'Fiat',modelo:'Teste'}]],ordens=[['os1',{cliente:{nome:'João Dé'},veiculo:{placa:'ABC1D23'},data:'2026-12-14',status:'Triagem'}],['os2',{cliente:{nome:'Outro'},veiculo:{placa:'FGH2J34'},data:'2026-11-20',status:'Entregue'}]];
test('Pesquisa unificada responde por placa, acento e telefone com categoria',()=>{
 const db={clientes,veiculos,ordens};assert.deepEqual(pesquisaGeral(db,'ABC-1D23').map(x=>x.rota),['cadastro','veiculos','ordens']);
 assert.equal(pesquisaGeral(db,'joao de','clientes')[0].id,'c1');
 assert.equal(pesquisaGeral(db,'999912345','clientes')[0].id,'c1');
 assert.equal(pesquisaGeral(db,'Teste','veiculos')[0].id,'v1');
 assert.deepEqual(pesquisaGeral(db,'j'),[]);
});
test('filtros combinam etapa, intervalo e recebimento confirmado',()=>{
 const z={totalCentavos:1000,parcelas:{p1:{centavos:1000,vencimento:'2026-12-14',pagamentos:{x:{centavos:1000,pagoEm:'2026-12-14',creditoPrevisto:'2026-12-16'}}}}};
 assert.equal(filtroRecebimento(z,'2026-12-14'),'a-compensar');
 assert.equal(filtroRecebimento(null,'2026-12-14'),'sem');
 assert.deepEqual(filtrarPatio(ordens,{etapa:'Triagem',inicio:'2026-12-01',fim:'2026-12-15',recebimento:'a-compensar'},{os1:z},'2026-12-14',fase).map(([id])=>id),['os1']);
 assert.deepEqual(filtrarPatio(ordens,{inicio:'2026-12-01',recebimento:'creditado'},{os1:z},'2026-12-14',fase),[]);
});
