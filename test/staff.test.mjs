import {test} from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {validaFuncionario,alteracaoEquipe,cadastrarEquipe,senhaDeAtivacao} from '../staff.mjs';
if(!globalThis.crypto)globalThis.crypto=webcrypto;
const pessoa={nome:' Pessoa Teste ',email:' EXEMPLO@EXAMPLE.COM ',funcao:'leitura'};
test('normaliza nome e e-mail e recusa papel administrativo',()=>{
 assert.deepEqual(validaFuncionario(pessoa),{nome:'Pessoa Teste',email:'exemplo@example.com',funcao:'leitura'});
 assert.throws(()=>validaFuncionario({...pessoa,funcao:'superadmin'}));
 assert.throws(()=>validaFuncionario({...pessoa,email:'invalid'}));
});
test('atualiza acesso e cadastro num pacote e não permite agir no próprio UID',()=>{
 const dados=validaFuncionario(pessoa);
 const result=alteracaoEquipe('colaborador',dados,'dono',123);
 assert.equal(result['acessos/colaborador'],'leitura');
 assert.equal(result['equipe/colaborador'].atualizadoPor,'dono');
 assert.throws(()=>alteracaoEquipe('dono',dados,'dono',123));
 assert.throws(()=>alteracaoEquipe('outro',{...dados,funcao:'superadmin'},'dono',123));
});
test('senha aleatória, não derivada de dados do funcionário',()=>{
 const a=senhaDeAtivacao(),b=senhaDeAtivacao();
 assert.match(a,/^Va!9[a-f0-9]{48}$/);
 assert.notEqual(a,b);
});
test('cadastro envia e-mail só depois de gravar o acesso',async()=>{
 let etapas=[];
 const r=await cadastrarEquipe(pessoa,{criar:async(e,p)=>{etapas.push('criar');assert.equal(e,'exemplo@example.com');assert.notEqual(p,e);return {uid:'colaborador'};},gravar:async()=>{etapas.push('gravar');},reverter:async()=>assert.fail(),convidar:async()=>{etapas.push('convidar');}});
 assert.deepEqual(etapas,['criar','gravar','convidar']);
 assert.equal(r.emailEnviado,true);
});
test('falha de autorização de gravação desfaz a nova conta e não envia e-mail',async()=>{
 let revertido=false;
 await assert.rejects(cadastrarEquipe(pessoa,{criar:async()=>({uid:'u'}),gravar:async()=>{throw Error('permissão');},reverter:async u=>{revertido=u.uid==='u';},convidar:async()=>assert.fail()}),/permissão/);
 assert.equal(revertido,true);
});
test('falha de e-mail mantém cadastro para reenvio',async()=>{
 const r=await cadastrarEquipe(pessoa,{criar:async()=>({uid:'u'}),gravar:async()=>{},reverter:async()=>assert.fail(),convidar:async()=>{throw Error('limite');}});
 assert.equal(r.emailEnviado,false);
});
test('regras declaram equipe privada e preservam a conta principal',()=>{
 const {rules}=JSON.parse(readFileSync(new URL('../database.rules.json',import.meta.url),'utf8'));
 assert.equal(rules['.read'],false);
 assert.equal(rules['.write'],false);
 assert.match(rules.equipe['.read'],/acessos.*superadmin/);
 assert.match(rules.acessos.$uid['.write'],/\$uid !== auth.uid && data.val\(\) !== 'superadmin'/);
 assert.doesNotMatch(rules.acessos.$uid['.write'],/newData.val\(\) === 'superadmin'/);
});
