// Metadados operacionais. Não substituem a aprovação, o estoque ou o caixa.
const limpo=v=>String(v??'').trim();
function nome(v,campo,max=120){
 const r=limpo(v);if(r.length>max)throw Error(campo+': até '+max+' caracteres.');
 return r;
}
export function salvarOperacaoOS(atual,proposta,agora){
 const {mecanico,retiradoPor,...limpa}=proposta;
 const mecanicoNome=nome(mecanico??atual?.mecanico,'Mecânico');
 const retirada=nome(retiradoPor??atual?.retiradoPor,'Quem retirou');
 const entregue=limpa.status==='Entregue';
 if(entregue&&!retirada&&atual?.status!=='Entregue')
  throw Error('Informe quem retirou o veículo antes de confirmar a entrega.');
 const registro={
  ...limpa,
  criadaEm:atual?.criadaEm??atual?.updatedAt??agora,
  mecanico:mecanicoNome,
  retiradoPor:entregue?retirada:'',
 };
 // Ao reabrir, a próxima entrega exige uma nova confirmação de quem retirou.
 if(entregue&&(atual?.status!=='Entregue'||atual?.entregueEm))
  registro.entregueEm=atual?.status==='Entregue'?atual.entregueEm:agora;
 else registro.entregueEm=null;
 return registro;
}
export function conferirEtapaFicha(atual,esperada,proposta){
 if(!atual)throw Error('A OS não está mais disponível. Reabra a ficha.');
 // Uma ficha aberta antes de o Pátio mover a OS não pode devolver a etapa
 // silenciosamente. Se a pessoa não editou a etapa, mantém o valor atual.
 if(atual.status!==esperada&&proposta!==esperada&&proposta!==atual.status)
  throw Error('Outra pessoa alterou a etapa. Reabra a ficha antes de mudar o status.');
 return proposta===esperada?atual.status:proposta;
}

export function origemRetornoOS(id,tipo,original,veiculoId){
 if(!/^[A-Za-z0-9_-]{1,120}$/.test(id??'')||!['retorno','garantia'].includes(tipo))
  throw Error('Selecione uma OS anterior e o tipo de atendimento.');
 if(!original?.veiculoId||original.veiculoId!==veiculoId)
  throw Error('O retorno deve ficar no mesmo veículo da OS original.');
 return {origemOS:id,tipoRetorno:tipo};
}
