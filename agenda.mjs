import {estadosAgenda} from './agenda-core.mjs';
const el=(parent,tag,txt,cls)=>{const e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;if(cls)e.className=cls;parent.append(e);return e;};
const campo=(root,tag,title)=>el(el(root,'label',title),tag);
const botao=(root,label,fn)=>{const btn=el(root,'button',label,'alt');btn.type='button';btn.addEventListener('click',fn);return btn;};
export function montarAgenda(root,api){
 el(root,'small','RECEPÇÃO DA OFICINA','desk-kicker');
 el(root,'h1','Agenda');
 el(root,'p','Abrir o formulário da OS não dá baixa no horário. O agendamento só fica convertido quando a OS for salva.');
 let fase='novo',selecionado=null,busy=false;
 const editor=el(root,'form',undefined,'desk-panel');
 editor.hidden=!api.edita;
 const aviso=el(root,'p');aviso.setAttribute('role','status');
 const label=el(editor,'h2','Novo agendamento');
 const veiculo=campo(editor,'select','Veículo / cliente');veiculo.required=true;
 const data=campo(editor,'input','Data');data.type='date';data.required=true;data.value=api.hoje();
 const hora=campo(editor,'input','Horário');hora.type='time';hora.required=true;
 const motivo=campo(editor,'input','Motivo / serviço previsto');motivo.required=true;motivo.maxLength=250;
 const botoes=el(editor,'div',undefined,'actions'), salvar=el(botoes,'button','Agendar');salvar.type='submit';
 const voltar=botao(botoes,'Limpar formulário',()=>reiniciar());voltar.hidden=true;
 const filtro=campo(root,'select','Situação');el(filtro,'option','Todos').value='';
 for(const s of estadosAgenda)el(filtro,'option',s).value=s;filtro.value='Agendado';
 const lista=el(root,'div',undefined,'desk-panel');
 function reiniciar(){fase='novo';selecionado=null;editor.reset();veiculo.disabled=false;data.value=api.hoje();label.textContent='Novo agendamento';salvar.textContent='Agendar';voltar.hidden=true;}
 async function faz(fn,sucesso){
  if(busy)return;
  busy=true;salvar.disabled=true;aviso.textContent='Gravando…';
  try{await fn();aviso.textContent=sucesso;}
  catch(e){aviso.textContent=api.erro(e);}
  finally{busy=false;salvar.disabled=false;render();}
 }
 editor.addEventListener('submit',e=>{
  e.preventDefault();const entrada={veiculoId:veiculo.value,data:data.value,hora:hora.value,motivo:motivo.value};
  void faz(async()=>{await api.gravar(selecionado?.id??null,selecionado?.rev??null,fase,entrada);reiniciar();},'Agendamento salvo.');
 });
 filtro.addEventListener('change',render);
 function render(){
  const atual=veiculo.value||selecionado?.veiculoId||'';
  veiculo.replaceChildren();el(veiculo,'option','Selecione').value='';
  const disponiveis=api.veiculos();const nomes=new Map(disponiveis);
  for(const [id,nome] of disponiveis)el(veiculo,'option',nome).value=id;
  veiculo.value=atual;
  lista.replaceChildren();
  if(!api.pronto()){el(lista,'p','Carregando a Agenda…');return;}
  const rows=api.agenda().filter(([,a])=>!filtro.value||a.status===filtro.value)
   .sort(([,a],[,b])=>(a.data+' '+a.hora).localeCompare(b.data+' '+b.hora));
  if(!rows.length){el(lista,'p','Nenhum agendamento nesta situação.');return;}
  for(const [id,a] of rows){
   const linha=el(lista,'article',undefined,'row');
   const detalhe=el(linha,'div');el(detalhe,'strong',nomes.get(a.veiculoId)||'Veículo fora da lista');
   el(detalhe,'p',a.data.split('-').reverse().join('/')+' às '+a.hora+' · '+a.status+' · '+a.motivo);
   const acoes=el(linha,'div',undefined,'actions');
   if(a.status==='Convertido'&&a.ordemId)botao(acoes,'Ver OS',()=>void faz(()=>api.verOS(a.ordemId),'OS localizada.'));
   if(!api.edita||a.status!=='Agendado')continue;
   botao(acoes,'Abrir nova OS',()=>api.abrirOS(id,a));
   botao(acoes,'Remarcar',()=>{fase='remarcar';selecionado={id,rev:a.rev,veiculoId:a.veiculoId};veiculo.value=a.veiculoId;veiculo.disabled=true;data.value=a.data;hora.value=a.hora;motivo.value=a.motivo;label.textContent='Remarcar horário';salvar.textContent='Salvar novo horário';voltar.hidden=false;data.focus();});
   for(const [titulo,acao] of [['Registrar falta','falta'],['Cancelar agendamento','cancelar']])
    botao(acoes,titulo,()=>{if(window.confirm(titulo+' para este horário? Ele ficará no histórico.'))void faz(()=>api.gravar(id,a.rev,acao,{}),'Situação registrada.');});
  }
 }
 render();return render;
}
