import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {dadosAgenda,atualizaAgenda,conversaoAgenda} from '../agenda-core.mjs';
const aud={updatedAt:1234,updatedBy:'gestor'};
const v={veiculoId:'CAR1',data:'2026-12-16',hora:'08:30',motivo:'Revisão'};
const novo=()=>atualizaAgenda(null,null,'novo',v,aud);
test('agenda valida data real, horário e motivo e não exige dados duplicados do cliente',()=>{
 assert.deepEqual(dadosAgenda(v),v);
 for(const entrada of [{data:'2026-02-30'},{hora:'24:10'},{veiculoId:'../v'},{motivo:' '}])assert.throws(()=>dadosAgenda({...v,...entrada}));
});
test('remarca, registra falta e cancela mantendo o agendamento no mesmo ID e impedindo revisão vencida',()=>{
 const a=novo(),remarcado=atualizaAgenda(a,1,'remarcar',{...v,hora:'09:00'},aud);
 assert.equal(remarcado.rev,2);assert.equal(remarcado.hora,'09:00');
 assert.equal(atualizaAgenda(remarcado,2,'falta',{},aud).status,'Falta');
 assert.equal(atualizaAgenda(remarcado,2,'cancelar',{},aud).status,'Cancelado');
 assert.throws(()=>atualizaAgenda(remarcado,1,'cancelar',{},aud),/mudou/);
 assert.throws(()=>atualizaAgenda(atualizaAgenda(remarcado,2,'falta',{},aud),3,'remarcar',v,aud),/mudou/);
});
test('abrir/cancelar OS não gera gravação; conversão prepara ambos os registros sem mutar agenda original',()=>{
 const inicio=novo();const pendente={...inicio};const ordem={veiculoId:'CAR1',itens:{i00:{centavos:10000}}};
 const abrir=conversaoAgenda('-LOCAL',inicio,1,ordem,aud);
 assert.deepEqual(inicio,pendente);
 assert.equal(abrir.ordemId,'ag--LOCAL');
 assert.equal(abrir.caminhos['ordens/ag--LOCAL'].agendaId,'-LOCAL');
 assert.equal(abrir.caminhos['agenda/-LOCAL'].ordemId,abrir.ordemId);
 assert.equal(abrir.caminhos['agenda/-LOCAL'].status,'Convertido');
 assert.equal(abrir.caminhos['agenda/-LOCAL'].rev,2);
 assert.throws(()=>conversaoAgenda('-LOCAL',abrir.caminhos['agenda/-LOCAL'],1,ordem,aud),/já convertido/);
 assert.throws(()=>conversaoAgenda('-LOCAL',inicio,1,{...ordem,veiculoId:'CAR2'},aud),/mesmo/);
});
test('gravação usa update em lote com leitura da agenda; cancelar a abertura não deleta agendamento',()=>{
 const source=readFileSync(new URL('../app.mjs',import.meta.url),'utf8');
 const fx=source.slice(source.indexOf('async function confirmarOSAgenda('),source.indexOf('async function write('));
 assert.match(fx,/sdk\.get\(ref\)/);assert.match(fx,/sdk\.update\(sdk\.ref\(db,'oficina'\),operacao\.caminhos\)/);
 assert.doesNotMatch(source.slice(source.indexOf('abrirOS:(id,a)=>'),source.indexOf('verOS:async id=>')),/(sdk\.|gravarAgenda\()/);
 const r=JSON.parse(readFileSync(new URL('../database.rules.json',import.meta.url),'utf8')).rules.oficina;
 assert.match(r.agenda.$id['.validate'],/data\.child\('rev'\)\.val\(\) \+ 1/);
 assert.match(r.agenda.$id['.validate'],/!root\.child\('oficina\/ordens'\)/);
 assert.match(r.ordens.$id.agendaId['.validate'],/newData\.parent\(\)\.parent\(\)\.parent\(\)\.child\('agenda'\)/);
 assert.match(r.agenda.$id['.write'],/newData\.exists\(\)/);
});
