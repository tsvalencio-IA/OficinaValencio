import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {placaCanonica,variantesPlaca,registroEntrada,fotoEntradaValida} from '../recepcao-core.mjs';
import {criarStoreRecepcao} from '../recepcao-store.mjs';

test('normaliza placa antiga e Mercosul com ou sem hífen e não aceita placa incompleta',()=>{
 for(const p of ['abc-1234','ABC1234',' abc 1234 '])assert.equal(placaCanonica(p),'ABC1234');
 assert.deepEqual(variantesPlaca('aBc-1D23'),['ABC1D23','ABC-1D23']);
 for(const p of ['123','ABC_1234','ABC@1234','ABC-12'])assert.equal(placaCanonica(p),'');
});
test('checklist valida condição, justificativa e JPEG; autor e horário nunca vêm de campos do formulário',()=>{
 const contexto={ordemId:'os1',placa:'ABC1D23',uid:'gestor',email:'gestor@example.test',tempo:123};
 assert.throws(()=>registroEntrada({},contexto),/pelo menos/);
 assert.throws(()=>registroEntrada({carroceria:'Crítico'},contexto),/avaria/);
 assert.throws(()=>registroEntrada({carroceria:'OK',foto:'https://example.test/foto'},contexto),/JPEG/);
 assert.equal(fotoEntradaValida('data:image/jpeg;base64,'+'A'.repeat(160000)),false);
 const r=registroEntrada({carroceria:'Atenção',observacao:' risco ',autorUid:'falso',criadoEm:0,foto:'data:image/jpeg;base64,AAAA'},contexto);
 assert.equal(r.observacao,'risco');
 assert.equal(r.itens.pneus,'Não conferido');
 assert.equal(r.autorUid,'gestor');
 assert.equal(r.criadoEm,123);
});

function cenario({podeEditar=true}={}){
 const db={
  'oficina/ordens':{os1:{veiculo:{placa:'ABC-1D23'},veiculoId:'v1',clienteId:'c1',data:'2014-01-02',status:'Triagem'},antiga:{veiculo:{placa:'ABC-1234'},veiculoId:'v3',data:'2013-01-02'},os2:{veiculo:{placa:'ABC1D23'},veiculoId:'v1',clienteId:'c1',data:'2026-01-02',status:'Entregue'}},
  'oficina/veiculos':{v1:{placa:'GHI3E45',clienteId:'c1'},v3:{placa:'ABC1234',clienteId:'c2'}},
  'oficina/recepcao':{prova:{ordemId:'os2',placa:'ABC1D23',criadoEm:1}}
 };
 let signed=true;
 const log=[];
 const sdk={
  ref:(_,path)=>({path}),query:(ref,...parts)=>({...ref,...Object.fromEntries(parts)}),
  orderByChild:campo=>['campo',campo],equalTo:valor=>['valor',valor],limitToLast:limite=>['limite',limite],
  get:async ref=>{
   log.push(['get',ref]);
   const dir=ref.path.split('/').slice(0,2).join('/');
   const id=ref.path.split('/')[2];
   if(id)return {val:()=>db[dir]?.[id]??null};
   return {val:()=>Object.fromEntries(Object.entries(db[dir]??{}).filter(([,d])=>ref.campo.split('/').reduce((a,k)=>a?.[k],d)===ref.valor).slice(-ref.limite))};
  },
  push:ref=>({...ref,key:'nova-prova',path:ref.path+'/nova-prova'}),
  set:async(ref,d)=>{log.push(['set',ref,d]);const [a,b,id]=ref.path.split('/');db[a+'/'+b][id]=d;},
  serverTimestamp:()=>345
 };
 const api=criarStoreRecepcao({sdk,db,uid:'gestor',email:'gestor@example.test',podeEditar,conferirSessao:()=>{if(!signed)throw Error('sessão perdida');}});
 return {api,db,log,perderSessao(){signed=false;}};
}
test('consulta o RTDB por igualdade em vez de limitar histórico às 100 OS do Pátio; deduplica variantes',async()=>{
 const {api,db,log}=cenario();
 const r=await api.buscar('ABC-1D23',{veiculos:[]});
 assert.deepEqual(r.ordens.map(([id])=>id),['os2','os1']);
 assert.deepEqual(r.provas.map(([id])=>id),['prova']);
 const corrigida=await api.buscar('GHI-3E45',{veiculos:Object.entries(db['oficina/veiculos'])});
 assert.deepEqual(corrigida.ordens.map(([id])=>id),['os2','os1']);
 assert.deepEqual((await api.porOrdem('os2')).map(([id])=>id),['prova']);
 assert.ok(log.every(([,q])=>q.limite&&q.limite<=50));
});
test('o checklist grava novo documento com os dados do veículo da OS atual e não altera a OS',async()=>{
 const {api,db,log}=cenario();
 const antes=structuredClone(db['oficina/ordens']);
 await api.gravar('os2',{carroceria:'Atenção',observacao:'risco',foto:'data:image/jpeg;base64,AAAA'});
 assert.deepEqual(db['oficina/ordens'],antes);
 assert.deepEqual(log.filter(([op])=>op==='set').map(([,r])=>r.path),['oficina/recepcao/nova-prova']);
 const p=db['oficina/recepcao']['nova-prova'];
 assert.deepEqual([p.placa,p.ordemId,p.criadoEm,p.autorEmail],['GHI3E45','os2',345,'gestor@example.test']);
});
test('acesso leitura pode consultar histórico da OS, mas não consulta nem grava evidências internas',async()=>{
 const {api,log}=cenario({podeEditar:false});
 const r=await api.buscar('ABC1D23');
 assert.equal(r.ordens.length,2);
 assert.equal(r.provas.length,0);
 await assert.rejects(api.porOrdem('os2'),/acesso/);
 await assert.rejects(api.gravar('os2',{carroceria:'OK'}),/acesso/);
 assert.ok(log.every(([,ref])=>!ref.path.includes('recepcao')));
});
test('sessão encerrada não consulta nem grava, e OS inexistente não recebe prova',async()=>{
 const f=cenario();
 await assert.rejects(f.api.gravar('nao-existe',{carroceria:'OK'}),/não está mais disponível/);
 f.perderSessao();
 await assert.rejects(f.api.buscar('ABC1D23'),/sessão perdida/);
 assert.ok(!f.log.some(([op])=>op==='set'));
});
test('o novo nó só aceita criação autenticada, não permissões abertas ou alteração de evidência',()=>{
 const o=JSON.parse(readFileSync(new URL('../database.rules.json',import.meta.url))).rules.oficina;
 assert.deepEqual(o.ordens['.indexOn'],['veiculo/placa','veiculoId']);
 assert.match(o.recepcao['.read'],/query.limitToLast <= 20/);
 assert.match(o.recepcao.$prova['.write'],/&& !data.exists\(\) && newData.exists\(\)/);
 assert.equal(o.recepcao.$prova.autorUid['.validate'],"newData.isString() && newData.val() === auth.uid");
 assert.match(o.recepcao.$prova.criadoEm['.validate'],/newData.val\(\) === now/);
});
