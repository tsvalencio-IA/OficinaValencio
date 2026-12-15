import {etapas,cents,money,lerItens,total,comparar,confereFirebaseOficina} from './core.mjs';
import {funcoesEquipe,validaFuncionario,alteracaoEquipe,cadastrarEquipe} from './staff.mjs';
import {firebaseConfig} from './config.mjs';
import {statusOS,dataLocal,alterarStatusPatio,deveBloquearEnterOS,resumirPainelOficina} from './desk-core.mjs';
import {montarPainel,montarItens,montarCaixa,montarAssistente} from './desk.mjs';
import {montarEstoque,chavePeca,movimenta} from './inventory.mjs';
import {montarClientes,montarNFe,normaliza} from './cadastro-nfe.mjs';
import {subtotalItem} from './nfe.mjs';
import {montarRecebiveis} from './recebiveis.mjs';
import {montarImportacaoPDF} from './importar-pdf.mjs';
import {historicoLocal,pesquisaGeral} from './nav-core.mjs';
const navegacao=historicoLocal();
const modoOficina=document.documentElement.dataset.ambienteOficina??'producao';
let editorAlterado=false;
const $=id=>document.getElementById(id);
function add(root,tag,value,cls){const el=document.createElement(tag);if(value!==undefined)el.textContent=value;if(cls)el.className=cls;root.append(el);return el;}
const title={dashboard:'Dashboard',clientes:'Ficha do cliente',patio:'Pátio / OS',cadastro:'Clientes',veiculos:'Veículos',ordens:'Ordens de serviço',importarPDF:'Importar PDF de OS',cotacoes:'Cotação de peças',estoque:'Estoque',caixa:'Caixa',recebiveis:'Financeiro / Boletos',assistente:'IA interna',perfil:'Configurações',equipe:'Equipe'};
const fields={
 clientes:[['nome','Nome'],['telefone','Telefone / WhatsApp','tel',false],['documento','CPF/CNPJ','text',false],['email','E-mail','email',false],['endereco','Endereço','text',false]],
 veiculos:[['clienteId','Cliente','select'],['tipo','Tipo de veículo'],['marca','Marca'],['modelo','Modelo'],['placa','Placa'],['ano','Ano','text',false],['km','Quilometragem','number',false]],
 ordens:[['veiculoId','Veículo / cliente','select'],['data','Data de realização','date'],['status','Status','select'],['km','Quilometragem na realização','number',false],['queixa','Queixa','textarea',false],['diagnostico','Diagnóstico','textarea',false],['linhas','Itens da OS','textarea']],
 cotacoes:[['ordemId','Ordem de serviço (opcional)','select',false],['referencia','Referência exata (peça avulsa e kit usam códigos diferentes)'],['descricao','Peça ou kit'],['fornecedor','Fornecedor'],['preco','Preço unitário (deixe vazio se pendente)','text',false]],
 perfil:[['nome','Nome no cabeçalho'],['telefone','Telefone','tel',false],['endereco','Endereço','text',false],['pix','Chave Pix','text',false]]
};
let painelAtualiza=null,lerGrade=null,estoquePref=null,cotacaoDaOS=null,atualizaRecebimentoOS=null;
const centrais=new Set(['dashboard','patio','caixa','assistente','estoque','cadastro','recebiveis','importarPDF']);
let active='patio', editing='', demo=false, ds={}, db, sdk, auth, user, role, stops=[], roleStop, busy=false, equipeBusy=false, generation=0;
const memory={};
const canEdit=()=>demo||['gestor','superadmin'].includes(role);
function notice(msg,bad=false){$('aviso').textContent=msg;$('aviso').classList.toggle('error',bad);}
function clearSession(){fecharRecebimentoOS();if($('previa-os')?.open)$('previa-os').close();$('previa-os')?.replaceChildren();navegacao.limpar();editorAlterado=false;$('gestor').classList.remove('maximizado');if($('expandir-modulo')){$('expandir-modulo').setAttribute('aria-pressed','false');$('expandir-modulo').textContent='Maximizar';}if($('pesquisa-geral')?.open)$('pesquisa-geral').close();$('busca-geral-itens')?.replaceChildren();if($('busca-geral-campo'))$('busca-geral-campo').value='';$('centro').replaceChildren();$('editor').replaceChildren();$('lista').replaceChildren();painelAtualiza=null;lerGrade=null;estoquePref=null;stops.splice(0).forEach(fn=>fn());ds={};user=null;role=null;editing='';generation++;$('gestor').hidden=true;$('sair').hidden=true;$('entrada').hidden=false;$('imprimir').replaceChildren();$('imprimir').hidden=true;}
function safeError(e){const c=String(e?.code??'');return c.includes('permission')||c.includes('PERMISSION_DENIED')?'Acesso negado pelas regras da oficina.':c.startsWith('auth/')?'Não foi possível entrar. Confira a conta e a senha.':'Não foi possível concluir. Confira a conexão e a configuração.';}
const records=(key)=>Object.entries(ds[key]??{}).reverse();
const cliente=id=>ds.clientes?.[id];
const veiculo=id=>ds.veiculos?.[id];
function ordensParaPatio(){
 return records('ordens').map(([id,o])=>{
  const placa=placaAtualOS(o);
  return [id,placa&&placa!==o.veiculo?.placa?{...o,veiculo:{...o.veiculo,placa}}:o];
 });
}
function placaAtualOS(o){
 const cadastrado=o?.veiculoId?veiculo(o.veiculoId):null;
 return (o?.clienteId&&cadastrado?.clienteId===o.clienteId&&cadastrado.placa?.trim())||o?.veiculo?.placa||'';
}
function actions(root,name,fn){const b=add(root,'button',name,'alt');b.type='button';b.addEventListener('click',fn);return b;}
function options(name){
 if(name==='clienteId')return records('clientes').map(([id,r])=>[id,r.nome]);
 if(name==='veiculoId')return records('veiculos').filter(([,r])=>cliente(r.clienteId)).map(([id,r])=>[id,r.placa+' · '+r.modelo+' · '+cliente(r.clienteId).nome]);
 if(name==='status')return statusOS.map(s=>[s,s]);
 if(name==='ordemId')return records('ordens').map(([id,r])=>[id,r.veiculo.placa+' · '+r.data]);
 return [];
}
function fillSelect(el,name,val){el.replaceChildren();add(el,'option','Selecione').value='';for(const [key,label] of options(name))add(el,'option',label).value=key;if(val&&![...el.options].some(o=>o.value===val))add(el,'option','Registro fora da lista atual').value=val;el.value=val??'';}
function loadEditor(key,{id='',registro,os='',voltando=false}={}){
 fecharRecebimentoOS();
 cotacaoDaOS=key==='cotacoes'?os:null;
 if(!voltando)navegacao.ir({key,id,os:key==='cotacoes'?os:''});
 const anterior=navegacao.anterior(),voltar=$('voltar-modulo');
 if(voltar){voltar.disabled=!anterior;voltar.title=anterior?'Voltar para '+(title[anterior.key]??'a tela anterior'):'Você está na primeira tela';}
 if($('modulo-atual'))$('modulo-atual').textContent=title[key]??'';
 active=key;editing=key==='cadastro'?'':id;editorAlterado=false;$('busca').value='';painelAtualiza=null;
 const seletorMobile=$('secoes-mobile');if(seletorMobile&&[...seletorMobile.options].some(o=>o.value===key))seletorMobile.value=key;else if(seletorMobile&&key==='clientes')seletorMobile.value='cadastro';
 $('centro').replaceChildren();$('centro').hidden=!centrais.has(key);$('workspace').hidden=centrais.has(key);
 for(const [k,b] of [...$('secoes').querySelectorAll('button')].map(b=>[b.dataset.modulo,b])){
  if(k===key)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
 }
 if(!centrais.has(key)){renderEditor(registro??(id?ds[key]?.[id]:null)??(key==='perfil'?(ds.perfil??{}):key==='cotacoes'&&cotacaoDaOS?{ordemId:cotacaoDaOS}:{}));renderList();return;}
 const root=$('centro');
 const base={getOrdens:()=>records('ordens'),getCaixa:caixaComCreditos,getEstoque:()=>records('estoque'),edita:canEdit(),erro:e=>e?.code?safeError(e):e?.message||'Não foi possível confirmar a gravação.'};
 if(key==='dashboard'){
  $('centro').setAttribute('aria-label','Resumo da oficina');
  painelAtualiza=()=>renderDashboard(root);painelAtualiza();
 }
 if(key==='cadastro')painelAtualiza=montarClientes(root,{...base,clienteInicial:id,pronto:()=>ds.clientes!==undefined&&ds.veiculos!==undefined,clientes:()=>records('clientes'),veiculos:()=>records('veiculos'),ordens:()=>records('ordens'),novo:()=>loadEditor('clientes'),editar:(id,c)=>loadEditor('clientes',{id,registro:c}),cadastrarVeiculo:id=>{loadEditor('veiculos');renderEditor({clienteId:id});},novaOs:id=>{loadEditor('ordens');renderEditor({veiculoId:id});},abrir:(id,o)=>loadEditor('ordens',{id,registro:o})});
 if(key==='importarPDF'&&canEdit()&&!demo)montarImportacaoPDF(root,{pronto:()=>ds.clientes!==undefined&&ds.veiculos!==undefined&&ds.ordens!==undefined,clientes:()=>records('clientes'),veiculos:()=>records('veiculos'),ordens:()=>records('ordens'),abrir:(id,o)=>loadEditor('ordens',{id,registro:o}),cadastro:()=>loadEditor('cadastro'),cadastrarVeiculo:salvarVeiculoImportado,prepararOS:(id,pdf)=>{loadEditor('ordens');renderEditor({veiculoId:id,data:pdf.data,km:pdf.km,queixa:pdf.queixa,diagnostico:pdf.diagnostico,itens:pdf.itens});editorAlterado=true;notice('Confira a nova ordem e clique em Salvar. O PDF não registrou pagamento.');}});
 if(key==='patio')painelAtualiza=montarPainel(root,{...base,getOrdens:ordensParaPatio,mover:!demo&&canEdit()?moverNoPatio:null,temFinanceiro:role==='superadmin',financeiroPronto:()=>ds.recebiveis!==undefined,planos:()=>ds.recebiveis??{},ready:()=>demo||ds.ordens!==undefined,nova:()=>{loadEditor('ordens');},abrir:(id,o)=>loadEditor('ordens',{id,registro:o}),visualizar:(id,o)=>visualizarOS(o,id)});
 if(key==='recebiveis'&&role==='superadmin')painelAtualiza=montarRecebiveis(root,{pronto:()=>ds.recebiveis!==undefined&&ds.ordens!==undefined&&ds.caixa!==undefined,ordens:()=>records('ordens'),planos:()=>records('recebiveis'),mudar:gravarRecebivel});
 if(key==='caixa'&&role==='superadmin')painelAtualiza=montarCaixa(root,{...base,ready:()=>ds.caixa!==undefined&&ds.recebiveis!==undefined,lancar:gravarCaixa});
 if(key==='assistente')montarAssistente(root,{...base,isAdmin:role==='superadmin',osProntas:()=>ds.ordens!==undefined,caixaPronto:()=>ds.caixa!==undefined&&ds.recebiveis!==undefined,estoquePronto:()=>ds.estoque!==undefined});
 if(key==='estoque'){painelAtualiza=montarEstoque(root,{...base,pronto:()=>ds.estoque!==undefined,pecas:()=>records('estoque'),veiculos:()=>records('veiculos'),gravar:gravarEstoque},estoquePref??{});estoquePref=null;}
}
function renderDashboard(root){
 root.replaceChildren();
 add(root,'small','OPERAÇÃO DA OFICINA','desk-kicker');add(root,'h1','Dashboard');
 const org=add(root,'section',undefined,'desk-stats');
 const card=(titulo,valor,sub)=>{const bol=add(org,'article',undefined,'desk-panel card');add(bol,'small',titulo);add(bol,'strong',valor);add(bol,'p',sub);};
 const gestor=role==='superadmin'&&!demo;
 const r=resumirPainelOficina({ordens:records('ordens'),estoque:ds.estoque===undefined?null:records('estoque'),recebiveis:!gestor||ds.recebiveis===undefined?null:records('recebiveis'),hoje:dataLocal()});
 card('No pátio agora',ds.ordens===undefined&&!demo?'—':String(r.emPatio),'OS recentes ainda não entregues');
 if(!demo)card('Estoque crítico',r.criticas===null?'—':String(r.criticas),'Peças abaixo do mínimo cadastrado');
 if(gestor){
  card('Faturamento em OS',ds.ordens===undefined?'—':money(r.faturamento),'OS prontas ou entregues neste mês, não é saldo de caixa');
  card('Títulos vencidos',r.vencidas===null?'—':String(r.vencidas),'Parcelas vencidas com saldo');
 }
 const nav=add(root,'div',undefined,'actions');
 actions(nav,'Abrir Pátio',()=>loadEditor('patio'));
 if(!demo)actions(nav,'Estoque de peças',()=>loadEditor('estoque'));
 if(gestor){actions(nav,'Financeiro / Boletos',()=>loadEditor('recebiveis'));actions(nav,'Caixa',()=>loadEditor('caixa'));}
 const area=add(root,'section');add(area,'h2','Histórico por placa, serviço ou peça');
 const filtro=add(area,'input');filtro.type='search';filtro.placeholder='Placa, serviço ou peça';filtro.setAttribute('aria-label','Filtrar histórico de OS');
 const lista=add(area,'div');
 const desenhar=()=>{
  const q=normaliza(filtro.value.trim());
  const termos=q.split(/\s+/).filter(Boolean);
  lista.replaceChildren();
  const recentes=records('ordens').filter(([,o])=>{
   const texto=normaliza([placaAtualOS(o),o.veiculo?.placa,o.cliente?.nome,o.queixa,...Object.values(o.itens??{}).map(i=>i.desc)].join(' '));
   return termos.every(t=>texto.includes(t)||texto.replace(/-/g,'').includes(t.replace(/-/g,'')));
  }).slice(0,8);
  if(!recentes.length)add(lista,'p',ds.ordens===undefined&&!demo?'Carregando as OS autorizadas…':'Nenhuma OS encontrada.');
  for(const [id,o] of recentes){
   const linha=add(lista,'div',undefined,'row');add(linha,'span',[placaAtualOS(o),(o.cliente?.nome??''),o.status].filter(Boolean).join(' · '));
   actions(linha,'Abrir OS',()=>loadEditor('ordens',{id,registro:o}));
  }
 };
 filtro.addEventListener('input',desenhar);desenhar();
}
async function moverNoPatio(id,antes,depois){
 if(!user||!canEdit()||demo)throw Error('Seu acesso não permite movimentar a OS.');
 const uid=user.uid,gen=generation;
 const ref=sdk.ref(db,'oficina/ordens/'+id);
 const info=await sdk.runTransaction(ref,atual=>{
  if(gen!==generation||user?.uid!==uid)throw Error('Sua sessão foi encerrada.');
  return alterarStatusPatio(atual,antes,depois,uid,sdk.serverTimestamp());
 },{applyLocally:false});
 if(!info.committed)throw Error('O Realtime Database não confirmou a movimentação.');
}
function caixaComCreditos(){
 const linhas=records('caixa');
 for(const [id,p] of records('recebiveis'))for(const item of Object.values(p.parcelas??{})){
  for(const [eid,x] of Object.entries(item.pagamentos??{}))if(x.creditadoEm)linhas.push(['credito-'+eid,{ordemId:id,tipo:'recebimento',data:x.creditadoEm,centavos:x.centavos,forma:x.forma,descricao:'Crédito confirmado · '+x.pagador}]);
 }
 return linhas;
}
async function gravarRecebivel(id,alterar){
 if(!user||role!=='superadmin'||ds.recebiveis===undefined||ds.caixa===undefined)throw Error('Só o gestor geral pode alterar cobranças.');
 const uid=user.uid;
 const r=await sdk.runTransaction(sdk.ref(db,'oficina/recebiveis/'+id),ant=>{
  if(!ant&&records('caixa').some(([,m])=>m.ordemId===id&&m.tipo==='recebimento'))throw Error('A OS já tem um recebimento manual no caixa. Confira antes de criar outra cobrança.');
  return alterar(ant,{updatedAt:sdk.serverTimestamp(),updatedBy:uid});
 },{applyLocally:false});
 if(!r.committed)throw Error('Alteração não confirmada pelo Firebase.');
}
async function salvarVeiculoImportado(dados){
 if(!user||!canEdit()||demo||!ds.clientes?.[dados.clienteId])throw Error('Selecione um cliente existente.');
 if(records('veiculos').some(([,v])=>v.placa===dados.placa))throw Error('A placa já está cadastrada.');
 const novo=sdk.push(sdk.ref(db,'oficina/veiculos')),gen=generation;
 await sdk.set(novo,{...dados,updatedAt:sdk.serverTimestamp(),updatedBy:user.uid});
 if(gen!==generation)throw Error('Sessão encerrada. O veículo pode ter sido cadastrado.');
 ds.veiculos={...ds.veiculos,[novo.key]:dados};
 return novo.key;
}
async function gravarCaixa(dados){
 if(!user||role!=='superadmin')throw Error('Só o gestor geral pode movimentar o caixa.');
 if(dados.tipo==='recebimento'&&dados.ordemId&&ds.recebiveis?.[dados.ordemId])throw Error('Esta OS já tem cobrança. Registre o pagamento e confirme o crédito em Financeiro / Boletos.');
 if(dados.data>dataLocal())throw Error('Não registre um recebimento ou despesa com data futura.');
 await sdk.set(sdk.push(sdk.ref(db,'oficina/caixa')),{...dados,updatedAt:sdk.serverTimestamp(),updatedBy:user.uid});
}
async function gravarEstoque(dados){
 if(!user||!canEdit()||demo||ds.estoque===undefined)throw Error('Sem acesso atual ao estoque.');
 const uid=user.uid,gen=generation;
 const key=await chavePeca(dados.referencia);
 if(gen!==generation||user.uid!==uid)throw Error('Sua sessão mudou. Entre novamente.');
 const ref=sdk.ref(db,'oficina/estoque/'+key);
 const id=sdk.push(sdk.child(ref,'movimentos')).key;
 const r=await sdk.runTransaction(ref,p=>movimenta(p,dados,id,uid,sdk.serverTimestamp()),{applyLocally:false});
 if(!r.committed)throw Error('Movimentação não confirmada.');
}
function renderEditor(existing={}){
 if(active==='equipe'){renderEquipeEditor();return;}
 const f=$('editor');editorAlterado=false;lerGrade=null;f.replaceChildren();$('titulo').textContent=title[active]+(editing?' · editar':'');
 $('busca-wrap').hidden=active==='perfil';
 if(active==='clientes')actions(add(f,'div',undefined,'actions'),'Voltar à pesquisa de clientes',()=>loadEditor('cadastro'));
 if(active==='cotacoes'&&cotacaoDaOS){const o=ds.ordens?.[cotacaoDaOS];const linha=add(f,'div',undefined,'os-cotacao');add(linha,'strong','Cotação da OS · '+(o?.veiculo.placa??cotacaoDaOS));if(o)actions(linha,'Voltar à OS',()=>{const id=cotacaoDaOS;if(permiteSair())loadEditor('ordens',{id,registro:o});});}
 for(const [name,label,kind='text',needed=true] of fields[active]){
  if(name==='linhas')continue;
  const l=add(f,'label',label);const el=add(l,kind==='textarea'||kind==='select'?kind:'input');
  el.name=name;el.required=needed;el.disabled=!canEdit();el.maxLength=name==='linhas'?9500:(kind==='textarea'?2000:180);
  if(el.tagName==='INPUT')el.type=kind;
  if(kind==='number'){el.min='0';el.max='9999999';el.step='1';}
  if(name==='linhas')el.placeholder='P; Filtro de óleo; 1; 30,00\nS; Mão de obra; 1; 50,00';
  let v=existing[name]??(name==='data'?dataLocal():undefined);
  if(name==='linhas'&&existing.itens)v=Object.values(existing.itens).map(i=>[i.tipo,i.desc,i.qtd,(i.centavos/100).toFixed(2)].join('; ')).join('\n');
  if(name==='preco'&&existing.centavos>=0)v=(existing.centavos/100).toFixed(2);
  if(kind==='select'){
   fillSelect(el,name,v??(name==='status'?'Triagem':''));
   if(name==='veiculoId'||name==='clienteId'){
    const filtro=add(l,'input');filtro.type='search';filtro.placeholder=name==='veiculoId'?'Filtrar pela placa ou nome do cliente':'Filtrar pelo nome do cliente';
    filtro.setAttribute('aria-label',filtro.placeholder);
    l.insertBefore(filtro,el);
    const reaplica=()=>{const t=normaliza(filtro.value),escolhido=el.value;fillSelect(el,name,escolhido);for(const op of el.options){op.hidden=!!t&&!!op.value&&op.value!==escolhido&&!normaliza(op.textContent).includes(t)&&!normaliza(op.textContent).replace(/-/g,'').includes(t.replace(/-/g,''));}};
    filtro.addEventListener('input',reaplica);
   }
  }
  else el.value=v??'';
 }
 if(active==='ordens'){
  if(editing&&role==='superadmin'&&!demo&&ds.ordens?.[editing]){const idReceber=editing;actions(add(f,'div',undefined,'os-cotacao'),'Receber nesta OS',()=>abrirRecebimentoOS(idReceber));}
  if(editing&&ds.ordens?.[editing])actions(add(f,'div',undefined,'os-cotacao'),'Visualizar OS salva',()=>visualizarOS(ds.ordens[editing],editing));
  if(editing)actions(add(f,'div',undefined,'os-cotacao'),'Cotar peças desta OS',()=>{if(permiteSair())loadEditor('cotacoes',{os:editing});});
  const grade=montarItens(f,existing.itens,canEdit());lerGrade=grade;
  if(canEdit())montarNFe(f,grade);
 }
 if(active==='cotacoes')add(f,'p','O comparador agrupa apenas pela referência que você informou. Confira a equivalência antes de usar o menor preço.');
 if(canEdit()&&(active!=='perfil'||demo||role==='superadmin')){
  const row=add(f,'div',undefined,'actions');const b=add(row,'button',active==='ordens'?'Salvar OS':'Salvar');b.type='submit';b.disabled=busy;
  if(editing)actions(row,'Cancelar edição',()=>loadEditor(active));
 }
}
function edit(id,r){if(!permiteSair())return;loadEditor(active,{id,registro:r,os:cotacaoDaOS??''});$('titulo').scrollIntoView({block:'start'});}
function renderDocumentoOS(box,o,id){
 box.replaceChildren();
 const head=add(box,'header',undefined,'print-head');
 const oficina=o.oficina??{};
 const nome=oficina.nome||'Auto Elétrico e Mecânica Valêncio';
 if(nome==='Auto Elétrico e Mecânica Valêncio'){add(head,'small','AUTO ELÉTRICO E MECÂNICA','print-brand');add(head,'h1','VALÊNCIO');}
 else add(head,'h1',nome);
 add(head,'strong','ORDEM DE SERVIÇO','print-doc');
 if(oficina.telefone)add(head,'p',oficina.telefone);
 const c=add(box,'div',undefined,'cliente');add(c,'small','CLIENTE','print-caption');add(c,'strong',o.cliente.nome);if(o.cliente.telefone)add(c,'div',o.cliente.telefone);
 const vg=add(box,'div',undefined,'print-vehicle'),v=o.veiculo;
 for(const [key,value] of [['TIPO',v.tipo],['MARCA',v.marca],['MODELO',[v.modelo,v.ano].filter(Boolean).join(' ')],['PLACA',placaAtualOS(o)],['KM',o.km?Number(o.km).toLocaleString('pt-BR'):'—']]){
  const dt=add(vg,'div');add(dt,'small',key,'print-caption');add(dt,'strong',value||'—');
 }
 add(box,'p','Realização: '+o.data.split('-').reverse().join('/')+(o.status?' · '+o.status:''),'print-data');
 if(o.queixa)add(box,'p','Queixa: '+o.queixa,'print-note');if(o.diagnostico)add(box,'p','Diagnóstico: '+o.diagnostico,'print-note');
 for(const [tipo,label] of [['P','Peças e materiais'],['S','Serviços e mão de obra']]){
  const items=Object.values(o.itens??{}).filter(i=>i.tipo===tipo);if(!items.length)continue;
  add(box,'h3',label);const t=add(box,'table'), th=add(add(t,'thead'),'tr');
  for(const h of ['DESCRIÇÃO','QTD.','UNITÁRIO','SUBTOTAL'])add(th,'th',h);
  const body=add(t,'tbody');for(const i of items){const tr=add(body,'tr');for(const value of [i.desc,i.qtd.toLocaleString('pt-BR',{maximumFractionDigits:4}),money(i.centavos),money(subtotalItem(i))])add(tr,'td',value);}
 }
 const p=add(box,'div',undefined,'pix');const totalRow=add(p,'div',undefined,'print-total');
 add(totalRow,'strong',oficina.pix?'PAGAMENTO VIA PIX':'VALOR TOTAL');add(totalRow,'b',money(total(o.itens)));
 if(oficina.pix){
  const key=add(p,'div',undefined,'print-pix');add(key,'small',oficina.pix.includes('@')?'CHAVE PIX | E-MAIL':'CHAVE PIX','print-caption');add(key,'strong',oficina.pix);
 }
 const ass=add(box,'div',undefined,'print-sign');add(ass,'span','Assinatura: _________________________________');
 const rodape=add(box,'div',undefined,'print-foot');add(rodape,'span',oficina.endereco||'OS '+id.slice(-8).toUpperCase());add(rodape,'strong','by thIAguinho Soluções');
}
function printOrder(o,id){
 const box=$('imprimir');
 renderDocumentoOS(box,o,id);box.hidden=false;
 const anterior=document.title;document.title='OS-'+(placaAtualOS(o)||'SEM-PLACA')+'-'+o.data;
 try{window.print();}finally{box.hidden=true;box.replaceChildren();document.title=anterior;}
}
function visualizarOS(o,id){
 let modal=$('previa-os');
 if(!modal){
  modal=add(document.body,'dialog',undefined,'previa-os');
  modal.id='previa-os';modal.setAttribute('aria-label','Visualização da OS');
  modal.addEventListener('close',()=>modal.replaceChildren());
 }
 modal.replaceChildren();
 const topl=add(modal,'div',undefined,'actions previa-os-acoes');
 add(topl,'strong','Visualizar OS');
 const fechar=actions(topl,'Fechar',()=>modal.close());
 actions(topl,'Imprimir / PDF',()=>{modal.close();printOrder(o,id);});
 const doc=add(modal,'article',undefined,'previa-os-documento');
 renderDocumentoOS(doc,o,id);
 modal.showModal();fechar.focus();
}
function fecharRecebimentoOS(){
 atualizaRecebimentoOS=null;const modal=$('recebimento-os');
 if(modal?.open)modal.close();modal?.replaceChildren();
}
function abrirRecebimentoOS(id){
 if(demo||role!=='superadmin'||active!=='ordens'||editing!==id||!ds.ordens?.[id])return;
 if(editorAlterado){notice('Salve as mudanças da OS antes de registrar o recebimento.',true);return;}
 fecharRecebimentoOS();
 let modal=$('recebimento-os');
 if(!modal){
  modal=add(document.body,'dialog',undefined,'previa-os');
  modal.id='recebimento-os';modal.setAttribute('aria-label','Recebimento da OS');
  modal.addEventListener('close',()=>{if(modal.open)return;atualizaRecebimentoOS=null;modal.replaceChildren();});
 }
 const top=add(modal,'div',undefined,'actions previa-os-acoes');
 add(top,'strong','Receber nesta OS');const fechar=actions(top,'Fechar',fecharRecebimentoOS);
 const sec=add(modal,'section');
 atualizaRecebimentoOS=montarRecebiveis(sec,{
  ordemInicial:id,
  pronto:()=>ds.recebiveis!==undefined&&ds.caixa!==undefined&&!!ds.ordens?.[id],
  ordens:()=>ds.ordens?.[id]?[[id,ds.ordens[id]]]:[],
  planos:()=>ds.recebiveis?.[id]?[[id,ds.recebiveis[id]]]:[],
  mudar:(alvo,alterar)=>{
   if(alvo!==id||!modal.open||active!=='ordens'||editing!==id||role!=='superadmin'||!ds.ordens?.[id])throw Error('Selecione novamente a OS antes de registrar um recebimento.');
   return gravarRecebivel(id,alterar);
  }
 });
 modal.showModal();fechar.focus();
}
function renderList(){
 atualizaRecebimentoOS?.();
 if(centrais.has(active)){painelAtualiza?.();return;}
 if(active==='equipe'){renderEquipeList();return;}
 const list=$('lista');list.replaceChildren();
 const filter=$('busca').value.trim().toLowerCase();$('lista-titulo').textContent=active==='perfil'?'Acesso e dados da oficina':'Até 100 registros recentes';
 if(active==='perfil'){add(list,'p','Perfil ativo: '+(demo?'demonstração':role));add(list,'p','O primeiro Super Admin é criado pelo responsável no Firebase. Não existe senha padrão.');return;}
 const linhas=records(active).filter(([,r])=>active!=='cotacoes'||!cotacaoDaOS||r.ordemId===cotacaoDaOS);
 const found=linhas.filter(([,r])=>!filter||JSON.stringify(r).toLowerCase().includes(filter));
 if(!found.length){add(list,'p','Nenhum registro encontrado.');return;}
 const rows=active==='cotacoes'?comparar(found.map(([id,r])=>({...r,id}))).flatMap(g=>g.rows.map(r=>[r.id,r])):found;
 for(const [id,r] of rows){
  const row=add(list,'div',undefined,'row');const name=active==='clientes'?r.nome:active==='veiculos'?r.placa+' · '+r.modelo:active==='ordens'?placaAtualOS(r)+' · '+r.cliente.nome:r.referencia+' · '+r.descricao;
  add(row,'strong',name);
  add(row,'p',active==='clientes'?(r.telefone||'Sem telefone'):active==='veiculos'?(cliente(r.clienteId)?.nome??'Cliente fora da lista recente'):active==='ordens'?r.data.split('-').reverse().join('/')+' · '+r.status+' · '+money(total(r.itens)):r.fornecedor+' · '+(r.centavos<0?'Preço pendente':money(r.centavos)));
  const a=add(row,'div',undefined,'actions');
  if(canEdit())actions(a,'Editar',()=>edit(id,r));
  if(active==='ordens'){actions(a,'Visualizar OS',()=>visualizarOS(r,id));actions(a,'Imprimir / PDF',()=>printOrder(r,id));actions(a,'Cotar peças',()=>{if(permiteSair())loadEditor('cotacoes',{os:id});});}
  if(active==='cotacoes'&&canEdit()&&!demo)actions(a,'Registrar compra',()=>{estoquePref={...r,cotacaoId:id};loadEditor('estoque');});
 }
}
function podeGerirEquipe(){return !demo&&role==='superadmin'&&user&&auth?.currentUser?.uid===user.uid;}
function renderEquipeEditor(){
 const f=$('editor');f.replaceChildren();$('titulo').textContent='Cadastrar funcionário';$('busca-wrap').hidden=true;
 if(!podeGerirEquipe())return;
 for(const [k,label,t,max] of [['nome','Nome','text',100],['email','E-mail','email',254]]){
  const el=add(add(f,'label',label),'input');el.name=k;el.type=t;el.maxLength=max;el.required=true;
 }
 const sel=add(add(f,'label','Acesso'),'select');sel.name='funcao';sel.required=true;
 for(const [v,label] of [['','Selecione'],...Object.entries(funcoesEquipe).slice(0,2)])add(sel,'option',label).value=v;
 add(f,'p','O funcionário recebe um e-mail para definir a própria senha. Este cadastro não muda sua sessão de gestor geral.');
 add(f,'button','Cadastrar e enviar e-mail').disabled=equipeBusy;
}
function renderEquipeList(){
 const list=$('lista');list.replaceChildren();$('lista-titulo').textContent='Funcionários';
 if(!podeGerirEquipe())return;
 add(list,'p','Gestor geral: '+(user.email??'conta principal'));
 const entries=records('equipe');
 if(!entries.length){add(list,'p','Nenhum funcionário cadastrado.');return;}
 for(const [uid,r] of entries){
  const row=add(list,'div',undefined,'row');add(row,'strong',r.nome);
  add(row,'p',r.email+' · '+(funcoesEquipe[r.funcao]??'Sem acesso'));
  const bar=add(row,'div',undefined,'actions');
  for(const [f,n] of [['leitura','Dar acesso de consulta'],['gestor','Dar acesso de operação'],['bloqueado','Bloquear acesso']]){
   if(r.funcao!==f)actions(bar,n,()=>mudarFuncionario(uid,r,f)).disabled=equipeBusy;
  }
  if(r.funcao!=='bloqueado')actions(bar,'Reenviar e-mail de acesso',()=>reenviaFuncionario(r.email)).disabled=equipeBusy;
 }
}
function erroEquipe(err){
 if(err?.code==='auth/email-already-in-use')return 'Este e-mail já tem conta. Nenhum acesso foi alterado.';
 if(err?.code==='auth/too-many-requests'||err?.code==='auth/quota-exceeded')return 'O Firebase limitou as tentativas. Aguarde antes de tentar de novo.';
 if(err?.code==='auth/operation-not-allowed')return 'Ative E-mail/senha no Authentication deste projeto.';
 return err?.code?safeError(err):err?.message||'Não foi possível confirmar a operação.';
}
async function gravarFuncionario(uid,dados,autor,gen){
 if(gen!==generation||!podeGerirEquipe()||user.uid!==autor)throw Error('Sua sessão mudou. Entre novamente como gestor geral.');
 await sdk.update(sdk.ref(db),alteracaoEquipe(uid,dados,autor,sdk.serverTimestamp()));
}
async function operacaoEquipe(fn){
 if(equipeBusy||!podeGerirEquipe())return;
 equipeBusy=true;
 const gen=generation,autor=user.uid,b=$('editor').querySelector('button');if(b)b.disabled=true;
 if(active==='equipe')renderEquipeList();
 try{await fn(gen,autor);}catch(err){if(gen===generation)notice(erroEquipe(err),true);}
 finally{equipeBusy=false;if(b)b.disabled=false;if(active==='equipe')renderEquipeList();}
}
async function submitEquipe(form){
 return operacaoEquipe(async(gen,autor)=>{
  const dados=Object.fromEntries(new FormData(form));
  validaFuncionario(dados);
  // Sessão independente, sem guardar a senha temporária nem trocar o usuário principal.
  const app=sdk.initializeApp(confereFirebaseOficina(firebaseConfig,modoOficina),'CadastroEquipe-'+crypto.randomUUID());
  const temp=sdk.initializeAuth(app,{persistence:sdk.inMemoryPersistence});
  try{
   const r=await cadastrarEquipe(dados,{
    criar:async(email,senha)=>(await sdk.createUserWithEmailAndPassword(temp,email,senha)).user,
    gravar:(uid,rec)=>gravarFuncionario(uid,rec,autor,gen),
    reverter:conta=>sdk.deleteUser(conta),
    convidar:email=>{
     if(gen!==generation||!podeGerirEquipe())throw Error('Sessão encerrada.');
     return sdk.sendPasswordResetEmail(auth,email);
    }
   });
   if(gen===generation){form.reset();notice(r.emailEnviado?'Funcionário cadastrado. E-mail de acesso enviado.':'Funcionário cadastrado, mas o e-mail não saiu. Use Reenviar e-mail de acesso.',!r.emailEnviado);}
  }finally{await sdk.signOut(temp).catch(()=>{});await sdk.deleteApp(app).catch(()=>{});}
 });
}
async function mudarFuncionario(uid,r,funcao){
 return operacaoEquipe(async(gen,autor)=>{await gravarFuncionario(uid,{...r,funcao},autor,gen);if(gen===generation)notice(funcao==='bloqueado'?'Acesso bloqueado no SaaS.':'Acesso atualizado.');});
}
async function reenviaFuncionario(email){
 return operacaoEquipe(async(gen)=>{await sdk.sendPasswordResetEmail(auth,email);if(gen===generation)notice('Pedido de e-mail de acesso aceito pelo Firebase.');});
}
function showDesk(){
 $('entrada').hidden=true;$('gestor').hidden=false;$('sair').hidden=false;
 $('sessao').textContent=demo?'DEMONSTRAÇÃO · apenas dados fictícios; nada é enviado ou salvo.':(modoOficina==='homologacao'?'HOMOLOGAÇÃO RTDB · dados fictícios · ':'Banco da oficina · ')+role;
 $('secoes').replaceChildren();
 const seletorMobile=$('secoes-mobile');seletorMobile?.replaceChildren();
 for(const [k,n] of Object.entries(title)){
  if(k==='clientes'||(k==='importarPDF'&&(!canEdit()||demo)))continue;
  if(['caixa','recebiveis'].includes(k)&&role!=='superadmin')continue;
  if(k==='estoque'&&demo)continue;
  if((k==='perfil'&&!demo&&role!=='superadmin')||(k==='equipe'&&(demo||role!=='superadmin')))continue;
  const btn=actions($('secoes'),n,()=>{if(permiteSair())loadEditor(k);});btn.dataset.modulo=k;if(seletorMobile)add(seletorMobile,'option',n).value=k;
 }
 if(seletorMobile?.options.length)$('gestor').dataset.menuMobile='ready';
 navegacao.limpar();loadEditor('dashboard');notice('');
}
async function write(key,id,record){
 if(demo){if(key==='perfil')memory.perfil=record;else (memory[key]??={})[id||crypto.randomUUID()]=record;ds=memory;return;}
 if(!user||!canEdit())throw Error('Sem permissão.');
 const base=sdk.ref(db,'oficina/'+key);
 await sdk.set(key==='perfil'?base:id?sdk.child(base,id):sdk.push(base),record);
}
$('editor').addEventListener('keydown',e=>{
 if(deveBloquearEnterOS(e,active))e.preventDefault();
});
$('editor').addEventListener('submit',async e=>{
 e.preventDefault();if(active==='equipe'){await submitEquipe(e.currentTarget);return;}if(busy||!canEdit())return;
 const f=e.currentTarget;const record=Object.fromEntries([...new FormData(f)].map(([k,v])=>[k,v.trim()]));
 const key=active,id=editing, gen=generation;
 try{
  for(const [name,label,,required=true] of fields[key])if(name!=='linhas'&&required&&!record[name])throw Error('Preencha: '+label+'.');
  if(key==='veiculos'){
   if(!cliente(record.clienteId))throw Error('Cadastre e selecione um cliente.');
   record.placa=record.placa.toUpperCase().replace(/[\s-]/g,'');
   if(!/^[A-Z]{3}\d[A-Z0-9]\d{2}$/.test(record.placa))throw Error('Informe uma placa brasileira válida.');
  }
  if(key==='ordens'){
   const old=ds.ordens?.[id]; const v=veiculo(record.veiculoId);
   const preserva=old?.veiculoId===record.veiculoId;
   const c=v&&cliente(v.clienteId);
   if(!preserva&&(!v||!c))throw Error('Selecione um veículo com cliente.');
   record.clienteId=(preserva?old?.clienteId:null)??v?.clienteId??null;
   record.cliente=preserva?old.cliente:{nome:c.nome,telefone:c.telefone||''};
   record.veiculo=preserva?old.veiculo:{tipo:v.tipo,marca:v.marca,modelo:v.modelo,ano:v.ano||'',placa:v.placa};
   record.oficina=preserva?old.oficina:(ds.perfil??{nome:'Auto Elétrico e Mecânica Valêncio'});
   record.itens=lerGrade();
  }
  if(key==='cotacoes'){record.referencia=record.referencia.toUpperCase();record.centavos=record.preco===''?-1:cents(record.preco);delete record.preco;}
  if(key!=='perfil'){record.updatedAt=demo?Date.now():sdk.serverTimestamp();record.updatedBy=demo?'demo':user.uid;}
 }catch(err){notice(err.message,true);return;}
 busy=true;
 const save=f.querySelector('button:not([type=button])');if(save)save.disabled=true;
 try{await write(key,id,record);if(gen===generation){editorAlterado=false;notice(demo?'Salvo só nesta demonstração.':'Salvo no Realtime Database.');if(active==='clientes'&&key==='clientes'){loadEditor('cadastro');return;}if(active===key){editing='';navegacao.trocar({key,id:'',os:cotacaoDaOS??''});renderEditor(key==='perfil'?record:key==='cotacoes'&&cotacaoDaOS?{ordemId:cotacaoDaOS}:{});renderList();}}}
 catch(err){if(gen===generation)notice(safeError(err),true);}
 finally{busy=false;if(save)save.disabled=false;const current=$('editor').querySelector('button[type=submit]')??$('editor').querySelector('button:not([type=button])');if(current)current.disabled=false;}
});
function permiteSair(){
 return !editorAlterado||!$('workspace').hidden&&window.confirm('Há alterações na ficha sem salvar. Quer sair desta tela?')||$('workspace').hidden;
}
$('editor').addEventListener('input',e=>{if(e.target.name||e.target.dataset.col)editorAlterado=true;});
$('secoes-mobile')?.addEventListener('change',e=>{
 const k=e.target.value;if(![...$('secoes').children].some(b=>b.dataset.modulo===k))return;
 if(permiteSair())loadEditor(k);else e.target.value=active==='clientes'?'cadastro':active;
});
$('voltar-modulo')?.addEventListener('click',()=>{
 if(!permiteSair())return;
 const tela=navegacao.voltar();if(tela)loadEditor(tela.key,{id:tela.id,os:tela.os,voltando:true});
});
$('inicio-modulo')?.addEventListener('click',()=>{if(permiteSair())loadEditor('dashboard');});
$('expandir-modulo')?.addEventListener('click',()=>{
 const b=$('expandir-modulo'),expandido=$('gestor').classList.toggle('maximizado');
 b.setAttribute('aria-pressed',String(expandido));b.textContent=expandido?'Restaurar tamanho':'Maximizar';
});
const buscaDialog=$('pesquisa-geral'), busInput=$('busca-geral-campo');
function resultadosBusca(){
 if(!buscaDialog?.open)return;
 const list=$('busca-geral-itens');list.replaceChildren();
 if(busInput.value.trim().length<2){add(list,'p','Digite pelo menos 2 caracteres.');return;}
 if(!demo&&['clientes','veiculos','ordens'].some(k=>ds[k]===undefined)){add(list,'p','Carregando os cadastros autorizados…');return;}
 const hits=pesquisaGeral({clientes:records('clientes'),veiculos:records('veiculos'),ordens:records('ordens')},busInput.value.trim(),$('busca-geral-tipo').value);
 if(!hits.length){add(list,'p','Nenhum resultado nos cadastros e nas OS recentes.');return;}
 add(list,'small',hits.length+' resultado(s)'+(hits.length>40?' · mostrando os primeiros 40':''));
 for(const h of hits.slice(0,40)){
  const linha=add(list,'div',undefined,'busca-geral-linha');
  const b=actions(linha,h.grupo+' · '+h.nome,()=>{
   if(!permiteSair())return;buscaDialog.close();loadEditor(h.rota,{id:h.id});
  });
  if(h.sec)add(linha,'small',h.sec);
 }
}
function abrirBusca(){if($('gestor').hidden||!buscaDialog||buscaDialog.open)return;buscaDialog.showModal();resultadosBusca();busInput.focus();}
$('abrir-busca')?.addEventListener('click',abrirBusca);
$('fechar-busca')?.addEventListener('click',()=>buscaDialog.close());
buscaDialog?.addEventListener('close',()=>{busInput.value='';$('busca-geral-itens').replaceChildren();if(!$('gestor').hidden)$('abrir-busca').focus();});
busInput?.addEventListener('input',resultadosBusca);
$('busca-geral-tipo')?.addEventListener('change',resultadosBusca);
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&!$('gestor').hidden){e.preventDefault();abrirBusca();}});
$('busca').addEventListener('input',renderList);
$('demo').addEventListener('click',()=>{demo=true;ds=memory;showDesk();});
$('sair').addEventListener('click',async()=>{
 if(demo){demo=false;for(const k of Object.keys(memory))delete memory[k];clearSession();notice('Demonstração encerrada.');return;}
 try{await sdk.signOut(auth);}catch(e){notice(safeError(e),true);}
});
async function start(){
 if(!firebaseConfig){$('modo').textContent='O Firebase da oficina ainda não foi configurado. Use a demonstração sem dados reais.';$('demo').hidden=false;return;}
 try{
  const cfg=confereFirebaseOficina(firebaseConfig,modoOficina);
  const dir='https://www.gstatic.com/firebasejs/12.17.0/';
  const [a,b,c]=await Promise.all([import(dir+'firebase-app.js'),import(dir+'firebase-auth.js'),import(dir+'firebase-database.js')]);
  sdk={...a,...b,...c};
  const app=a.initializeApp(cfg,'OficinaValencio');
  auth=sdk.getAuth(app);db=sdk.getDatabase(app);
  $('modo').textContent='Entre com a conta autorizada da oficina.';$('login').hidden=false;
  sdk.onAuthStateChanged(auth,u=>{
   roleStop?.();roleStop=null;clearSession();
   if(!u)return;
   const gen=generation;
   roleStop=sdk.onValue(sdk.ref(db,'acessos/'+u.uid),s=>{
    if(gen!==generation)return;
    const r=s.val();
    if(!['superadmin','gestor','leitura'].includes(r)){sdk.signOut(auth).catch(()=>{});notice('Conta sem função na oficina.',true);return;}
    if(user&&role===r)return;
    stops.splice(0).forEach(fn=>fn());ds={};editing='';user=u;role=r;showDesk();
    if(r==='superadmin')stops.push(sdk.onValue(sdk.ref(db,'equipe'),s=>{
     if(gen!==generation||role!=='superadmin')return;
     ds.equipe=s.val()??{};if(active==='equipe')renderEquipeList();
    },e=>{if(gen===generation&&active==='equipe')notice(safeError(e),true);}));
    for(const k of ['clientes','veiculos','ordens','cotacoes','perfil','estoque',...(r==='superadmin'?['caixa','recebiveis']:[])]){
     const base=sdk.ref(db,'oficina/'+k);
     const ref=['perfil','caixa','estoque','clientes','veiculos','recebiveis'].includes(k)?base:sdk.query(base,sdk.limitToLast(100));
     stops.push(sdk.onValue(ref,snapshot=>{
      if(gen!==generation)return;ds[k]=snapshot.val()??{};resultadosBusca();
      if(active!=='equipe'&&!centrais.has(active))for(const el of $('editor').querySelectorAll('select'))fillSelect(el,el.name,el.value);
      if(k==='perfil'&&active==='perfil'&&!$('editor').contains(document.activeElement))renderEditor(ds.perfil);
      renderList();
     },e=>{delete ds[k];renderList();notice(safeError(e),true);}));
    }
   },e=>notice(safeError(e),true));
  });
  $('login').addEventListener('submit',async e=>{
   e.preventDefault();const f=e.currentTarget,b=f.querySelector('button'),v=new FormData(f);b.disabled=true;
   try{await sdk.setPersistence(auth,v.get('permanecer')==='sim'?sdk.browserLocalPersistence:sdk.browserSessionPersistence);await sdk.signInWithEmailAndPassword(auth,String(v.get('email')).trim(),v.get('senha'));f.reset();}catch(err){notice(safeError(err),true);}finally{b.disabled=false;}
  });
 }catch(e){$('modo').textContent='Configuração inválida ou Firebase indisponível. Nenhum acesso foi iniciado.';notice(safeError(e),true);}
}
start();
if('serviceWorker' in navigator&&window.isSecureContext)navigator.serviceWorker.register('./sw.js').catch(()=>{});
