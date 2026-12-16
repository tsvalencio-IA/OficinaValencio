export const estadosEntrada=Object.freeze(['Não conferido','OK','Atenção','Crítico']);
export const itensEntrada=Object.freeze({
 carroceria:'Carroceria / carenagem', pneus:'Pneus / rodas', painel:'Painel / instrumentos', documentos:'Documentos / acessórios'
});
export const maxFotoEntrada=160000;
const jpg=/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/;

export function placaCanonica(valor){
 const p=String(valor??'').toUpperCase().replace(/[\s-]/g,'');
 return /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(p)?p:'';
}
export function variantesPlaca(valor){
 const p=placaCanonica(valor);
 if(!p)throw Error('Informe a placa completa, com ou sem hífen (ex.: ABC-1D23).');
 return [p,p.slice(0,3)+'-'+p.slice(3)];
}
export function fotoEntradaValida(valor){
 return typeof valor==='string'&&valor.length<=maxFotoEntrada&&jpg.test(valor);
}
export function registroEntrada(dados,{ordemId,placa,uid,email,tempo}){
 const p=placaCanonica(placa);
 if(!p||!/^[-_A-Za-z0-9]{1,128}$/.test(ordemId??'')||!uid)
  throw Error('Abra uma OS salva com placa válida antes de registrar a entrada.');
 const itens=Object.fromEntries(Object.keys(itensEntrada).map(k=>[k,dados[k]||estadosEntrada[0]]));
 const valores=Object.values(itens);
 if(valores.some(v=>!estadosEntrada.includes(v)))throw Error('Confira a condição de cada item do checklist.');
 if(valores.every(v=>v===estadosEntrada[0]))throw Error('Confira pelo menos um item do checklist.');
 const observacao=String(dados.observacao??'').trim();
 if(observacao.length>1200)throw Error('Descreva a entrada em até 1.200 caracteres.');
 if(valores.some(v=>v==='Atenção'||v==='Crítico')&&!observacao)throw Error('Descreva a avaria ou o item que precisa de atenção.');
 if(dados.foto&&!fotoEntradaValida(dados.foto))throw Error('A foto preparada não está em JPEG ou está acima do limite.');
 return {tipo:'entrada',ordemId,placa:p,itens,observacao,autorUid:uid,autorEmail:String(email??'').slice(0,254),criadoEm:tempo,...(dados.foto?{foto:dados.foto}:{})};
}
export function unirResultados(grupos,{data='data',max=50}={}){
 return [...new Map(grupos.flat()).entries()].sort(([idA,a],[idB,b])=>{
  if(a[data]!==b[data]){
   if(typeof a[data]==='number'&&typeof b[data]==='number')return b[data]-a[data];
   return String(b[data]??'').localeCompare(String(a[data]??''));
  }
  return idB.localeCompare(idA);
 }).slice(0,max);
}
