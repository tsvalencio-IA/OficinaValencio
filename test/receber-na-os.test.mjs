import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
test('recebimento direto usa só a OS salva e rejeita outra OS ou modal fechado',async()=>{
 const app=readFileSync(new URL('../app.mjs',import.meta.url),'utf8');
 const code=app.slice(app.indexOf('function fecharRecebimentoOS'),app.indexOf('function renderList'));
 const nodes={}, chamadas=[], a={id:'a'},b={id:'b'};
 let api;
 const ctx=vm.createContext({
  document:{body:{}}, $(s){return nodes[s];}, atualizaRecebimentoOS:null, demo:false,
  role:'superadmin',active:'ordens',editing:'a',editorAlterado:false,
  ds:{ordens:{a,b},recebiveis:{a:{},b:{}},caixa:{}},notice(){},
  add(){const el={open:false,set id(v){nodes[v]=this;},setAttribute(){},addEventListener(){},replaceChildren(){},showModal(){this.open=true;},close(){this.open=false;}};return el;},
  actions(){return {focus(){}};},
  montarRecebiveis(_sec,v){api=v;return ()=>{};},
  async gravarRecebivel(id){chamadas.push(id);}
 });
 vm.runInContext(code+"\nabrirRecebimentoOS('a');",ctx);
 assert.equal(api.ordens().length,1);assert.equal(api.ordens()[0][0],'a');
 assert.equal(api.planos().length,1);assert.equal(api.planos()[0][0],'a');
 assert.throws(()=>api.mudar('b',()=>{}),/Selecione novamente/);
 await api.mudar('a',()=>{});
 vm.runInContext("fecharRecebimentoOS();",ctx);
 assert.throws(()=>api.mudar('a',()=>{}),/Selecione novamente/);
 assert.deepEqual(chamadas,['a']);
});
