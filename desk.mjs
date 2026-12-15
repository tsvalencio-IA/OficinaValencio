import {qtdFiscal,subtotalItem,chaveItem} from './nfe.mjs';
import {filtrarPatio,filtroRecebimento} from './nav-core.mjs';
import {money,total,cents} from './core.mjs';
import {respostaPecas} from './inventory.mjs';
import {quadro,fase,destinosPatio,buscarOrdens,resumoCaixa,itensDaGrade,responderOficina,dataLocal} from './desk-core.mjs';
const el=(r,t,s,c)=>{const n=document.createElement(t);if(s!==undefined)n.textContent=s;if(c)n.className=c;r.append(n);return n;};
const btn=(r,s,fn,c='alt')=>{const b=el(r,'button',s,c);b.type='button';b.addEventListener('click',fn);return b;};
const field=(r,n,t='text')=>{const i=el(el(r,'label',n),'input');i.type=t;return i;};
function stats(r,items){
 const linha=el(r,'div',undefined,'desk-stats');
 for(const [nome,valor] of items){const b=el(linha,'div',undefined,'desk-stat');el(b,'small',nome);el(b,'strong',valor);}
}
export function montarPainel(root,api){
 const header=el(root,'header',undefined,'desk-head');
 const n=el(header,'div');el(n,'small','OPERAÇÃO DA OFICINA','desk-kicker');el(n,'h1','Pátio / Ordens de serviço');
 if(api.edita)btn(header,'+ Nova OS',api.nova,'primary');
 const statsRoot=el(root,'div');
 const filtrosBox=el(root,'details',undefined,'filtros-patio');filtrosBox.open=true;
 const filtroResumo=el(filtrosBox,'summary','Recolher filtros');
 filtrosBox.addEventListener('toggle',()=>{filtroResumo.textContent=filtrosBox.open?'Recolher filtros':'Mostrar filtros';});
 const controles=el(filtrosBox,'div',undefined,'desk-filtros');
 const busca=field(controles,'Buscar por placa, modelo ou cliente','search');busca.placeholder='Ex.: FDH-3246';
 const filtro=el(el(controles,'label','Etapa'),'select');el(filtro,'option','Todas as etapas').value='';
 for(const p of quadro)el(filtro,'option',p).value=p;
 const inicio=field(controles,'Data da OS: de','date'),fim=field(controles,'Até','date');
 const estado={sem:'Sem cobrança',aberto:'Em aberto',parcial:'Pagamento parcial',vencido:'Vencido','a-compensar':'Pago, falta cair',creditado:'Creditado'};
 const financeiro=api.temFinanceiro?el(el(controles,'label','Recebimento'),'select'):null;
 if(financeiro){
  el(financeiro,'option','Todos').value='';
  for(const [k,n] of Object.entries(estado))el(financeiro,'option',n).value=k;
 }
 const filtroLinha=el(filtrosBox,'div',undefined,'actions');
 const limpar=btn(filtroLinha,'Limpar filtros',()=>{
  busca.value=filtro.value=inicio.value=fim.value='';
  if(financeiro)financeiro.value='';
  atualizar();
 });
 const estadoFiltro=el(filtroLinha,'small','');estadoFiltro.setAttribute('role','status');
 const avisoMov=el(root,'p','', 'aviso-movimento');avisoMov.setAttribute('role','status');avisoMov.setAttribute('aria-live','polite');
 const tela=el(root,'dialog',undefined,'os-ampliada');tela.setAttribute('aria-label','Card da OS maximizado');
 const corpo=el(tela,'section'),modalAviso=el(tela,'p','', 'aviso-movimento');modalAviso.setAttribute('role','status');
 const compactos=new Set(), pendentes=new Set();let osAberta='',botaoOrigem=null;
 tela.addEventListener('close',()=>{osAberta='';modalAviso.textContent='';if(botaoOrigem?.isConnected)botaoOrigem.focus();botaoOrigem=null;});
 function mensagem(t,bad=false){
  for(const x of [avisoMov,modalAviso]){x.textContent=t;x.classList.toggle('falha-movimento',bad);}
 }
 function controleStatus(host,id,o){
  if(!api.mover)return;
  const caixa=el(host,'div',undefined,'mover-card');const lab=el(caixa,'label','Mover para');
  const dest=el(lab,'select');dest.setAttribute('aria-label','Nova etapa da OS '+o.veiculo.placa);
  el(dest,'option','Escolha a etapa').value='';
  for(const status of destinosPatio)if(status!==o.status)el(dest,'option',status).value=status;
  const mover=btn(caixa,'Mover',async()=>{
   if(pendentes.has(id)||!dest.value)return;
   const novo=dest.value;pendentes.add(id);dest.disabled=true;mover.disabled=true;mensagem('Salvando a mudança de etapa…');
   try{await api.mover(id,o.status,novo);mensagem(o.veiculo.placa+' movido para '+novo+'.');}
   catch(err){mensagem(api.erro(err),true);}
   finally{pendentes.delete(id);atualizar();}
  });
  dest.disabled=pendentes.has(id);mover.disabled=true;
  dest.addEventListener('change',()=>{mover.disabled=pendentes.has(id)||!dest.value;});
 }
 function montarAmpliado(){
  if(!tela.open||!osAberta)return;
  const id=osAberta,o=api.getOrdens().find(([k])=>k===id)?.[1];
  const pendente=corpo.querySelector('.mover-card select')?.value??'';
  corpo.replaceChildren();
  const top=el(corpo,'header',undefined,'desk-head');
  el(top,'h2',o?.veiculo?.placa??'OS fora da lista carregada');
  btn(top,'Minimizar',()=>tela.close());
  if(!o)return;
  el(corpo,'p',[o.veiculo?.marca,o.veiculo?.modelo,o.cliente?.nome].filter(Boolean).join(' · '));
  el(corpo,'strong','Status atual: '+o.status);
  if(o.queixa)el(corpo,'p','Queixa: '+o.queixa);
  if(o.diagnostico)el(corpo,'p','Diagnóstico: '+o.diagnostico);
  el(corpo,'p','Orçamento: '+money(total(o.itens)));
  controleStatus(corpo,id,o);
  const select=corpo.querySelector('.mover-card select');
  if(select&&pendente&&[...select.options].some(x=>x.value===pendente)){select.value=pendente;const mover=corpo.querySelector('.mover-card button');mover.disabled=pendentes.has(id);}
  btn(corpo,'Abrir OS completa',()=>{tela.close();api.abrir(id,o);});
  if(api.visualizar)btn(corpo,'Visualizar OS',()=>{tela.close();api.visualizar(id,o);});
 }
 const resultado=el(root,'div',undefined,'desk-board');resultado.setAttribute('aria-label','Quadro de ordens de serviço');
 function atualizar(){
  statsRoot.replaceChildren();resultado.replaceChildren();montarAmpliado();
  if(!api.ready()){el(resultado,'p','Aguardando ordens do Realtime Database.');return;}
  if(financeiro)financeiro.disabled=!api.financeiroPronto();
  const temFiltro=!!(busca.value||filtro.value||inicio.value||fim.value||financeiro?.value);
  limpar.disabled=!temFiltro;
  if(inicio.value&&fim.value&&fim.value<inicio.value){estadoFiltro.textContent='A data final precisa ser igual ou posterior à inicial.';return;}
  const lista=api.getOrdens(),planos=api.temFinanceiro&&api.financeiroPronto()?api.planos():{},hoje=dataLocal();
  const visiveis=filtrarPatio(lista,{termo:busca.value,etapa:filtro.value,inicio:inicio.value,fim:fim.value,recebimento:financeiro&&!financeiro.disabled?financeiro.value:''},planos,hoje,fase);
  estadoFiltro.textContent=visiveis.length+' de '+lista.length+' OS recentes';
  const conta=f=>lista.filter(([,o])=>fase(o)===f).length;
  stats(statsRoot,[['No pátio',lista.length-conta('Entregue')],['Aguardando peças',lista.filter(([,o])=>o.status==='Aguardando peças').length],['Pronto / Caixa',conta('Pronto / Caixa')],['Entregues',conta('Entregue')]]);
  if(temFiltro&&!visiveis.length){
   el(resultado,'p','Nenhuma ordem recente corresponde à busca.');return;
  }
  for(const [i,status] of quadro.entries()){
   if(filtro.value&&filtro.value!==status)continue;
   const col=el(resultado,'section',undefined,'desk-stage');col.dataset.stage=i;
   const os=visiveis.filter(([,o])=>fase(o)===status);
   el(col,'h2',status+' · '+os.length);
   if(!os.length)el(col,'p','Sem OS nesta etapa.','desk-empty');
   for(const [id,o] of os){

    const card=el(col,'article',undefined,'desk-order');card.dataset.ordem=id;
    el(card,'strong',o.veiculo?.placa||'Sem placa');
    el(card,'span',o.cliente?.nome||'Sem cliente');
    if(o.status==='Aguardando peças')el(card,'small','Aguardando peças','desk-wait');
    const detalhe=el(card,'div',undefined,'detalhe-card');detalhe.hidden=compactos.has(id);
    el(detalhe,'span',[o.veiculo?.marca,o.veiculo?.modelo].filter(Boolean).join(' '));
    if(api.temFinanceiro&&api.financeiroPronto())el(detalhe,'small',estado[filtroRecebimento(planos[id],hoje)],'status-recebimento');
    if(o.queixa)el(detalhe,'p',o.queixa.slice(0,105));
    el(detalhe,'small','Orçamento '+money(total(o.itens)));
    controleStatus(card,id,o);
    const barra=el(card,'div',undefined,'acoes-card');
    btn(barra,'Abrir OS',()=>api.abrir(id,o));
    if(api.visualizar)btn(barra,'Visualizar OS',()=>api.visualizar(id,o));
    btn(barra,'Maximizar',ev=>{botaoOrigem=ev.currentTarget;osAberta=id;modalAviso.textContent='';tela.showModal();montarAmpliado();corpo.querySelector('button')?.focus();});
    const minimizar=btn(barra,compactos.has(id)?'Mostrar detalhes':'Minimizar',()=>{
     if(compactos.has(id))compactos.delete(id);else compactos.add(id);
     detalhe.hidden=compactos.has(id);minimizar.textContent=detalhe.hidden?'Mostrar detalhes':'Minimizar';
     minimizar.setAttribute('aria-expanded',String(!detalhe.hidden));
    });minimizar.setAttribute('aria-expanded',String(!detalhe.hidden));
   }
  }
 }
 busca.addEventListener('input',atualizar);for(const f of [filtro,inicio,fim,financeiro])f?.addEventListener('change',atualizar);
 el(root,'p','O quadro mostra até as 100 OS mais recentes do banco.','desk-foot');
 atualizar();return atualizar;
}
export function montarItens(root,itens,editavel){
 el(root,'h2','Peças e mão de obra');
 const tabela=el(root,'table',undefined,'grade-os'), header=el(el(tabela,'thead'),'tr');
 for(const k of ['Tipo','Descrição','Qtd.','Unitário','Subtotal','Ação'])el(header,'th',k);
 const body=el(tabela,'tbody'),panel=el(root,'div',undefined,'actions');
 const totais=el(panel,'strong','Total: '+money(0));
 const xmlPorLinha=new WeakMap();
 const ficha=row=>Object.fromEntries(Array.from(row.querySelectorAll('[data-col]')).map(i=>[i.dataset.col,i.value]));
 const linhas=()=>Array.from(body.querySelectorAll('tr')).map(row=>({...ficha(row),nf:xmlPorLinha.get(row)}));
 const atualizar=()=>{
  let soma=0;
  for(const [i,row] of Array.from(body.children).entries()){
   const d=ficha(row);let calc;
   try{calc=subtotalItem({centavos:cents(d.valor),qtd:d.qtd});}catch{calc=null;}
   if(calc!==null)soma+=calc;row.querySelector('[data-sub]').textContent=calc===null?'—':money(calc);
  }
  totais.textContent='Total: '+money(soma);
 };
 function nova(d={}){
  if(body.children.length>=60)return;
  const row=el(body,'tr');if(d.nf)xmlPorLinha.set(row,d.nf);const cd=label=>{const td=el(row,'td');td.dataset.label=label;return td;};
  const tipo=el(cd('Tipo'),'select');tipo.dataset.col='tipo';tipo.setAttribute('aria-label','Tipo do item');
  for(const [v,n] of [['P','Peça'],['S','Serviço']])el(tipo,'option',n).value=v;tipo.value=d.tipo??'P';
  const addCampo=(k,l,v)=>{const i=el(cd(l),'input');i.dataset.col=k;i.setAttribute('aria-label',l);i.value=v;return i;};
  addCampo('desc','Descrição',d.desc??'').maxLength=120;
  if(d.nf){tipo.disabled=true;el(row.children[1],'small','NF-e '+d.nf.numero+' · '+d.nf.fornecedor+' · '+d.nf.unidade+' · Custo fiscal '+money(d.nf.custoXmlCentavos),'xml-origem');}
  const qtd=addCampo('qtd','Quantidade',d.qtd??'1');qtd.type='number';qtd.min='0.0001';qtd.max='9999.9999';qtd.step='0.0001';
  addCampo('valor','Valor unitário (R$)',d.centavos==null?'':(d.centavos/100).toFixed(2).replace('.',',')).inputMode='decimal';
  const sub=cd('Subtotal');sub.dataset.sub='';
  const remove=btn(cd('Ação'),'Remover',()=>{row.remove();atualizar();});remove.disabled=!editavel;
  for(const i of row.querySelectorAll('[data-col]'))i.disabled=!editavel||(!!d.nf&&i.dataset.col==='tipo');
  atualizar();
 }
 for(const i of Object.values(itens??{}))nova(i);
 if(!body.children.length&&editavel)nova();
 if(editavel)btn(panel,'+ Adicionar item',()=>nova());
 tabela.addEventListener('input',atualizar);
 const ler=()=>itensDaGrade(linhas());
 ler.chaves=()=>new Set(linhas().map(chaveItem).filter(Boolean));
 ler.adicionar=novos=>{
  const rows=[...body.children],blank=rows.length===1&&!ficha(rows[0]).desc.trim()&&!ficha(rows[0]).valor.trim();
  const ch=ler.chaves(), dentro=novos.filter(n=>{const k=chaveItem(n);if(ch.has(k))return false;ch.add(k);return true;});
  if(body.children.length-(blank?1:0)+dentro.length>60)throw Error('A OS comporta até 60 itens. Selecione menos peças.');
  if(blank&&dentro.length)rows[0].remove();
  for(const item of dentro)nova(item);
  return dentro.length;
 };
 return ler;
}
export function montarCaixa(root,api){
 const cap=el(root,'header',undefined,'desk-head');const b=el(cap,'div');el(b,'small','ACESSO RESTRITO AO GESTOR GERAL','desk-kicker');el(b,'h1','Financeiro / Caixa');
 el(root,'p','Recebimentos e despesas efetivamente lançados. Orçamento não é recebimento. Não substitui a DRE contábil.');
 const filtros=el(root,'div',undefined,'desk-filtros');
 const hoje=dataLocal(),ini=field(filtros,'De','date'),fim=field(filtros,'Até','date');ini.value=hoje.slice(0,7)+'-01';fim.value=hoje;
 const st=el(root,'div');
 const form=el(root,'form',undefined,'desk-fin-form');el(form,'h2','Novo lançamento');
 const grade=el(form,'div',undefined,'desk-filtros');
 const tipo=el(el(grade,'label','Tipo'),'select');el(tipo,'option','Recebimento').value='recebimento';el(tipo,'option','Despesa').value='despesa';
 const data=field(grade,'Data','date');data.required=true;data.value=hoje;
 const valor=field(grade,'Valor (R$)');valor.inputMode='decimal';valor.required=true;
 const meio=el(el(grade,'label','Forma'),'select');for(const s of ['Pix','Dinheiro','Cartão','Transferência','Outro'])el(meio,'option',s).value=s;
 const ordem=el(el(form,'label','Vincular OS (opcional)'),'select');
 const desc=field(form,'Descrição');desc.maxLength=120;desc.required=true;
 const salvar=el(form,'button','Registrar no caixa');
 const list=el(root,'section');const erro=el(form,'p');erro.setAttribute('role','status');
 function atualizar(){
  const antes=ordem.value;ordem.replaceChildren();el(ordem,'option','Sem vínculo').value='';
  for(const [id,o] of api.getOrdens())el(ordem,'option',o.veiculo.placa+' · '+o.cliente.nome+' · '+o.data).value=id;
  ordem.value=antes;
  st.replaceChildren();list.replaceChildren();el(list,'h2','Lançamentos');
  salvar.disabled=!api.ready();
  if(!api.ready()){el(list,'p','Não foi possível consultar os lançamentos do caixa ainda.');return;}
  if(!ini.value||!fim.value||fim.value<ini.value){el(list,'p','Ajuste o período.');return;}
  const r=resumoCaixa(api.getCaixa(),ini.value,fim.value);
  stats(st,[['Recebimentos',money(r.entrada)],['Despesas',money(r.saida)],['Saldo do período',money(r.saldo)]]);
  if(!r.linhas.length)el(list,'p','Nenhum lançamento registrado no período.');
  for(const [id,d] of [...r.linhas].sort((a,b)=>b[1].data.localeCompare(a[1].data)||b[0].localeCompare(a[0]))){
   const row=el(list,'div',undefined,'row');el(row,'strong',d.descricao+' · '+money(d.centavos));
   el(row,'p',[d.data.split('-').reverse().join('/'),d.tipo==='recebimento'?'Recebimento':'Despesa',d.forma,d.ordemId?'OS '+d.ordemId:''].filter(Boolean).join(' · '));
  }
 }
 ini.addEventListener('change',atualizar);fim.addEventListener('change',atualizar);
 let gravando=false;
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(gravando||!api.ready())return;
  try{
   const centavos=cents(valor.value),descricao=desc.value.trim();
   if(!descricao||centavos<=0)throw Error('Preencha a descrição e um valor positivo.');
   gravando=true;configuraTemporario();
   await api.lancar({tipo:tipo.value,data:data.value,centavos,forma:meio.value,descricao,...(ordem.value?{ordemId:ordem.value}:{})});
   valor.value='';desc.value='';erro.textContent='Lançamento registrado no Realtime Database.';
  }catch(e){erro.textContent=api.erro(e);}
  finally{gravando=false;salvar.disabled=!api.ready();}
 });
 function configuraTemporario(){salvar.disabled=true;erro.textContent='Registrando…';}
 atualizar();return atualizar;
}
export function montarAssistente(root,api){
 el(root,'small','CONSULTAS INTERNAS AO REALTIME DATABASE','desk-kicker');
 el(root,'h1','Assistente da oficina');
 el(root,'p','Consulta os dados da oficina sem enviá-los para fora. Responde apenas às consultas que consegue verificar.');
 const form=el(root,'form'),q=field(form,'O que você quer consultar?');q.required=true;q.placeholder='Ex.: quanto recebemos este mês?';
 el(form,'button','Consultar');
 const out=el(root,'p',undefined,'desk-answer');out.setAttribute('role','status');out.setAttribute('aria-live','polite');
 const exemplos=el(root,'div',undefined,'actions');
 for(const pergunta of ['Quantas OS estão no pátio?','Quais aguardam peças?','Quanto recebemos hoje?']){
  if(!api.isAdmin&&pergunta.includes('recebemos'))continue;
  btn(exemplos,pergunta,()=>{q.value=pergunta;form.requestSubmit();});
 }
 form.addEventListener('submit',e=>{e.preventDefault();
 const texto=q.value.trim();
 const busca=texto.match(/^(?:onde (?:eu )?comprei|quanto (?:eu )?paguei|pesquisar no estoque|histórico (?:da peça|de compras)|estoque de|peças (?:aplicadas|usadas) em)\s+(.+?)[?!.]*$/i);
 if(busca){out.textContent=api.estoquePronto()?respostaPecas(api.getEstoque(),busca[1]):'O estoque ainda não está disponível.';return;}
 out.textContent=responderOficina(q.value,{ordens:api.getOrdens(),movimentos:api.getCaixa(),hoje:dataLocal(),financeiroDisponivel:api.isAdmin&&api.caixaPronto(),ordensDisponiveis:api.osProntas()});});
}
