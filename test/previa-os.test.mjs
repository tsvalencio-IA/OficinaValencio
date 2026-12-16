import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {money,total} from '../core.mjs';
import {subtotalItem} from '../nfe.mjs';
import {aprovacaoFormal,itensCobraveis,valoresOrdem} from '../orcamento-core.mjs';

test('Visualizar OS renderiza orçamento sem chamar impressão nem alterar registro',()=>{
 const src=readFileSync(new URL('../app.mjs',import.meta.url),'utf8');
 const funcoes=src.slice(src.indexOf('function renderDocumentoOS'),src.indexOf('function renderList'));
 const body={children:[]},porId={},textos=[];
 const nodes=(r,tag,value)=>{
  const e={tag,text:value,children:[],open:false,handlers:{},
   replaceChildren(){this.children=[];},setAttribute(){},
   addEventListener(k,fn){this.handlers[k]=fn;},showModal(){this.open=true;},
   close(){this.open=false;this.handlers.close?.();},focus(){}};
  Object.defineProperty(e,'id',{set(k){porId[k]=this;}});
  r.children.push(e);if(value!==undefined)textos.push(value);return e;
 };
 const actions=(r,txt,fn)=>{const e=nodes(r,'button',txt);e.acao=fn;return e;};
 const documento={body,title:'Oficina'};let impresso=0;
 const janela={print(){impresso++;}};
 const ctx=vm.createContext({document:documento,window:janela,$:id=>porId[id],add:nodes,actions,money,total,subtotalItem,placaAtualOS:o=>o.veiculo.placa,aprovacaoFormal,itensCobraveis,valoresOrdem});
 const os={data:'2026-12-15',status:'Orçamento',cliente:{nome:'Cliente fictício'},veiculo:{placa:'TST1A23'},versaoOrcamento:1,itens:{i:{tipo:'P',desc:'Relé',qtd:1,centavos:12000,decisao:'aprovado',nf:{fornecedor:'Interno',custoXmlCentavos:1370}},j:{tipo:'S',desc:'Item recusado de teste',qtd:1,centavos:55000,decisao:'recusado'}}};
 const anterior=JSON.stringify(os);ctx.os=os;
 vm.runInContext(funcoes+"\nvisualizarOS(os,'teste')",ctx);
 assert.equal(impresso,0);assert.equal(porId['previa-os'].open,true);
 assert.ok(textos.includes('Cliente fictício'));assert.ok(textos.includes('TST1A23'));assert.ok(textos.includes(money(12000)));
 assert.equal(textos.includes('Interno'),false);assert.equal(textos.includes('Item recusado de teste'),false);assert.equal(textos.includes(money(67000)),false);assert.equal(textos.includes(money(1370)),false);assert.equal(JSON.stringify(os),anterior);
 porId['previa-os'].children[0].children.find(el=>el.text==='Fechar').acao();
 assert.equal(porId['previa-os'].open,false);assert.equal(porId['previa-os'].children.length,0);
});
