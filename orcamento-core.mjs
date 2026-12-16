import {subtotalItem} from './nfe.mjs';
export const decisoesOrcamento=Object.freeze({pendente:'Pendente',aprovado:'Aprovado',recusado:'Recusado'});
const has=(o,k)=>Object.hasOwn(o??{},k);
const lista=os=>Object.entries(os?.itens??{}).map(([id,i])=>({...i,id}));
export const aprovacaoFormal=os=>Number(os?.versaoOrcamento)>0||lista(os).some(i=>has(i,'decisao'));
export function itensCobraveis(os){
 const formal=aprovacaoFormal(os);
 return lista(os).filter(i=>i.decisao==='aprovado'||(!formal&&!has(i,'decisao')));
}
export function valoresOrdem(os){
 const itens=lista(os), cobraveis=itensCobraveis(os);
 const soma=xs=>xs.reduce((acc,i)=>acc+subtotalItem(i),0);
 return {
  orcado:soma(itens),
  cobravel:soma(cobraveis),
  maoDeObra:soma(cobraveis.filter(i=>i.tipo==='S')),
  recusado:soma(itens.filter(i=>i.decisao==='recusado')),
  pendente:aprovacaoFormal(os)?soma(itens.filter(i=>!i.decisao||i.decisao==='pendente')):0
 };
}
const comparavel=i=>[i.tipo,i.desc,i.qtd,i.centavos,i.nf?.chave??'',i.nf?.item??0];
const iguais=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const dadosIguais=(a,b)=>iguais(comparavel(a),comparavel(b));
export function historicoOrcamento(raw){
 if(typeof raw!=='string')return [];
 return raw.trim().split('\n').filter(Boolean).map(l=>{try{return JSON.parse(l);}catch{return null;}}).filter(v=>v&&Number.isInteger(v.versao)&&Array.isArray(v.itens));
}
function registrar(versao,itens,{em,por},legado=false){
 return JSON.stringify({versao,em,por,itens:Object.entries(itens??{}).map(([id,i])=>({
  id,tipo:i.tipo,desc:i.desc,qtd:i.qtd,centavos:i.centavos,decisao:i.decisao??(legado?'legado':'pendente')
 }))})+'\n';
}
/** Mantém legado intacto até primeira decisão explícita; novas OS iniciam pendentes. */
export function salvarOrcamento(old,itens,auditoria){
 const atual=old?.itens??{};
 const entradas=Object.entries(itens);
 if(entradas.some(([,i])=>i.decisao!==undefined&&!has(decisoesOrcamento,i.decisao)))throw Error('Decisão de orçamento inválida.');
 const formal=!old||aprovacaoFormal(old)||entradas.some(([,i])=>has(i,'decisao'));
 if(!formal)return {itens};
 const prox=Object.fromEntries(entradas.map(([id,i])=>[id,{...i,decisao:i.decisao??'pendente'}]));
 for(const [id,anterior] of Object.entries(atual)){
  if(anterior.decisao!=='aprovado'&&anterior.decisao!=='recusado')continue;
  const proxima=prox[id];
  if(!proxima)throw Error('Marque “Pendente” e salve a revisão antes de remover um item já decidido.');
  if(!dadosIguais(anterior,proxima)&&proxima.decisao!=='pendente')throw Error('Preço, quantidade ou descrição mudaram. Marque o item “Pendente” antes de decidir novamente.');
 }
 const alterou=Object.keys(atual).length!==entradas.length||Object.entries(prox).some(([id,i])=>!atual[id]||atual[id].decisao!==i.decisao||!dadosIguais(atual[id],i));
 if(!alterou&&old?.versaoOrcamento)return {itens:prox,versaoOrcamento:old.versaoOrcamento,historicoOrcamento:old.historicoOrcamento,cobravelCentavos:valoresOrdem({itens:prox}).cobravel};
 let versao=Number(old?.versaoOrcamento)||0;
 let log=old?.historicoOrcamento??'';
 if(!versao&&old&&Object.keys(atual).length){
  log+=registrar(++versao,atual,{em:typeof old.updatedAt==='number'?new Date(old.updatedAt).toISOString():auditoria.em,por:old.updatedBy??auditoria.por},true);
 }
 log+=registrar(++versao,prox,auditoria);
 if(log.length>225000)throw Error('Histórico do orçamento atingiu o limite. Preserve o histórico antes de registrar outra revisão.');
 return {itens:prox,versaoOrcamento:versao,historicoOrcamento:log,cobravelCentavos:valoresOrdem({itens:prox}).cobravel};
}
