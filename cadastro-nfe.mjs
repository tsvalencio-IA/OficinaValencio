import {cents,money} from './core.mjs';
import {lerNFe,itemVinculado,chaveItem} from './nfe.mjs';
const el=(r,t,s,c)=>{const n=document.createElement(t);if(s!==undefined)n.textContent=s;if(c)n.className=c;r.append(n);return n;};
const btn=(r,s,fn)=>{const b=el(r,'button',s,'alt');b.type='button';b.addEventListener('click',fn);return b;};
const qtd=n=>Number(n).toLocaleString('pt-BR',{maximumFractionDigits:4});
export function montarNFe(root,grade){
 const d=el(root,'details',undefined,'desk-fin-form');el(d,'summary','Importar XML da NF-e para esta OS');
 const hint=el(d,'p','Escolha as peças e informe o preço de venda. Custo da nota não vira cobrança de cliente automaticamente. A nota é lida neste navegador; o arquivo não é enviado.');
 const campo=el(el(d,'label','Arquivo XML da NF-e (modelo 55)'),'input');campo.type='file';campo.accept='.xml,application/xml,text/xml';
 const result=el(d,'div'),msg=el(d,'p');msg.setAttribute('role','status');
 let seq=0;
 campo.addEventListener('change',async()=>{
  const tentativa=++seq,f=campo.files?.[0];result.replaceChildren();msg.textContent='';
  if(!f)return;
  if(f.size>2*1024*1024){msg.textContent='Esse XML excede 2 MB.';return;}
  try{
   const bytes=new Uint8Array(await f.arrayBuffer());
   if(tentativa!==seq)return;
   const inicio=new TextDecoder().decode(bytes.subarray(0,180));
   const enc=inicio.match(/encoding\s*=\s*['"]([^'"]+)['"]/i)?.[1]?.toLowerCase()??'utf-8';
   if(!['utf-8','utf8','iso-8859-1','windows-1252'].includes(enc))throw Error('Codificação não suportada. Exporte o XML original da NF-e em UTF-8.');
   const nf=lerNFe(new TextDecoder(enc).decode(bytes));
   el(result,'strong','NF-e '+nf.numero+' · '+nf.fornecedor+' · '+nf.data.split('-').reverse().join('/'));
   if(!nf.protocolo)el(result,'p','Este XML não traz protocolo de autorização. A leitura não valida a nota na SEFAZ.');
   if(nf.valorNota!==null)el(result,'p','Total da nota: '+money(nf.valorNota)+'. Frete, tributos e descontos não viram preço da OS.');
   if(nf.duplicatas.length){
    const dd=el(result,'details');el(dd,'summary','Ver parcelas do fornecedor ('+nf.duplicatas.length+')');
    for(const x of nf.duplicatas)el(dd,'p',(x.numero?x.numero+' · ':'')+x.vence.split('-').reverse().join('/')+' · '+money(x.centavos));
    el(dd,'small','Essas parcelas são do fornecedor. Não são boletos do cliente nem entram no caixa automaticamente.');
   }
   const p=el(result,'div',undefined,'os-nfe-itens');
   const existentes=grade.chaves();
   const dados=nf.itens.map(item=>{
    const linha=el(p,'div',undefined,'os-nfe-linha');
    const selLabel=el(linha,'label',item.referencia+' · '+item.descricao);
    const sel=el(selLabel,'input');sel.type='checkbox';sel.disabled=existentes.has(nf.chave+':'+item.idx);
    el(linha,'small',qtd(item.qtd)+' '+item.unidade+' · Custo da nota: '+money(item.custoTotal)+(sel.disabled?' · Já está na OS':''));
    const preco=el(el(linha,'label','Preço de venda unitário (R$)'),'input');preco.inputMode='decimal';preco.disabled=sel.disabled;
    return {item,sel,preco};
   });
   const a=el(result,'div',undefined,'actions');
   btn(a,'Marcar disponíveis',()=>{for(const x of dados)if(!x.sel.disabled)x.sel.checked=true;});
   btn(a,'Adicionar selecionados à OS',()=>{
    try{
     const ativos=dados.filter(x=>x.sel.checked&&!x.sel.disabled);
     if(!ativos.length)throw Error('Marque ao menos uma peça da nota.');
     const itens=ativos.map(x=>{
      try{return itemVinculado(nf,x.item,cents(x.preco.value));}
      catch{throw Error('Informe o preço de venda da peça '+x.item.referencia+' (pode ser zero).');}
     });
     const n=grade.adicionar(itens);
     for(const x of ativos){x.sel.checked=false;x.sel.disabled=true;x.preco.disabled=true;}
     msg.textContent=n+' peça(s) adicionada(s). Salve a ordem para gravar.';
    }catch(e){msg.textContent=e.message;}
   });
  }catch(e){if(tentativa===seq)msg.textContent=e.message;}
 });
}
export function normaliza(v){
 return String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
}
export function buscaClientes(clientes,veiculos,termo){
 const t=normaliza(termo),sem=t.replace(/[^a-z0-9]/g,'');
 if(!t)return clientes;
 const match=veiculos.reduce((ids,[,v])=>{
  if(sem.length>=3&&normaliza(v.placa).replace(/[^a-z0-9]/g,'').includes(sem))ids.add(v.clienteId);
  return ids;
 },new Set());
 return clientes.filter(([id,c])=>match.has(id)||[c.nome,c.email,c.telefone,c.documento].some(x=>normaliza(x).includes(t))||(/^[\d().\s/-]+$/.test(t)&&sem.length>=3&&[c.telefone,c.documento].some(x=>normaliza(x).replace(/\D/g,'').includes(sem))));
}
export function montarClientes(root,api){
 el(root,'small','CADASTRO E HISTÓRICO INTERNO','desk-kicker');el(root,'h1','Clientes e veículos');
 const head=el(root,'div',undefined,'desk-filtros');
 const input=el(el(head,'label','Pesquisar clientes'),'input');input.type='search';input.placeholder='Nome, CPF/CNPJ, telefone, e-mail ou placa';
 if(api.edita)btn(head,'+ Novo cliente',()=>api.novo());
 const grid=el(root,'div',undefined,'desk-clientes');const list=el(grid,'section'), ficha=el(grid,'section');
 let sel=api.clienteInicial||null, limite=30;
 function atualizar(){
  list.replaceChildren();ficha.replaceChildren();el(list,'h2','Resultados');el(ficha,'h2','Ficha do cliente');
  if(!api.pronto()){el(list,'p','Carregando cadastro e veículos da oficina.');return;}
  const clientes=api.clientes(), veiculos=api.veiculos(), ordens=api.ordens();
  const achados=buscaClientes(clientes,veiculos,input.value);el(list,'small',achados.length+' cliente(s) encontrado(s).');
  for(const [id,c] of achados.slice(0,limite)){
   const row=el(list,'div',undefined,'row');btn(row,c.nome,()=>{sel=id;atualizar();});
   if(c.telefone)el(row,'small',c.telefone);
  }
  if(achados.length>limite)btn(list,'Mostrar mais 30',()=>{limite+=30;atualizar();});
  if(!sel){el(ficha,'p','Selecione um cliente para ver veículos e ordens.');return;}
  const c=clientes.find(([id])=>id===sel)?.[1];if(!c)return;
  el(ficha,'h3',c.nome);
  for(const [label,val] of [['Contato',c.telefone],['E-mail',c.email],['Documento',c.documento],['Endereço',c.endereco]])if(val)el(ficha,'p',label+': '+val);
  if(api.edita){btn(ficha,'Editar ficha',()=>api.editar(sel,c));btn(ficha,'Cadastrar veículo',()=>api.cadastrarVeiculo(sel));}
  const carros=veiculos.filter(([,v])=>v.clienteId===sel);el(ficha,'h3','Veículos');
  if(!carros.length)el(ficha,'p','Nenhum veículo cadastrado.');
  for(const [id,v] of carros){const r=el(ficha,'div',undefined,'row');el(r,'strong',v.placa+' · '+v.marca+' '+v.modelo);if(api.edita)btn(r,'Nova OS',()=>api.novaOs(id));}
  el(ficha,'h3','Histórico recente de OS');
  const ids=new Set(carros.map(([id])=>id));
  const historial=ordens.filter(([,o])=>o.clienteId===sel||ids.has(o.veiculoId));
  if(!historial.length)el(ficha,'p','Sem OS nas ordens recentes carregadas.');
  for(const [id,o] of historial){const a=el(ficha,'div',undefined,'row');btn(a,o.data.split('-').reverse().join('/')+' · '+o.veiculo.placa+' · '+o.status,()=>api.abrir(id,o));}
 }
 input.addEventListener('input',()=>{limite=30;atualizar();});atualizar();return atualizar;
}
