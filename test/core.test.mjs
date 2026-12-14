import {test} from 'node:test';
import assert from 'node:assert/strict';
import {lerItens,total,cents,comparar,confereFirebase} from '../core.mjs';
test('OS soma peças e mão de obra sem ponto flutuante',()=>assert.equal(total(lerItens('P; Óleo; 3; 80,00\nP; Filtro; 1; 30\nS; Mecânica; 1; 50')),32000));
test('centavos e zero válidos; rejeita negativos e excesso de casas',()=>{assert.equal(cents('0,10'),10);assert.equal(cents('0'),0);assert.throws(()=>cents('-1'));assert.throws(()=>cents('1,115'));});
test('rejeita quantidade nula e linha incompleta',()=>{assert.throws(()=>lerItens('P; Óleo; 0; 30'));assert.throws(()=>lerItens('S; Mecânica; 1'));});
test('avulsa e kit separados; pendente não vira zero',()=>{
 const groups=comparar([{referencia:'A',centavos:12000},{referencia:'a',centavos:10500},{referencia:'A',centavos:-1},{referencia:'KIT',centavos:15000}]);
 assert.equal(groups.length,2);assert.deepEqual(groups[0].rows.map(x=>x.centavos),[10500,12000,-1]);
});
const cfg={projectId:'oficina-teste',apiKey:'exemplo',appId:'exemplo',authDomain:'oficina-teste.firebaseapp.com',databaseURL:'https://oficina-teste-default-rtdb.firebaseio.com'};
test('Faz correspondência exata entre projeto, login e banco',()=>assert.equal(confereFirebase(cfg),cfg));
test('aceita banco regional',()=>assert.doesNotThrow(()=>confereFirebase({...cfg,databaseURL:'https://oficina-teste-default-rtdb.europe-west1.firebasedatabase.app'})));
test('bloqueia host do legado, protocolo inseguro e domínio parecido',()=>{
 for(const databaseURL of ['https://oficina-antiga.firebaseio.com','http://oficina-teste-default-rtdb.firebaseio.com','https://oficina-teste-default-rtdb.firebaseio.com.exemplo.com','https://oficina-teste-default-rtdb.firebaseio.com/legado']) assert.throws(()=>confereFirebase({...cfg,databaseURL}));
});
