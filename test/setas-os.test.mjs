import test from 'node:test';
import assert from 'node:assert/strict';
import {etapaVizinhaPatio,quadro} from '../desk-core.mjs';
test('setas só permitem a coluna imediatamente ao lado, sem circular ou pular etapa',()=>{
 quadro.forEach((status,i)=>{
  assert.equal(etapaVizinhaPatio(status,-1),quadro[i-1]??null);
  assert.equal(etapaVizinhaPatio(status,1),quadro[i+1]??null);
 });
 assert.equal(etapaVizinhaPatio('Aberta',1),'Orçamento');
 assert.equal(etapaVizinhaPatio('Aguardando peças',1),'Pronto / Caixa');
 assert.equal(etapaVizinhaPatio('Triagem',2),null);
 assert.equal(etapaVizinhaPatio('Desconhecida',1),null);
});
