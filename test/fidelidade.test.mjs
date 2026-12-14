import {test} from 'node:test';
import assert from 'node:assert/strict';
import {qtdFiscal,subtotalItem,itemVinculado,chaveItem,lerNFe} from '../nfe.mjs';
import {buscaClientes} from '../cadastro-nfe.mjs';
import {parcelasMensais,criarPlano,baixar,creditar,planoResumo,previsao} from '../recebiveis-core.mjs';
import {itensDaGrade} from '../desk-core.mjs';
test('arredonda fração fiscal em centavos sem perder quantidade',()=>{
 assert.equal(qtdFiscal('0,1250'),1250);
 assert.equal(subtotalItem({qtd:1.125,centavos:1599}),1799);
 assert.equal(subtotalItem({qtd:.5,centavos:1}),1);
 assert.equal(qtdFiscal('1.12345'),null);
 const item=itemVinculado({chave:'1'.repeat(44),numero:'8',fornecedor:'Fornecedor teste'},{idx:2,descricao:'Óleo',referencia:'F123',unidade:'LT',qtd:1.125,custoTotal:1302,custoUnit:'11.5735'},1599);
 assert.equal(item.nf.custoXmlCentavos,1302);
 assert.equal(itensDaGrade([{tipo:'P',desc:item.desc,qtd:String(item.qtd),valor:'15,99',nf:item.nf}]).i00.nf.item,2);
 assert.equal(chaveItem(item),'1'.repeat(44)+':2');
});
test('parser recusa declaração DTD antes de processar XML',()=>{
 assert.throws(()=>lerNFe('<!DOCTYPE doc SYSTEM "file:///read"><doc/>',class {constructor(){assert.fail('parser não deve ser chamado')}}),/externa/);
});
test('pesquisa clientes por acento, telefone, documento e placa',()=>{
 const c=[['1',{nome:'João de Sá',telefone:'(17) 99999-0000'}],['2',{nome:'Empresa',documento:'123.456.789-00'}]],v=[['v1',{placa:'ABC1D23',clienteId:'2'}]];
 assert.equal(buscaClientes(c,v,'joao de sa')[0][0],'1');assert.equal(buscaClientes(c,v,'999990000')[0][0],'1');
 assert.equal(buscaClientes(c,v,'12345678900')[0][0],'2');assert.equal(buscaClientes(c,v,'ABC-1D23')[0][0],'2');
});
const os={cliente:{nome:'Cliente teste'},veiculo:{placa:'ABC1D23'}},j='2026-01-31',f='2026-02-28';
const plano=criarPlano({id:'os1',os,centavos:10001,quantidade:3,primeira:j,meio:'boleto',responsavel:'Funcionário teste',bps:1000},{});
test('parcela fecha exatamente e mês curto não muda o dia-base',()=>{
 const p=Object.values(parcelasMensais(10001,3,j,'boleto'));
 assert.deepEqual(p.map(x=>x.vencimento),[j,f,'2026-03-31']);assert.equal(p.reduce((a,x)=>a+x.centavos,0),10001);
});
test('pagador e previsão não compõem caixa até confirmação de crédito',()=>{
 const novo=baixar(plano,'p01','ev',{pagador:'Pessoa que pagou',centavos:1000,pagoEm:j,hoje:j,creditoPrevisto:f},{});
 assert.equal(planoResumo(novo,f).creditado,0);
 assert.equal(previsao({os1:novo},j).creditos[0].pagador,'Pessoa que pagou');
 assert.equal(planoResumo(novo,f).aCompensar,1000);
 const cred=creditar(novo,'p01','ev',f,f,{});
 assert.equal(planoResumo(cred,f).creditado,1000);assert.equal(planoResumo(cred,f).comissao,99);
 assert.throws(()=>creditar(cred,'p01','ev',f,f,{}),/já creditado/);
 assert.throws(()=>baixar(novo,'p01','ev2',{pagador:'X',centavos:9999,pagoEm:j,hoje:j},{}),/saldo/);
});
