import {test} from 'node:test';
import assert from 'node:assert/strict';
import {interpretarOS,sugerirVinculo,encontrarOSIgual} from '../importar-pdf-core.mjs';
function item(str,x,y){return {str,transform:[1,0,0,1,x,y]};}
const dados=[item('ORDEM DE SERVIÇO',30,800),item('CLIENTE',50,670),item('TELEFONE ANOTADO',380,669.2),item('Cliente sintético',50,642),item('11999999999',380,642),
 ...['TIPO','MARCA','MODELO','PLACA','KM'].map((s,i)=>item(s,50+i*100,600)),
 ...['Utilitário','Fiat','Veículo sintético','—','—'].map((s,i)=>item(s,50+i*100,585)),
 item('Realização: 14/12/2026',30,565),item('Peças e materiais',30,530),item('Filtro de teste 2 R$ 20,00 R$ 40,00',30,512),
 item('Serviços e mão de obra',30,495),item('Mão de obra 1 R$ 70,00 R$ 70,00',30,475),item('PAGAMENTO VIA PIX',30,450),item('R$ 110,00',435,448.4)];
const pdf=interpretarOS([dados],{placa:'ABC1D23',km:'193.741'});
test('importa campos PDF, quantidades e data sem misturar telefone anotado',()=>{
 assert.deepEqual([pdf.cliente,pdf.placa,pdf.km,pdf.data,pdf.soma],['Cliente sintético','ABC1D23','193741','2026-12-14',11000]);
 assert.equal(pdf.itens.length,2);assert.deepEqual(pdf.avisos,[]);
});
test('placa ou PDF ausentes não geram dados fictícios',()=>{
 assert.throws(()=>interpretarOS([dados]),/Não consegui ler/);assert.throws(()=>interpretarOS([[]]),/não tem texto/);
});
test('reusa cliente e marca divergência em vez de sobrescrever',()=>{
 const veics=[['v',{placa:'ABC1D23',clienteId:'cli'}]];
 assert.equal(sugerirVinculo(pdf,[['cli',{nome:'Cliente sintético'}]],veics).divergente,false);
 assert.equal(sugerirVinculo(pdf,[['cli',{nome:'Outro cliente'}]],veics).divergente,true);
});
test('detecta OS idêntica por data, placa e conjunto de itens',()=>{
 const o={data:'2026-12-14',veiculo:{placa:'ABC-1D23'},itens:{i01:pdf.itens[1],i00:pdf.itens[0]}};
 assert.equal(encontrarOSIgual(pdf,[['existente',o]])[0],'existente');
 assert.ok(!encontrarOSIgual(pdf,[['outra',{...o,data:'2026-12-15'}]]));
});
