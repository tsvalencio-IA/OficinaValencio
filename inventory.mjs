import {cents,money} from './core.mjs';
import {dataLocal} from './desk-core.mjs';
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
 if(base.movimentos?.[id])return base;
 const saldo=base.saldo+(mov.tipo==='compra'?1:-1)*mov.quantidade;
 if(saldo<0)throw Error('Não há saldo suficiente dessa peça.');
 if(saldo>9999999)throw Error('Saldo acima do limite do cadastro.');
 return {...base,saldo,movimentos:{...base.movimentos,[id]:{...mov,autor,gravadoEm:agora}}};
}
export function pesquisarPecas(pecas,termo){
 const n=x=>limpa(x).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const t=n(termo),semTraco=t.replace(/[\s-]/g,'');
 return pecas.filter(([,p])=>!t||n([p.referencia,p.descricao].join(' ')).includes(t)||Object.values(p.movimentos??{}).some(m=>n([m.fornecedor,m.placa,m.data,m.centavos!==undefined?money(m.centavos):''].join(' ')).includes(t)||(semTraco.length>=4&&n(m.placa).replace(/[\s-]/g,'').includes(semTraco))));
}
export function respostaPecas(pecas,termo){
 const encontrados=pesquisarPecas(pecas,termo);
 if(!encontrados.length)return 'Não encontrei compras ou aplicações com essa referência, fornecedor ou placa.';
 const linhas=[];
 for(const [,p] of encontrados.slice(0,6)){
  linhas.push(p.referencia+' · '+p.descricao+' · saldo: '+p.saldo);
  const movs=Object.values(p.movimentos??{}).sort((a,b)=>b.data.localeCompare(a.data)||(b.gravadoEm??0)-(a.gravadoEm??0));
  for(const m of movs.slice(0,5)){
   linhas.push(m.data.split('-').reverse().join('/')+' · '+(m.tipo==='compra'?m.fornecedor+' · '+money(m.centavos)+' por unidade':m.placa+' · aplicação')+' · '+m.quantidade+' un.');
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
 const busca=add(root,'Buscar referência, peça, fornecedor ou placa','busca','search');busca.required=false;
 const lista=el(root,'div');lista.setAttribute('aria-live','polite');
 let ocupado=false;
 function atualizar(){
  const sel=carro.value;carro.replaceChildren();el(carro,'option','Selecione').value='';
  for(const [id,v] of api.veiculos())el(carro,'option',v.placa+' · '+v.modelo).value=id;
  carro.value=sel;lista.replaceChildren();salvar.disabled=ocupado||!api.pronto();
  if(!api.pronto()){el(lista,'p','Aguardando estoque do Realtime Database.');return;}
  const achados=pesquisarPecas(api.pecas(),busca.value);
  if(!achados.length){el(lista,'p','Nenhuma peça encontrada.');return;}
  for(const [,p] of achados){
   const linha=el(lista,'details',undefined,'row');
   el(linha,'summary',p.referencia+' · '+p.descricao+' · '+p.saldo+' em estoque');
   if(api.edita){const b=el(linha,'button','Aplicar a veículo','alt');b.type='button';b.addEventListener('click',()=>{
    tipo.value='aplicacao';ref.value=p.referencia;desc.value=p.descricao;troca();carro.focus();
   });}
   const movs=Object.values(p.movimentos??{}).sort((a,b)=>b.data.localeCompare(a.data)||(b.gravadoEm??0)-(a.gravadoEm??0));
   for(const m of movs)el(linha,'p',[m.data.split('-').reverse().join('/'),m.tipo==='compra'?m.fornecedor:m.placa,m.quantidade+' un.',m.tipo==='compra'?money(m.centavos)+'/un.':'Aplicada'].join(' · '));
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
