import {placaCanonica,registroEntrada,unirResultados,variantesPlaca} from './recepcao-core.mjs';
const limiteOrdens=50,limiteProvas=20;
const entries=v=>Object.entries(v??{});

export function criarStoreRecepcao({sdk,db,uid,email,podeEditar,conferirSessao}){
 async function consulta(base,campo,valor,limite){
  conferirSessao();
  const snap=await sdk.get(sdk.query(sdk.ref(db,base),sdk.orderByChild(campo),sdk.equalTo(valor),sdk.limitToLast(limite)));
  conferirSessao();
  return entries(snap.val());
 }
 const provasOS=osId=>consulta('oficina/recepcao','ordemId',osId,limiteProvas);
 return {
  async buscar(placa,{veiculos=[]}={}){
   const [p,antiga]=variantesPlaca(placa);
   const ids=veiculos.filter(([,v])=>placaCanonica(v.placa)===p).map(([id])=>id);
   const grupos=await Promise.all([
    ...[p,antiga].map(v=>consulta('oficina/ordens','veiculo/placa',v,limiteOrdens)),
    ...ids.slice(0,10).map(id=>consulta('oficina/ordens','veiculoId',id,limiteOrdens)),
   ]);
   const ordens=unirResultados(grupos,{max:limiteOrdens});
   const provas=podeEditar?await consulta('oficina/recepcao','placa',p,limiteProvas):[];
   return {ordens,provas:unirResultados([provas],{data:'criadoEm',max:limiteProvas})};
  },
  async porOrdem(osId){
   if(!podeEditar)throw Error('Seu acesso não permite consultar evidências de entrada.');
   return unirResultados([await provasOS(osId)],{data:'criadoEm',max:limiteProvas});
  },
  async gravar(osId,dados){
   if(!podeEditar)throw Error('Seu acesso não permite registrar a entrada.');
   conferirSessao();
   if(!/^[-_A-Za-z0-9]{1,128}$/.test(osId??''))throw Error('Abra uma OS salva.');
   const ordem=(await sdk.get(sdk.ref(db,'oficina/ordens/'+osId))).val();
   if(!ordem)throw Error('A OS não está mais disponível. Nenhuma prova foi gravada.');
   const id=ordem.veiculoId;
   const v=/^[-_A-Za-z0-9]{1,128}$/.test(id??'')?(await sdk.get(sdk.ref(db,'oficina/veiculos/'+id))).val():null;
   conferirSessao();
   const atual=ordem.clienteId&&v?.clienteId===ordem.clienteId?v.placa:'';
   const registro=registroEntrada(dados,{ordemId:osId,placa:atual||ordem.veiculo?.placa,uid,email,tempo:sdk.serverTimestamp()});
   const ref=sdk.push(sdk.ref(db,'oficina/recepcao'));
   await sdk.set(ref,registro);
   conferirSessao();
   return ref.key;
  }
 };
}
