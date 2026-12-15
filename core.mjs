import {subtotalItem} from './nfe.mjs';
export const etapas=['Aberta','Em execução','Aguardando peças','Concluída','Entregue'];
export function cents(value){
 const s=String(value).trim().replace(',','.');
 if(!/^\d{1,7}(\.\d{1,2})?$/.test(s))throw Error('Informe um valor válido, com até duas casas decimais.');
 const [whole,fraction='']=s.split('.');
 return Number(whole)*100+Number(fraction.padEnd(2,'0'));
}
export const money=n=>(n/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
export function lerItens(text){
 const lines=String(text).split(/\r?\n/).filter(x=>x.trim());
 if(!lines.length||lines.length>60)throw Error('Informe de 1 a 60 itens.');
 return Object.fromEntries(lines.map((l,i)=>{
  const [tipo,desc,qtd,valor,...extra]=l.split(';').map(x=>x.trim());
  if(extra.length||!['P','S'].includes(tipo?.toUpperCase())||!desc||desc.length>120||!/^[1-9]\d{0,2}$/.test(qtd??''))throw Error('Linha '+(i+1)+': use P ou S; descrição; quantidade; valor.');
  return ['i'+String(i).padStart(2,'0'),{tipo:tipo.toUpperCase(),desc,qtd:+qtd,centavos:cents(valor)}];
 }));
}
export const total=itens=>Object.values(itens??{}).reduce((sum,i)=>sum+subtotalItem(i),0);
export function comparar(registros){
 const grupos=new Map();
 for (const r of registros){
  const k=r.referencia.trim().toUpperCase();
  if(!grupos.has(k))grupos.set(k,[]);
  grupos.get(k).push(r);
 }
 return [...grupos].map(([referencia,rows])=>({referencia,rows:rows.sort((a,b)=>(a.centavos<0?Infinity:a.centavos)-(b.centavos<0?Infinity:b.centavos))}));
}
export function confereFirebase(f){
 if(!f||typeof f.apiKey!=='string'||!f.apiKey||!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(f.projectId??'')||f.authDomain!==f.projectId+'.firebaseapp.com'||!f.appId)throw Error('Configure o projeto próprio da oficina.');
 let u;try{u=new URL(f.databaseURL)}catch{throw Error('URL do Realtime Database inválida.')}
 const escaped=f.projectId.replace(/[.*+?^\x24{}()|[\]\\]/g,'\\$&');
 const host=new RegExp('^'+escaped+'(?:-default-rtdb)?\\.(?:firebaseio\\.com|(?:[a-z0-9-]+\\.)?firebasedatabase\\.app)$');
 if(u.protocol!=='https:'||!host.test(u.hostname)||u.pathname!=='/'||u.search||u.hash||u.username||u.password||u.port)throw Error('O Realtime Database deve pertencer ao projeto próprio da oficina.');
 return f;
}

const projetosOficina=Object.freeze({
 producao:'valencionardim',
 homologacao:'oficina-valencio-muse-qa'
});
export function confereFirebaseOficina(config,modo='producao'){
 const verificada=confereFirebase(config);
 if(!Object.hasOwn(projetosOficina,modo)||verificada.projectId!==projetosOficina[modo]){
  throw Error('O Firebase não pertence ao ambiente declarado da Oficina Valêncio.');
 }
 return verificada;
}
