import {qtdFiscal} from './nfe.mjs';
import {money,total,cents,etapas} from './core.mjs';
import {decisoesOrcamento,valoresOrdem} from './orcamento-core.mjs';
export const quadro=['Triagem','Orçamento','Orç. enviado','Aprovado','Em serviço','Pronto / Caixa','Entregue'];
const legacy={'Aberta':'Triagem','Em execução':'Em serviço','Concluída':'Pronto / Caixa','Aguardando peças':'Em serviço'};
export const fase=o=>quadro.includes(o.status)?o.status:legacy[o.status]??'Triagem';
export const statusOS=[...new Set([...quadro,...etapas])];
export const destinosPatio=Object.freeze([...quadro.slice(0,5),'Aguardando peças',...quadro.slice(5)]);
export function alterarStatusPatio(atual,esperado,destino,uid,tempo){
 if(!atual)throw Error('A OS não está mais disponível. Atualize o Pátio.');
 if(atual.status!==esperado)throw Error('Alguém já alterou a etapa desta OS. Confira o card atualizado antes de mover.');
 if(!destinosPatio.includes(destino)||!uid)throw Error('Escolha uma etapa válida.');
 if(destino===esperado)throw Error('A OS já está nesta etapa.');
 return {...atual,status:destino,updatedAt:tempo,updatedBy:uid};
}
const norm=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export const dataLocal=(date=new Date())=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(date);
export function buscarOrdens(entries,termo){
 const filtro=norm(termo.trim());if(!filtro)return entries;
 const compacto=filtro.replace(/[^a-z0-9]/g,'');
 return entries.filter(([id,r])=>norm([id,r.veiculo?.placa,r.veiculo?.marca,r.veiculo?.modelo,r.cliente?.nome,r.queixa].join(' ')).includes(filtro)||(compacto.length>=3&&norm(r.veiculo?.placa).replace(/[^a-z0-9]/g,'').includes(compacto)));
}
export function resumoCaixa(movimentos,inicio,fim){
 const linhas=movimentos.filter(([,e])=>e.data>=inicio&&e.data<=fim);
 let entrada=0,saida=0;
 for(const [,e] of linhas){if(e.tipo==='recebimento')entrada+=e.centavos;if(e.tipo==='despesa')saida+=e.centavos;}
 return {linhas,entrada,saida,saldo:entrada-saida};
}
export function itensDaGrade(linhas){
 if(!linhas.length||linhas.length>60)throw Error('Adicione de 1 a 60 itens.');
 const usados=new Set();
 for(const {id} of linhas){
  if(id===undefined||id==='')continue;
  if(!/^i[0-5][0-9]$/.test(id)||usados.has(id))throw Error('Identificador de item inválido ou repetido.');
  usados.add(id);
 }
 const livres=Array.from({length:60},(_,i)=>'i'+String(i).padStart(2,'0')).filter(id=>!usados.has(id));
 return Object.fromEntries(linhas.map(({id,tipo,desc,qtd,valor,nf,decisao},i)=>{
   const texto=String(desc??'').trim();
   if(!['P','S'].includes(tipo)||!texto||texto.length>120||qtdFiscal(qtd)===null)throw Error('Confira descrição e quantidade do item '+(i+1)+'.');
   if(decisao&&!Object.hasOwn(decisoesOrcamento,decisao))throw Error('Confira a decisão do item '+(i+1)+'.');
   return [id||livres.shift(),{tipo,desc:texto,qtd:qtdFiscal(qtd)/10000,centavos:cents(valor),...(nf?{nf}:{}),...(decisao?{decisao}:{})}];
 }));
}
export function responderOficina(pergunta,{ordens,movimentos,hoje,financeiroDisponivel,ordensDisponiveis}){
 const q=norm(pergunta);
 if(/receb|caixa|despes|pagament|saldo|gasto|fatur/.test(q)){
  if(!financeiroDisponivel)return 'O caixa não está disponível para este acesso ou ainda não carregou.';
  if(!/hoje|este mes|nesse mes|deste mes|no mes atual/.test(q))return 'Para consultar o caixa, informe “hoje” ou “este mês”.';
  const inicio=/hoje/.test(q)?hoje:hoje.slice(0,7)+'-01';
  const r=resumoCaixa(movimentos,inicio,hoje);
  if(!r.linhas.length)return 'Nenhum lançamento registrado nesse período. Não há recebimento confirmado para informar.';
  return 'De '+inicio.split('-').reverse().join('/')+' a '+hoje.split('-').reverse().join('/')+': '+money(r.entrada)+' recebidos, '+money(r.saida)+' em despesas e '+money(r.saldo)+' de saldo no caixa. Fonte: '+r.linhas.length+' lançamentos no Realtime Database.';
 }
 if(!ordensDisponiveis)return 'As ordens ainda não carregaram ou estão indisponíveis.';
 const placa=pergunta.toUpperCase().match(/\b[A-Z]{3}[ -]?[0-9][A-Z0-9][0-9]{2}\b/)?.[0];
 if(placa){
  const encontradas=buscarOrdens(ordens,placa);
  if(!encontradas.length)return 'Não encontrei essa placa nas OS recentes carregadas.';
  return encontradas.slice(0,5).map(([id,o])=>o.veiculo.placa+' · '+o.status+' · '+o.data.split('-').reverse().join('/')+' · '+money(total(o.itens))+' de orçamento · OS '+id).join('\n');
 }
 if(/(?:aguard|esper).{0,25}peca|peca.{0,25}(?:aguard|esper)/.test(q)){
  const espera=ordens.filter(([,r])=>r.status==='Aguardando peças');
  if(!espera.length)return 'Nenhuma OS recente carregada está marcada como aguardando peças.';
  return espera.slice(0,12).map(([id,o])=>o.veiculo.placa+' · '+o.cliente.nome+' · OS '+id).join('\n')+(espera.length>12?'\nMostrando 12 de '+espera.length+'.':'');
 }
 if(/quant[oa]s?|andamento|patio/.test(q)){
  const abertas=ordens.filter(([,r])=>fase(r)!=='Entregue');
  return abertas.length+' OS não entregues nas ordens recentes carregadas. Não inclui registros fora desse recorte.';
 }
 return 'Ainda não tenho uma consulta confiável para isso. Posso consultar placa, OS aguardando peças ou os recebimentos e despesas de hoje e deste mês.';
}

export function deveBloquearEnterOS(evento, modulo) {
 const tag=evento.target?.tagName,tipo=String(evento.target?.type??'').toLowerCase();
 return modulo==='ordens'&&evento.key==='Enter'&&!evento.isComposing&&
  tag==='INPUT'&&!['submit','button','reset','image','file','checkbox','radio'].includes(tipo);
}
export function resumirPainelOficina({ordens=[],estoque,recebiveis,hoje}) {
 const mes=hoje.slice(0,7),emPatio=ordens.filter(([,o])=>fase(o)!=='Entregue').length;
 const faturamento=ordens.reduce((s,[,o])=>
  String(o.data??'').startsWith(mes)&&['Pronto / Caixa','Entregue'].includes(fase(o))?s+valoresOrdem(o).cobravel:s,0);
 const pecas=estoque?.map(([,p])=>p).filter(p=>Number.isFinite(p.minimo)&&p.minimo>=0);
 const criticas=pecas?.length?pecas.filter(p=>Number(p.saldo)<p.minimo).length:null;
 let vencidas=null;
 if(recebiveis){
  vencidas=0;
  for(const [,plano] of recebiveis)for(const p of Object.values(plano.parcelas??{})){
   const venc=p.vencimento??p.venc;
   const valor=p.centavos??p.valorCentavos;
   const pago=Object.values(p.pagamentos??{}).reduce((a,x)=>a+(x.estornado?0:Number(x.centavos)||0),0);
   if(typeof venc==='string'&&venc<hoje&&Number.isSafeInteger(valor)&&valor>pago&&!['Cancelado','cancelado'].includes(p.status))vencidas++;
  }
 }
 return {emPatio,faturamento,criticas,vencidas};
}

export function etapaVizinhaPatio(status,direcao){
 if(direcao!==-1&&direcao!==1)return null;
 const normal=quadro.includes(status)?status:legacy[status];
 const i=quadro.indexOf(normal);
 return i<0?null:quadro[i+direcao]??null;
}
