// Operação da agenda do Oficina Valêncio. Sem dependência do Firebase ou DOM.
const ID=/^[A-Za-z0-9_-]{1,100}$/;
export const estadosAgenda=['Agendado','Falta','Cancelado','Convertido'];
const ativo=r=>r?.status==='Agendado';
export const agendaIdValido=id=>typeof id==='string'&&ID.test(id);
export const idOrdemAgenda=id=>{if(!agendaIdValido(id))throw Error('Agendamento inválido.');return 'ag-'+id;};
function dataValida(data){
 if(typeof data!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(data))return false;
 const d=new Date(data+'T00:00:00.000Z');
 return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===data;
}
export function dadosAgenda(v){
 const motivo=String(v?.motivo??'').trim();
 if(!agendaIdValido(v?.veiculoId)||!dataValida(v?.data)||typeof v.hora!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(v.hora))
  throw Error('Selecione um veículo e informe data e horário válidos.');
 if(!motivo||motivo.length>250)throw Error('Informe o motivo em até 250 caracteres.');
 return {veiculoId:v.veiculoId,data:v.data,hora:v.hora,motivo};
}
export function atualizaAgenda(atual,esperada,acao,entrada,auditoria){
 // runTransaction pode começar com null; um agendamento esperado nunca é criado nesse ramo.
 if(esperada===null){
  if(atual!=null||acao!=='novo')throw Error('Não foi possível criar: tente novamente.');
  return {...dadosAgenda(entrada),rev:1,status:'Agendado',...auditoria};
 }
 if(!ativo(atual)||atual.rev!==esperada)throw Error('O agendamento mudou em outra sessão. Reabra a Agenda.');
 const next=acao==='remarcar'?{...dadosAgenda({veiculoId:atual.veiculoId,...entrada}),status:'Agendado'}:
  acao==='falta'?{status:'Falta'}:acao==='cancelar'?{status:'Cancelado'}:null;
 if(!next)throw Error('Ação da agenda inválida.');
 return {...atual,...next,rev:atual.rev+1,...auditoria};
}
export function conversaoAgenda(id,atual,esperada,ordem,auditoria){
 const ordemId=idOrdemAgenda(id);
 if(!ativo(atual)||atual.rev!==esperada)throw Error('Agendamento alterado ou já convertido. Reabra a Agenda.');
 if(ordem.veiculoId!==atual.veiculoId)throw Error('O veículo da OS deve ser o mesmo do agendamento.');
 return {
  ordemId,
  caminhos:{
   ['agenda/'+id]:{...atual,rev:atual.rev+1,status:'Convertido',ordemId,...auditoria},
   ['ordens/'+ordemId]:{...ordem,agendaId:id,...auditoria},
  }
 };
}
