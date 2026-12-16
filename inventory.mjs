import {cents,money} from './core.mjs';
import {dataLocal} from './desk-core.mjs';
import {lerNFe} from './nfe.mjs';
const limpa=v=>String(v??'').normalize('NFKC').trim();
export async function chavePeca(referencia){
 const code=limpa(referencia).toUpperCase();if(!code||code.length>100)throw Error('Informe uma referência com até 100 caracteres.');
 const h=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(code));
 return Array.from(new Uint8Array(h),n=>n.toString(16).padStart(2,'0')).join('');
}
export function validaMov(d){
 const referencia=limpa(d.referencia).toUpperCase(),descricao=limpa(d.descricao),data=d.data,quantidade=Number(d.quantidade);
 if(!referencia||referencia.length>100||!descricao||descricao.length>120)throw Error('Preencha referência e descrição da peça.');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(data)||!Number.isInteger(quantidade)||quantidade<=0||quantidade>9999)throw Error('Informe a data e uma quantidade de 1 a 9.999.');
 if(d.tipo==='compra'){
  const fornecedor=limpa(d.fornecedor);if(!fornecedor||fornecedor.length>120)throw Error('Informe onde comprou a peça.');
  return {referencia,descricao,mov:{tipo:'compra',data,quantidade,fornecedor,centavos:cents(d.valor),...(d.cotacaoId?{cotacaoId:d.cotacaoId}:{})}};
 }
 if(d.tipo!=='aplicacao'||!d.veiculoId||!d.placa)throw Error('Selecione o veículo que recebeu a peça.');
 return {referencia,descricao,mov:{tipo:'aplicacao',data,quantidade,veiculoId:d.veiculoId,placa:d.placa}};
}
export function movimenta(prev,validado,id,autor,agora){
 const {referencia,descricao,mov}=validado;
 const base=prev??{referencia,descricao,saldo:0};
 if(base.referencia!==referencia)throw Error('Referência diferente do cadastro original.');
 if(base.movimentos?.[id]){
  const registrado=base.movimentos[id];
  if(mov.nf&&Object.keys(mov).some(k=>k==='nf'?['chave','numero','item'].some(n=>mov.nf[n]!==registrado.nf?.[n]):mov[k]!==registrado[k]))throw Error('Essa linha da NF já foi importada com dados diferentes. Confira o histórico.');
  return base;
 }
 const saldo=base.saldo+(mov.tipo==='compra'?1:-1)*mov.quantidade;
 if(saldo<0)throw Error('Não há saldo suficiente dessa peça.');
 if(saldo>9999999)throw Error('Saldo acima do limite do cadastro.');
 return {...base,saldo,movimentos:{...base.movimentos,[id]:{...mov,autor,gravadoEm:agora}}};
}
export function pesquisarPecas(pecas,termo){
 const n=x=>limpa(x).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const t=n(termo),semTraco=t.replace(/[\s-]/g,'');
 return pecas.filter(([,p])=>!t||n([p.referencia,p.descricao].join(' ')).includes(t)||Object.values(p.movimentos??{}).some(m=>n([m.fornecedor,m.placa,m.ordemId,m.nf?.numero,m.nf?.chave,m.data,m.centavos!==undefined?money(m.centavos):''].join(' ')).includes(t)||(semTraco.length>=4&&n(m.placa).replace(/[\s-]/g,'').includes(semTraco))));
}
export function respostaPecas(pecas,termo){
 const encontrados=pesquisarPecas(pecas,termo);
 if(!encontrados.length)return 'Não encontrei compras ou aplicações com essa referência, fornecedor ou placa.';
 const linhas=[];
 for(const [,p] of encontrados.slice(0,6)){
  linhas.push(p.referencia+' · '+p.descricao+' · saldo: '+p.saldo);
  const movs=Object.values(p.movimentos??{}).sort((a,b)=>b.data.localeCompare(a.data)||(b.gravadoEm??0)-(a.gravadoEm??0));
  for(const m of movs.slice(0,5)){
   linhas.push(m.data.split('-').reverse().join('/')+' · '+(rotuloMovimento(m))+' · '+m.quantidade+' un.');
  }
  if(movs.length>5)linhas.push('Mostrando 5 de '+movs.length+' movimentos.');
 }
 if(encontrados.length>6)linhas.push('Mostrando 6 de '+encontrados.length+' peças.');
 return linhas.join('\n');
}
export function montarEstoque(root,api,pref={}){
 const el=(r,t,s,c)=>{const n=document.createElement(t);if(s!==undefined)n.textContent=s;if(c)n.className=c;r.append(n);return n;};
 const add=(r,n,k,t='text')=>{const i=el(el(r,'label',n),'input');i.name=k;i.type=t;i.required=true;return i;};
 el(root,'small','COMPRAS E APLICAÇÕES','desk-kicker');el(root,'h1','Estoque de peças');
 const form=el(root,'form',undefined,'desk-fin-form');el(form,'h2','Registrar movimentação');
 const g=el(form,'div',undefined,'desk-filtros');
 const tipo=el(el(g,'label','Movimento'),'select');tipo.name='tipo';
 for(const [v,n] of [['compra','Entrada por compra'],['aplicacao','Aplicação em veículo']])el(tipo,'option',n).value=v;
 const ref=add(g,'Referência','referencia');ref.maxLength=100;ref.value=pref.referencia??'';
 const desc=add(g,'Descrição','descricao');desc.maxLength=120;desc.value=pref.descricao??'';
 const data=add(g,'Data','data','date');data.value=dataLocal();
 const qtd=add(g,'Quantidade','quantidade','number');qtd.min='1';qtd.max='9999';qtd.step='1';qtd.value='1';
 const compra=el(form,'div',undefined,'desk-filtros');
 const fornecedor=add(compra,'Fornecedor','fornecedor');fornecedor.maxLength=120;fornecedor.value=pref.fornecedor??'';
 const valor=add(compra,'Preço unitário (R$)','valor');valor.inputMode='decimal';valor.value=pref.centavos>=0?(pref.centavos/100).toFixed(2).replace('.',','):'';
 const aplicacao=el(form,'div');
 const carro=el(el(aplicacao,'label','Veículo que recebeu a peça'),'select');carro.name='veiculoId';carro.required=true;
 const salvar=el(form,'button','Registrar compra');const msg=el(form,'p');msg.setAttribute('role','status');
 function troca(){
  const c=tipo.value==='compra';compra.hidden=!c;aplicacao.hidden=c;fornecedor.disabled=valor.disabled=!c;carro.disabled=c;
  salvar.textContent=c?'Registrar compra':'Registrar aplicação';
 }
 tipo.addEventListener('change',troca);troca();
 if(!api.edita){form.hidden=true;el(root,'p','Seu acesso permite consultar o estoque.');}
 if(api.edita)montarEntradaXml(root,api);
 const busca=add(root,'Buscar referência, peça, fornecedor, NF, placa ou OS','busca','search');busca.required=false;
 const lista=el(root,'div');lista.setAttribute('aria-live','polite');
 if(pref.pecaId)busca.value=api.pecas().find(([id])=>id===pref.pecaId)?.[1]?.referencia??'';
 let ocupado=false;
 function atualizar(){
  const sel=carro.value;carro.replaceChildren();el(carro,'option','Selecione').value='';
  for(const [id,v] of api.veiculos())el(carro,'option',v.placa+' · '+v.modelo).value=id;
  carro.value=sel;lista.replaceChildren();salvar.disabled=ocupado||!api.pronto();
  if(!api.pronto()){el(lista,'p','Aguardando estoque do Realtime Database.');return;}
  const achados=pesquisarPecas(api.pecas(),busca.value);
  if(!achados.length){el(lista,'p','Nenhuma peça encontrada.');return;}
  for(const [pecaId,p] of achados){
   const linha=el(lista,'details',undefined,'row');
   el(linha,'summary',p.referencia+' · '+p.descricao+' · '+p.saldo+' em estoque');
   if(pecaId===pref.pecaId)linha.open=true;
   if(api.edita){const b=el(linha,'button','Aplicar a veículo','alt');b.type='button';b.addEventListener('click',()=>{
    tipo.value='aplicacao';ref.value=p.referencia;desc.value=p.descricao;troca();carro.focus();
   });}
   const movs=Object.values(p.movimentos??{}).sort((a,b)=>b.data.localeCompare(a.data)||(b.gravadoEm??0)-(a.gravadoEm??0));
   for(const m of movs)el(linha,'p',[m.data.split('-').reverse().join('/'),rotuloMovimento(m),m.quantidade+' un.'].join(' · '));
  }
 }
 busca.addEventListener('input',atualizar);
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(ocupado||!api.edita||!api.pronto())return;
  const dados=Object.fromEntries(new FormData(form));
  if(dados.tipo==='aplicacao')dados.placa=api.veiculos().find(([id])=>id===dados.veiculoId)?.[1]?.placa;
  if(dados.tipo==='compra'&&pref.cotacaoId&&limpa(dados.referencia).toUpperCase()===limpa(pref.referencia).toUpperCase())dados.cotacaoId=pref.cotacaoId;
  ocupado=true;salvar.disabled=true;msg.textContent='Registrando…';
  try{await api.gravar(validaMov(dados));msg.textContent=dados.tipo==='compra'?'Compra registrada e saldo atualizado.':'Peça vinculada ao veículo e saldo atualizado.';qtd.value='1';if(dados.tipo==='compra')delete pref.cotacaoId;}
  catch(e){msg.textContent=api.erro(e);}
  finally{ocupado=false;salvar.disabled=!api.pronto();}
 });
 atualizar();return atualizar;
}

function rotuloMovimento(m){
 if(m.tipo==='compra')return [m.fornecedor,m.nf&&'NF '+m.nf.numero+' item '+m.nf.item,money(m.centavos)+' por unidade'].filter(Boolean).join(' · ');
 return [m.placa,m.ordemId&&'OS #'+m.ordemId.slice(-6).toUpperCase(),m.tipo==='estorno'?'estorno de aplicação':'aplicação',m.motivo].filter(Boolean).join(' · ');
}

const idOsRe=/^[A-Za-z0-9_-]{1,100}$/;
const placaRe=/^[A-Z]{3}\d[A-Z0-9]\d{2}$/;
export function estadoPecaOS(peca,ordemId){
 if(!idOsRe.test(ordemId))throw Error('Ordem de serviço inválida.');
 const eventos=peca?.movimentos??{};
 for(let ciclo=1;ciclo<=100;ciclo++){
  const id='os_'+ordemId+'_'+ciclo;
  const aplicada=eventos[id],estornada=eventos[id+'_est'];
  if(!aplicada||!estornada)return {id,aplicada:aplicada??null,ciclo};
 }
 throw Error('Limite de movimentações nesta OS. Confira o Kardex.');
}

// A operação toca só um nó de estoque existente. Grava saldo e Kardex
// na mesma transação, sem depender de quantidade em cache nem regravar a OS.
export function movimentaPecaOS(prev,d,autor,agora){
 if(!prev||!Number.isInteger(prev.saldo)||prev.saldo<0)throw Error('Peça não encontrada no estoque.');
 const {ordemId,veiculoId,placa,data,id,tipo}=d;
 if(!idOsRe.test(ordemId)||!idOsRe.test(veiculoId)||!placaRe.test(placa)||!/^\d{4}-\d{2}-\d{2}$/.test(data))throw Error('Confira a OS, o veículo, a placa e a data.');
 const requisitado=prev.movimentos?.[id];
 if(requisitado){
  if(requisitado.ordemId===ordemId&&requisitado.veiculoId===veiculoId&&requisitado.tipo===tipo&&
     (tipo==='aplicacao'?requisitado.quantidade===d.quantidade:requisitado.motivo===limpa(d.motivo)))return prev;
  throw Error('A peça foi movimentada por outra sessão. Atualize e confira o Kardex.');
 }
 const estado=estadoPecaOS(prev,ordemId);
 let saldo,mov={tipo,data,veiculoId,placa,ordemId,autor,gravadoEm:agora};
 if(tipo==='aplicacao'){
  if(estado.aplicada||id!==estado.id)throw Error('A peça já está aplicada nesta OS. Confira o Kardex.');
  if(!Number.isInteger(d.quantidade)||d.quantidade<1||d.quantidade>9999)throw Error('Informe uma quantidade inteira de 1 a 9.999.');
  saldo=prev.saldo-d.quantidade;
  if(saldo<0)throw Error('Não há saldo suficiente. A peça não foi aplicada.');
  mov.quantidade=d.quantidade;
 }else if(tipo==='estorno'){
  const motivo=limpa(d.motivo);
  if(!estado.aplicada||id!==estado.id+'_est'||estado.aplicada.veiculoId!==veiculoId)throw Error('Não há uma aplicação desta OS para estornar.');
  if(!motivo||motivo.length>180)throw Error('Informe o motivo do estorno (até 180 caracteres).');
  mov={...mov,quantidade:estado.aplicada.quantidade,motivo,estornoDe:estado.id};
  saldo=prev.saldo+mov.quantidade;
  if(saldo>9999999)throw Error('Saldo acima do limite do cadastro.');
 }else throw Error('Movimento inválido.');
 return {...prev,saldo,movimentos:{...prev.movimentos,[id]:mov}};
}

export function montarPecasAplicadasOS(root,api){
 const el=(r,t,s,c)=>{const n=document.createElement(t);if(s!==undefined)n.textContent=s;if(c)n.className=c;r.append(n);return n;};
 const pane=el(root,'details',undefined,'desk-fin-form');
 el(pane,'summary','Peças aplicadas · Estoque');
 el(pane,'p','Registre a peça realmente instalada. Orçar ou salvar a OS não movimenta estoque nem altera o valor do serviço.');
 const carregando=el(pane,'p');const body=el(pane,'div'),hist=el(pane,'div'),msg=el(pane,'p');msg.setAttribute('role','status');
 const sel=el(el(body,'label','Peça do estoque'),'select');sel.dataset.estoqueOs='1';
 const qtd=el(el(body,'label','Quantidade aplicada'),'input');qtd.type='number';qtd.min='1';qtd.max='9999';qtd.step='1';qtd.value='1';
 const aplicar=el(body,'button','Registrar aplicação');aplicar.type='button';
 const estorno=el(body,'div');
 const motivo=el(el(estorno,'label','Motivo do estorno'),'input');motivo.maxLength=180;
 const desfazer=el(estorno,'button','Estornar aplicação desta OS','alt');desfazer.type='button';
 let busy=false;
 function controles(){
  const parte=api.pecas().find(([id])=>id===sel.value)?.[1];
  const aplicado=parte&&estadoPecaOS(parte,api.ordemId).aplicada;
  aplicar.disabled=busy||!parte||!!aplicado;
  qtd.disabled=busy||!parte||!!aplicado;
  sel.disabled=busy;
  estorno.hidden=!aplicado;desfazer.disabled=busy||!aplicado;
 }
 function atualiza(){
  const pecas=api.pecas(),ready=api.pronto();
  carregando.textContent=ready?'':'Aguardando o estoque da oficina.';
  body.hidden=!ready||!api.edita;
  const antiga=sel.value;sel.replaceChildren();el(sel,'option','Selecione uma peça').value='';
  for(const [id,p] of pecas)el(sel,'option',p.referencia+' · '+p.descricao+' · saldo '+p.saldo).value=id;
  if(pecas.some(([id])=>id===antiga))sel.value=antiga;
  hist.replaceChildren();el(hist,'strong','Movimentos vinculados a esta OS');
  let n=0;
  for(const [id,p] of pecas)for(const m of Object.values(p.movimentos??{}).filter(m=>m.ordemId===api.ordemId).sort((a,b)=>(b.gravadoEm??0)-(a.gravadoEm??0))){
   n++;const row=el(hist,'div',undefined,'row');
   el(row,'span',p.referencia+' · '+p.descricao+' · '+m.quantidade+' un. · '+rotuloMovimento(m)+' · '+m.data.split('-').reverse().join('/'));
   if(api.kardex){const b=el(row,'button','Abrir Kardex','alt');b.type='button';b.addEventListener('click',()=>api.kardex(id));}
  }
  if(!n&&ready)el(hist,'p','Nenhuma peça aplicada nesta OS.');
  controles();
 }
 async function altera(tipo){
  if(busy||!api.pronto()||!api.edita)return;
  const pecaId=sel.value,parte=api.pecas().find(([id])=>id===pecaId)?.[1];if(!parte)return;
  const {id}=estadoPecaOS(parte,api.ordemId);
  busy=true;controles();msg.textContent='Registrando…';
  try{
   await api.gravar(pecaId,{tipo,id:tipo==='estorno'?id+'_est':id,quantidade:Number(qtd.value),motivo:motivo.value});
   msg.textContent=tipo==='estorno'?'Estorno registrado. A peça voltou ao estoque.':'Peça aplicada e saldo atualizado no Kardex.';
   motivo.value='';qtd.value='1';
  }catch(e){msg.textContent=api.erro(e);}
  finally{busy=false;atualiza();}
 }
 sel.addEventListener('change',()=>{motivo.value='';controles();});
 aplicar.addEventListener('click',()=>altera('aplicacao'));
 desfazer.addEventListener('click',()=>altera('estorno'));
 atualiza();return atualiza;
}

export function entradaXmlEstoque(nf,item){
 const referencia=limpa(item.referencia).toUpperCase(),descricao=limpa(item.descricao);
 const quantidade=Number(item.qtd),n=Number(item.idx),centavos=Math.round(item.custoTotal/quantidade);
 if(!/^\d{44}$/.test(nf.chave)||!/^\d{1,9}$/.test(nf.numero)||!Number.isInteger(n)||n<1||n>999)throw Error('Linha fiscal inválida.');
 if(!Number.isInteger(quantidade)||quantidade<1||quantidade>9999)throw Error('O estoque usa unidades inteiras. Revise esta linha fracionada antes de registrar.');
 if(!referencia||referencia.length>100||!descricao||descricao.length>120||!Number.isInteger(centavos)||centavos<0||centavos>999999999)throw Error('Dados de estoque inválidos nessa linha da NF.');
 return {referencia,descricao,mov:{tipo:'compra',data:nf.data,fornecedor:nf.fornecedor,quantidade,centavos,nf:{chave:nf.chave,numero:nf.numero,item:n}},idMov:'nf_'+nf.chave+'_'+n};
}
function montarEntradaXml(root,api){
 const el=(r,t,s,c)=>{const n=document.createElement(t);if(s!==undefined)n.textContent=s;if(c)n.className=c;r.append(n);return n;};
 const box=el(root,'details',undefined,'desk-fin-form');el(box,'summary','Entrada de estoque por XML de NF-e');
 el(box,'p','Leia a nota aqui e confirme cada linha. O XML não é enviado, não altera orçamento e não cria pagamentos ou boletos.');
 const input=el(el(box,'label','Arquivo XML da NF-e (modelo 55)'),'input');input.type='file';input.accept='.xml,application/xml,text/xml';
 const resultado=el(box,'div');const status=el(box,'p');status.setAttribute('role','status');
 let tentativa=0;
 input.addEventListener('change',async()=>{
  const seq=++tentativa;resultado.replaceChildren();status.textContent='';
  const f=input.files?.[0];if(!f)return;
  if(f.size>2*1024*1024){status.textContent='O XML excede o limite de 2 MB.';return;}
  try{
   const bytes=new Uint8Array(await f.arrayBuffer());if(seq!==tentativa)return;
   const enc=new TextDecoder().decode(bytes.subarray(0,180)).match(/encoding\s*=\s*['"]([^'"]+)['"]/i)?.[1]?.toLowerCase()??'utf-8';
   if(!['utf-8','utf8','iso-8859-1','windows-1252'].includes(enc))throw Error('Use o XML original em UTF-8.');
   const nf=lerNFe(new TextDecoder(enc).decode(bytes));
   el(resultado,'strong','NF '+nf.numero+' · '+nf.fornecedor+' · '+nf.data.split('-').reverse().join('/'));
   if(!nf.protocolo)el(resultado,'small','Sem protocolo anexado. Esta leitura não valida a nota na SEFAZ.');
   for(const item of nf.itens){
    const linha=el(resultado,'div',undefined,'row');el(linha,'span',item.referencia+' · '+item.descricao+' · '+item.qtd+' '+item.unidade+' · '+money(item.custoTotal)+' na nota');
    let dados;try{dados=entradaXmlEstoque(nf,item);}catch(e){el(linha,'small',e.message);continue;}
    const acao=el(linha,'button','Registrar entrada','alt');acao.type='button';
    const retorno=el(linha,'p');retorno.setAttribute('role','status');
    acao.addEventListener('click',async()=>{
     if(!api.pronto()){retorno.textContent='Aguarde o estoque da oficina.';return;}
     acao.disabled=true;
     try{const repetida=await api.gravar(dados);retorno.textContent=repetida?'Linha já registrada. O saldo não mudou.':'Entrada registrada no Kardex.';}
     catch(e){retorno.textContent=api.erro(e);acao.disabled=false;}
    });
   }
  }catch(e){if(seq===tentativa)status.textContent=e.message;}
 });
}
