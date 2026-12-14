import {test} from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {fase,dataLocal,buscarOrdens,itensDaGrade,resumoCaixa,responderOficina} from '../desk-core.mjs';
import {chavePeca,validaMov,movimenta,respostaPecas} from '../inventory.mjs';
if(!globalThis.crypto)globalThis.crypto=webcrypto;
const hoje='2026-12-14';
const os=[['OS-TESTE',{status:'Aguardando peças',veiculo:{placa:'ABC1D23',modelo:'Veículo fictício'},cliente:{nome:'Cliente fictício'},itens:{i00:{qtd:1,centavos:34000}},data:hoje}]];
const compra={tipo:'compra',referencia:' F123 ',descricao:'Filtro de teste',quantidade:'3',valor:'25,50',data:hoje,fornecedor:'Fornecedor Teste',cotacaoId:'COT1'};
test('conserva o status salvo e mostra as etapas do legado no pátio novo',()=>{assert.equal(fase(os[0][1]),'Em serviço');assert.equal(fase({status:'Aprovado'}),'Aprovado');});
test('busca placa com hífen e texto com acento',()=>{assert.equal(buscarOrdens(os,'abc-1d23').length,1);assert.equal(buscarOrdens(os,'veiculo').length,1);assert.equal(buscarOrdens(os,'12345').length,0);});
test('data civil respeita horário de São Paulo',()=>assert.equal(dataLocal(new Date('2026-12-15T01:00:00Z')),hoje));
test('grade mantém descrições com ponto e vírgula e calcula centavos',()=>{
 const linhas=itensDaGrade([{tipo:'P',desc:'Filtro; item X',qtd:'2',valor:'19,50'},{tipo:'S',desc:'Serviço',qtd:'1',valor:'10,01'}]);
 assert.equal(linhas.i00.desc,'Filtro; item X');assert.equal(linhas.i01.centavos,1001);
 assert.throws(()=>itensDaGrade([{tipo:'P',desc:'X',qtd:'0',valor:'10'}]));
});
test('recebimento, despesa e saldo não incluem orçamento ou outro período',()=>{
 const linhas=[['a',{tipo:'recebimento',data:hoje,centavos:30000}],['b',{tipo:'despesa',data:hoje,centavos:1500}],['c',{tipo:'recebimento',data:'2026-11-30',centavos:50000}]];
 const r=resumoCaixa(linhas,'2026-12-01',hoje);
 assert.equal(r.entrada,30000);assert.equal(r.saida,1500);assert.equal(r.saldo,28500);
 assert.doesNotMatch(responderOficina('quanto recebemos hoje',{ordens:os,movimentos:linhas,hoje,financeiroDisponivel:false,ordensDisponiveis:true}),/300/);
 assert.match(responderOficina('quanto recebemos hoje',{ordens:os,movimentos:linhas,hoje,financeiroDisponivel:true,ordensDisponiveis:true}),/30[0]/);
});
test('consulta placa mostra valor como orçamento, não como receita',()=>assert.match(responderOficina('ABC-1D23',{ordens:os,movimentos:[],hoje,ordensDisponiveis:true}),/orçamento.*OS-TESTE/));
test('chave de estoque é estável para a mesma referência normalizada',async()=>assert.equal(await chavePeca(' f123 '),await chavePeca('F123')));
test('compra vincula cotação, fornecedor e preço original',()=>{
 const r=movimenta(null,validaMov(compra),'m1','usr1',1234);
 assert.equal(r.saldo,3);assert.equal(r.movimentos.m1.fornecedor,'Fornecedor Teste');assert.equal(r.movimentos.m1.centavos,2550);assert.equal(r.movimentos.m1.cotacaoId,'COT1');
 assert.deepEqual(movimenta(r,validaMov(compra),'m1','usr1',1234),r);
 assert.match(respostaPecas([['p',r]],'Fornecedor Teste'),/25,50/);
});
test('aplicação registra veículo, altera saldo, veda estoque negativo',()=>{
 const p=movimenta(null,validaMov(compra),'m1','usr1',1234),m={...compra,tipo:'aplicacao',quantidade:2,veiculoId:'v1',placa:'ABC1D23'};
 assert.throws(()=>validaMov({...m,veiculoId:''}));
 const r=movimenta(p,validaMov(m),'m2','usr1',5678);
 assert.equal(r.saldo,1);assert.equal(r.movimentos.m2.veiculoId,'v1');assert.match(respostaPecas([['r',r]],'ABC-1D23'),/aplicação/);
 assert.throws(()=>movimenta(r,validaMov(m),'m3','usr1',6789),/saldo suficiente/);
});
test('declara caixa privado e sem alterações retroativas; estoque exige função',()=>{
 const {rules}=JSON.parse(readFileSync(new URL('../database.rules.json',import.meta.url),'utf8'));
 assert.equal(rules['.read'],false);assert.equal(rules['.write'],false);
 assert.match(rules.oficina.caixa['.read'],/superadmin/);assert.doesNotMatch(rules.oficina.caixa['.read'],/gestor|leitura/);
 assert.match(rules.oficina.caixa.$id['.write'],/!data.exists/);
 assert.match(rules.oficina.estoque.$id['.write'],/gestor/);
});
