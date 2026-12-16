import {estadosEntrada,itensEntrada,fotoEntradaValida} from './recepcao-core.mjs';
const add=(root,t,text)=>{const e=document.createElement(t);if(text!==undefined)e.textContent=text;root.append(e);return e;};
const btn=(root,text,fn,submit=false)=>{const b=add(root,'button',text);b.type=submit?'submit':'button';if(fn)b.addEventListener('click',fn);else if(!submit)b.className='alt';return b;};
const date=v=>v?new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'}).format(new Date(v)):'horário indisponível';
const abertura=(t)=>{const d=document.createElement('dialog');d.className='card recepcao-dialog';d.setAttribute('aria-label',t);document.body.append(d);d.addEventListener('close',()=>d.remove(),{once:true});return d;};
export function fecharDialogosRecepcao(){for(const d of document.querySelectorAll('.recepcao-dialog')){if(d.open)d.close();d.remove();}}
function cabecalho(d,t){
 const h=add(d,'h2',t);h.style.marginBottom='.5em';
 const b=btn(d,'Fechar',()=>d.close());b.className='alt';b.autofocus=true;
}
function aviso(root){
 const el=add(root,'p','');el.setAttribute('role','status');el.setAttribute('aria-live','polite');return el;
}
async function prepararFoto(file){
 if(!file)return '';
 if(!['image/jpeg','image/png','image/webp','image/gif'].includes(file.type)||file.size>12*1024*1024)
  throw Error('Escolha uma imagem JPG, PNG, WebP ou GIF de até 12 MB.');
 const url=URL.createObjectURL(file);
 try{
  const imagem=new Image();imagem.src=url;
  try{await imagem.decode();}catch{throw Error('Não consegui abrir esta foto. Selecione outro arquivo.');}
  const canvas=document.createElement('canvas');
  const ctx=canvas.getContext('2d');
  if(!ctx)throw Error('Não consegui preparar uma cópia da foto neste aparelho.');
  for(const teto of [960,760,560]){
   const escala=Math.min(1,teto/Math.max(imagem.naturalWidth,imagem.naturalHeight));
   canvas.width=Math.max(1,Math.round(imagem.naturalWidth*escala));canvas.height=Math.max(1,Math.round(imagem.naturalHeight*escala));
   ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(imagem,0,0,canvas.width,canvas.height);
   for(const q of [.80,.66,.52]){
    const r=canvas.toDataURL('image/jpeg',q);
    if(fotoEntradaValida(r))return r;
   }
  }
  throw Error('A foto ainda ficou grande demais. Selecione outra imagem.');
 }finally{URL.revokeObjectURL(url);}
}
function listaProvas(box,registros){
 box.replaceChildren();
 if(!registros.length){add(box,'p','Nenhuma prova de entrada registrada.');return;}
 for(const [id,p] of registros){
  const detalhe=add(box,'details');detalhe.className='row';detalhe.dataset.prova=id;
  add(detalhe,'summary',[p.placa,'OS '+p.ordemId,date(p.criadoEm),p.autorEmail||'Usuário '+p.autorUid].join(' · '));
  if(p.observacao)add(detalhe,'p',p.observacao).style.whiteSpace='pre-wrap';
  const lista=add(detalhe,'ul');
  for(const [k,label] of Object.entries(itensEntrada))if(p.itens?.[k])add(lista,'li',label+': '+p.itens[k]);
  if(fotoEntradaValida(p.foto)){
   const foto=add(detalhe,'img');foto.src=p.foto;foto.alt='Foto registrada no checklist de entrada';foto.loading='lazy';foto.style.cssText='max-width:100%;height:auto;display:block;margin:.5rem 0';
  }
 }
}
export function abrirChecklistEntrada({id,placa,api}){
 const d=abertura('Checklist de entrada');
 cabecalho(d,'Checklist de entrada');
 add(d,'p',placa+' · OS '+id+' · Prova interna, separada da OS e da entrega.');
 const form=add(d,'form');
 for(const [k,t] of Object.entries(itensEntrada)){
  const sel=add(add(form,'label',t),'select');sel.name=k;
  for(const v of estadosEntrada)add(sel,'option',v).value=v;
 }
 const obs=add(add(form,'label','Avarias prévias / observações'),'textarea');obs.name='observacao';obs.maxLength=1200;
 const arquivo=add(add(form,'label','Foto opcional (arquivo ou câmera, quando disponível)'),'input');arquivo.type='file';arquivo.accept='image/jpeg,image/png,image/webp,image/gif';
 const status=aviso(form);const b=btn(form,'Salvar checklist de entrada',null,true);
 add(d,'h3','Provas da OS');const provas=add(d,'div');
 add(provas,'p','Carregando provas…');
 const atualizar=async()=>{try{const r=await api.porOrdem(id);if(d.open)listaProvas(provas,r);}
  catch(e){if(d.open)provas.textContent=api.erro(e);}};
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(b.disabled)return;
  b.disabled=true;status.textContent='Salvando prova de entrada…';
  try{
   const dados=Object.fromEntries(new FormData(form));
   dados.foto=await prepararFoto(arquivo.files?.[0]);
   if(!d.open)return;
   await api.gravar(id,dados);
   if(!d.open)return;
   form.reset();status.textContent='Prova de entrada salva. A OS não foi alterada.';
   await atualizar();
  }catch(e){if(d.open)status.textContent=api.erro(e);}
  finally{b.disabled=false;}
 });
 d.showModal();atualizar();
}
export function abrirHistoricoPlaca({api,veiculos,visualizar}){
 const d=abertura('Histórico por placa');
 cabecalho(d,'Histórico por placa');
 const f=add(d,'form');
 const campo=add(add(f,'label','Placa com ou sem hífen'),'input');
 campo.type='search';campo.maxLength=14;campo.required=true;campo.placeholder='Ex.: ABC-1D23';
 const b=btn(f,'Buscar histórico',null,true);
 const status=aviso(d);
 const resultados=add(d,'div');
 f.addEventListener('submit',async e=>{
  e.preventDefault();if(b.disabled)return;
  resultados.replaceChildren();status.textContent='Consultando o histórico…';b.disabled=true;
  try{
   const {ordens,provas}=await api.buscar(campo.value,{veiculos:veiculos()});
   if(!d.open)return;
   status.textContent='Resultado: até 50 OS e 20 provas por consulta. As provas de uma OS também podem ser abertas pelo histórico.';
   add(resultados,'h3','Ordens de serviço');
   if(!ordens.length)add(resultados,'p','Nenhuma OS correspondente à placa.');
   for(const [id,o] of ordens){
    const row=add(resultados,'article');row.className='row';
    add(row,'strong',[o.veiculo?.placa,o.data?.split('-').reverse().join('/'),o.status,'OS '+id].filter(Boolean).join(' · '));
    if(o.queixa)add(row,'p',o.queixa);
    const a=add(row,'div');a.className='actions';
    btn(a,'Visualizar OS',()=>{d.close();visualizar(id,o);}).className='alt';
    if(api.podeEditar){
     const box=add(row,'div');box.hidden=true;
     const pb=btn(a,'Provas desta OS',async ()=>{
      if(!box.hidden){box.hidden=true;pb.setAttribute('aria-expanded','false');return;}
      box.hidden=false;pb.setAttribute('aria-expanded','true');box.textContent='Carregando provas…';
      try{const r=await api.porOrdem(id);if(d.open)listaProvas(box,r);}catch(e){if(d.open)box.textContent=api.erro(e);}
     });pb.className='alt';pb.setAttribute('aria-expanded','false');
    }
   }
   if(api.podeEditar){add(resultados,'h3','Provas de entrada registradas com esta placa');listaProvas(add(resultados,'div'),provas);}
  }catch(e){if(d.open)status.textContent=api.erro(e);}
  finally{b.disabled=false;}
 });
 d.showModal();campo.focus();
}
