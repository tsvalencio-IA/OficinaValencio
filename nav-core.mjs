import {buscaClientes,normaliza} from './cadastro-nfe.mjs';
import {buscarOrdens,dataLocal} from './desk-core.mjs';
import {parcelaResumo,planoResumo} from './recebiveis-core.mjs';
export function historicoLocal(inicio={key:'patio',id:'',os:''}){
 let pos=inicio,pilha=[];
 const iguais=(a,b)=>a.key===b.key&&a.id===b.id&&a.os===b.os;
 return {
  ir(dest){if(!iguais(pos,dest)){pilha=[...pilha.slice(-39),pos];pos=dest;}return pos;},
  trocar(dest){pos=dest;return pos;},
  voltar(){if(!pilha.length)return null;pos=pilha.pop();return pos;},
  anterior(){return pilha.at(-1)??null;},
  limpar(){pilha=[];pos=inicio;},
 };
}
const compact=s=>normaliza(s).replace(/[^a-z0-9]/g,'');
export function pesquisaGeral({clientes,veiculos,ordens},entrada,tipo='todos'){
 const termo=normaliza(entrada);if(termo.length<2)return [];
 const parte=compact(termo), cdict=new Map(clientes);
 const out=[];
 if(tipo==='todos'||tipo==='clientes'){
  for(const [id,x] of buscaClientes(clientes,veiculos,termo))out.push({rota:'cadastro',id,grupo:'Cliente',nome:x.nome,sec:x.telefone??''});
 }
 if(tipo==='todos'||tipo==='veiculos'){
  for(const [id,x] of veiculos){
   const cliente=cdict.get(x.clienteId)?.nome??'';
   if(![x.marca,x.modelo,x.placa,cliente].some(v=>normaliza(v).includes(termo))&&!(parte.length>=2&&compact(x.placa).includes(parte)))continue;
   out.push({rota:'veiculos',id,grupo:'Veículo',nome:x.placa+' · '+[x.marca,x.modelo].filter(Boolean).join(' '),sec:cliente});
  }
 }
 if(tipo==='todos'||tipo==='ordens'){
  for(const [id,x] of buscarOrdens(ordens,termo))out.push({rota:'ordens',id,grupo:'OS',nome:x.veiculo?.placa+' · '+(x.cliente?.nome??''),sec:[x.status,x.data?.split('-').reverse().join('/')].filter(Boolean).join(' · ')});
 }
 return out;
}
export function filtroRecebimento(plano,hoje=dataLocal()){
 if(!plano)return 'sem';
 const r=planoResumo(plano,hoje);
 if(r.saldo===0)return r.aCompensar>0?'a-compensar':'creditado';
 if(Object.values(plano.parcelas??{}).some(p=>parcelaResumo(p,hoje).atrasado))return 'vencido';
 return r.pago>0?'parcial':'aberto';
}
export function filtrarPatio(ordens,{termo='',etapa='',inicio='',fim='',recebimento=''}={},planos={},hoje=dataLocal(),etapaDe){
 return buscarOrdens(ordens,termo).filter(([id,o])=>(!etapa||etapaDe(o)===etapa)&&(!inicio||o.data>=inicio)&&(!fim||o.data<=fim)&&(!recebimento||filtroRecebimento(planos[id],hoje)===recebimento));
}
