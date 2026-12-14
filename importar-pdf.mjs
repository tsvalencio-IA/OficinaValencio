import {money} from './core.mjs';
import {lerArquivoOS,sugerirVinculo,encontrarOSIgual} from './importar-pdf-core.mjs';
import {subtotalItem} from './nfe.mjs';
const el=(r,t,s,c)=>{const e=document.createElement(t);if(s!==undefined)e.textContent=s;if(c)e.className=c;r.append(e);return e;};
const btn=(r,n,f)=>{const b=el(r,'button',n,'alt');b.type='button';b.addEventListener('click',f);return b;};
const placa=v=>String(v??'').toUpperCase().replace(/[^A-Z0-9]/g,'');
export function montarImportacaoPDF(root,api){
 el(root,'small','IMPORTAR SEM REDIGITAR','desk-kicker');el(root,'h1','Importar PDF de ordem de serviço');
 el(root,'p','Use o PDF com texto selecionável no padrão da oficina. O arquivo fica no navegador. Revise os dados e salve a OS no final. O PDF não dá baixa de pagamento.');
 const file=el(el(root,'label','Escolher PDF da OS'),'input');file.type='file';file.accept='.pdf,application/pdf';
 const msg=el(root,'p');msg.setAttribute('role','status');const view=el(root,'div');let token=0;
 function revisar(pdf){
  view.replaceChildren();
  const s=sugerirVinculo(pdf,api.clientes(),api.veiculos());
  const docs=el(view,'section',undefined,'desk-fin-form');el(docs,'h2','Dados lidos do PDF');
  el(docs,'p',[pdf.cliente,pdf.placa,[pdf.marca,pdf.modelo].filter(Boolean).join(' '),pdf.data.split('-').reverse().join('/'),pdf.km?'KM '+pdf.km:'KM não informado'].filter(Boolean).join(' · '));
  for(const i of pdf.itens)el(docs,'p',(i.tipo==='P'?'Peça':'Serviço')+' · '+i.desc+' · '+i.qtd.toLocaleString('pt-BR',{maximumFractionDigits:4})+' × '+money(i.centavos)+' = '+money(subtotalItem(i)));
  el(docs,'strong','Total calculado: '+money(pdf.soma));
  for(const m of pdf.avisos)el(docs,'p',m,'pdf-aviso');
  const igual=encontrarOSIgual(pdf,api.ordens());
  if(igual){
   el(view,'p','Já existe uma OS recente com a mesma placa, data e itens. Não vou duplicá-la.','pdf-aviso');
   btn(view,'Abrir OS existente',()=>api.abrir(...igual));return;
  }
  el(view,'h2','Vincular ao cadastro existente');el(view,'p',s.motivo);
  const form=el(view,'form',undefined,'desk-fin-form');
  const cli=el(el(form,'label','Cliente'),'select');cli.required=true;
  el(cli,'option','Selecione o cliente').value='';
  for(const [id,c] of api.clientes())el(cli,'option',c.nome+(c.telefone?' · '+c.telefone:'')).value=id;
  cli.value=s.clienteId;
  const v=el(el(form,'label','Veículo desta placa'),'select');v.required=true;
  const newFields=el(form,'div',undefined,'desk-filtros');
  const campos={};
  for(const [k,n] of [['tipo','Tipo'],['marca','Marca'],['modelo','Modelo'],['ano','Ano (opcional)']]){
   const f=el(el(newFields,'label',n),'input');f.value=pdf[k]??'';f.maxLength=180;campos[k]=f;
  }
  const label=el(form,'label','');label.className='confirmar-importacao';
  const marcar=el(label,'input');marcar.type='checkbox';marcar.required=true;
  label.append(document.createTextNode('Conferi os valores, o cliente e o veículo.'));
  const save=el(form,'button','Preparar nova OS');
  function troca(){
   newFields.hidden=v.value!=='novo';for(const [k,i] of Object.entries(campos)){i.disabled=newFields.hidden;i.required=!newFields.hidden&&k!=='ano';}
   save.textContent=v.value==='novo'?'Cadastrar veículo e preparar OS':'Preparar nova OS';
  }
  function enche(){
   const ant=v.value;v.replaceChildren();el(v,'option','Selecione o veículo').value='';
   const todos=api.veiculos().filter(([,veic])=>placa(veic.placa)===placa(pdf.placa));
   for(const [id,veic] of todos.filter(([,a])=>a.clienteId===cli.value))el(v,'option',veic.placa+' · '+veic.marca+' '+veic.modelo).value=id;
   if(cli.value&&!todos.length)el(v,'option','Cadastrar veículo '+pdf.placa+' neste cliente').value='novo';
   if([...v.options].some(o=>o.value===ant)&&ant)v.value=ant;
   else if([...v.options].some(o=>o.value===s.carroId)&&s.carroId)v.value=s.carroId;
   else if(v.options.length===2&&v.options[1].value!=='novo')v.value=v.options[1].value;
   troca();
  }
  cli.addEventListener('change',()=>{marcar.checked=false;enche();});v.addEventListener('change',()=>{marcar.checked=false;troca();});enche();
  if(!s.clienteId)btn(view,'Ir para cadastro de clientes',api.cadastro);
  let ocupado=false;
  form.addEventListener('submit',async e=>{
   e.preventDefault();if(ocupado)return;
   if(!cli.value||!v.value||!marcar.checked)return;
   ocupado=true;save.disabled=true;file.disabled=true;
   try{
    if(!api.pronto())throw Error('O cadastro ainda não carregou.');
    if(encontrarOSIgual(pdf,api.ordens()))throw Error('Uma OS igual acabou de ser salva. Reabra o PDF para ir até ela.');
    let id=v.value;
    if(id==='novo'){
     if(api.veiculos().some(([,x])=>placa(x.placa)===placa(pdf.placa)))throw Error('A placa acabou de ser cadastrada. Reabra o PDF e selecione o veículo existente.');
     const dados=Object.fromEntries(Object.entries(campos).map(([key,n])=>[key,n.value.trim()]));
     if(!dados.tipo||!dados.marca||!dados.modelo)throw Error('Complete tipo, marca e modelo antes de cadastrar o veículo.');
     id=await api.cadastrarVeiculo({clienteId:cli.value,...dados,placa:pdf.placa,km:pdf.km});
    }
    api.prepararOS(id,pdf);
   }catch(e){msg.textContent=e?.code?'O banco recusou o cadastro. Confira o acesso e tente novamente.':e?.message??'Não foi possível preparar a ordem.';}
   finally{file.disabled=false;save.disabled=false;ocupado=false;}
  });
 }
 file.addEventListener('change',async()=>{
  const id=++token,f=file.files?.[0];view.replaceChildren();
  if(!f)return;
  if(!api.pronto()){msg.textContent='Aguarde o carregamento de clientes e veículos e selecione o arquivo novamente.';file.value='';return;}
  msg.textContent='Lendo o PDF neste aparelho…';
  try{const pdf=await lerArquivoOS(f);if(id===token){msg.textContent='Revise antes de gravar. Nenhuma OS foi criada.';revisar(pdf);}}
  catch(e){if(id===token)msg.textContent=e?.name==='PasswordException'?'Este PDF tem senha. Use uma cópia desbloqueada.':e?.message??'Não foi possível ler o PDF.';}
  finally{if(id===token)file.value='';}
 });
}
