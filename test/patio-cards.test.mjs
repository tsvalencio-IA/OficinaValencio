import {test} from 'node:test';
import assert from 'node:assert/strict';
import {alterarStatusPatio,fase,destinosPatio} from '../desk-core.mjs';
const base={id:'os1',status:'Triagem',cliente:{nome:'Cliente teste'},veiculo:{placa:'ABC1D23'},itens:{i00:{tipo:'P',desc:'Filtro',qtd:2,centavos:1050}},updatedBy:'autor',updatedAt:10};
test('mover pelo card altera só etapa e autoria da atualização',()=>{
 const x=alterarStatusPatio(base,'Triagem','Em serviço','operador',20);
 assert.deepEqual(x,{...base,status:'Em serviço',updatedBy:'operador',updatedAt:20});
 assert.equal(base.status,'Triagem');assert.equal(x.itens,base.itens);
 assert.equal(fase(x),'Em serviço');
});
test('mudança concorrente de etapa não é sobrescrita',()=>{
 assert.throws(()=>alterarStatusPatio({...base,status:'Orçamento'},'Triagem','Entregue','x',20),/já alterou/);
});
test('não move OS ausente, etapa igual, etapa inexistente ou sem usuário',()=>{
 assert.throws(()=>alterarStatusPatio(null,'Triagem','Entregue','x',20),/não está mais/);
 assert.throws(()=>alterarStatusPatio(base,'Triagem','Triagem','x',20),/já está/);
 assert.throws(()=>alterarStatusPatio(base,'Triagem','Paga','x',20),/válida/);
 assert.throws(()=>alterarStatusPatio(base,'Triagem','Entregue',null,20),/válida/);
 assert.ok(destinosPatio.includes('Aguardando peças'));
});
