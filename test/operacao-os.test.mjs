import {test} from 'node:test';
import assert from 'node:assert/strict';
import {salvarOperacaoOS,conferirEtapaFicha,origemRetornoOS} from '../operacao-os.mjs';
test('preserva criação e mecânico; entrega requer retirada, reabrir limpa retirada ativa',()=>{
 const inicial=salvarOperacaoOS(null,{status:'Triagem',mecanico:' Luiz '},1);
 assert.equal(inicial.criadaEm,1);assert.equal(inicial.mecanico,'Luiz');
 assert.throws(()=>salvarOperacaoOS(inicial,{status:'Entregue'},2),/retirou/);
 const entregue=salvarOperacaoOS(inicial,{status:'Entregue',retiradoPor:'Cliente fictício'},2);
 assert.equal(entregue.entregueEm,2);assert.equal(entregue.retiradoPor,'Cliente fictício');
 const salvaDenovo=salvarOperacaoOS(entregue,{status:'Entregue'},3);
 assert.equal(salvaDenovo.entregueEm,2);assert.equal(salvaDenovo.criadaEm,1);
 const reaberta=salvarOperacaoOS(entregue,{status:'Em serviço'},4);
 assert.equal(reaberta.retiradoPor,'');assert.equal(reaberta.entregueEm,null);
});
test('ficha antiga não regride etapa confirmada no Pátio',()=>{
 assert.equal(conferirEtapaFicha({status:'Em serviço'},'Triagem','Triagem'),'Em serviço');
 assert.throws(()=>conferirEtapaFicha({status:'Em serviço'},'Triagem','Orçamento'),/Outra pessoa/);
});
test('garantia cria vínculo explícito e não altera nem troca o veículo da OS original',()=>{
 const original=Object.freeze({veiculoId:'VEICULO-A',status:'Entregue'});
 assert.deepEqual(origemRetornoOS('os-original','garantia',original,'VEICULO-A'),{origemOS:'os-original',tipoRetorno:'garantia'});
 assert.throws(()=>origemRetornoOS('os-original','garantia',original,'VEICULO-B'),/mesmo veículo/);
 assert.equal(original.status,'Entregue');
});
