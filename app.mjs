import {etapas,cents,money,lerItens,total,comparar,confereFirebase} from './core.mjs';
import {funcoesEquipe,validaFuncionario,alteracaoEquipe,cadastrarEquipe} from './staff.mjs';
import {firebaseConfig} from './config.mjs';
const $=id=>document.getElementById(id);
function add(root,tag,value,cls){const el=document.createElement(tag);if(value!==undefined)el.textContent=value;if(cls)el.className=cls;root.append(el);return el;}
const title={clientes:'Clientes',veiculos:'Veículos',ordens:'Ordens de serviço',cotacoes:'Cotação',perfil:'Configurações',equipe:'Equipe'};
const fields={
 clientes:[['nome','Nome'],['telefone','Telefone','tel',false]],
 veiculos:[['clienteId','Cliente','select'],['tipo','Tipo de veículo'],['marca','Marca'],['modelo','Modelo'],['placa','Placa'],['ano','Ano','text',false],['km','Quilometragem','number',false]],
 ordens:[['veiculoId','Veículo / cliente','select'],['data','Data de realização','date'],['status','Status','select'],['km','Quilometragem na realização','number',false],['queixa','Queixa','textarea',false],['diagnostico','Diagnóstico','textarea',false],['linhas','Itens da OS','textarea']],
 cotacoes:[['ordemId','Ordem de serviço (opcional)','select',false],['referencia','Referência exata (peça avulsa e kit usam códigos diferentes)'],['descricao','Peça ou kit'],['fornecedor','Fornecedor'],['preco','Preço unitário (deixe vazio se pendente)','text',false]],
 perfil:[['nome','Nome no cabeçalho'],['telefone','Telefone','tel',false],['endereco','Endereço','text',false],['pix','Chave Pix','text',false]]
};
let active='ordens', editing='', demo=false, ds={}, db, sdk, auth, user, role, stops=[], roleStop, busy=false, equipeBusy=false, generation=0;
const memory={};
const canEdit=()=>demo||['gestor','superadmin'].includes(role);
function notice(msg,bad=false){$('aviso').textContent=msg;$('aviso').classList.toggle('error',bad);}
function clearSession(){stops.splice(0).forEach(fn=>fn());ds={};user=null;role=null;editing='';generation++;$('gestor').hidden=true;$('sair').hidden=true;$('entrada').hidden=false;$('imprimir').replaceChildren();$('imprimir').hidden=true;}
function safeError(e){const c=String(e?.code??'');return c.includes('permission')||c.includes('PERMISSION_DENIED')?'Acesso negado pelas regras da oficina.':c.startsWith('auth/')?'Não foi possível entrar. Confira a conta e a senha.':'Não foi possível concluir. Confira a conexão e a configuração.';}
const records=(key)=>Object.entries(ds[key]??{}).reverse();
const cliente=id=>ds.clientes?.[id];
const veiculo=id=>ds.veiculos?.[id];
function actions(root,name,fn){const b=add(root,'button',name,'alt');b.type='button';b.addEventListener('click',fn);return b;}
function options(name){
 if(name==='clienteId')return records('clientes').map(([id,r])=>[id,r.nome]);
 if(name==='veiculoId')return records('veiculos').filter(([,r])=>cliente(r.clienteId)).map(([id,r])=>[id,r.placa+' · '+r.modelo+' · '+cliente(r.clienteId).nome]);
 if(name==='status')return etapas.map(s=>[s,s]);
 if(name==='ordemId')return records('ordens').map(([id,r])=>[id,r.veiculo.placa+' · '+r.data]);
 return [];
}
function fillSelect(el,name,val){el.replaceChildren();add(el,'option','Selecione').value='';for(const [key,label] of options(name))add(el,'option',label).value=key;if(val&&![...el.options].some(o=>o.value===val))add(el,'option','Registro fora da lista atual').value=val;el.value=val??'';}
function loadEditor(key){active=key;editing='';$('busca').value='';renderEditor();renderList();}
function renderEditor(existing={}){
 if(active==='equipe'){renderEquipeEditor();return;}
 const f=$('editor');f.replaceChildren();$('titulo').textContent=title[active]+(editing?' · editar':'');
 $('busca-wrap').hidden=active==='perfil';
 for(const [name,label,kind='text',needed=true] of fields[active]){
  const l=add(f,'label',label);const el=add(l,kind==='textarea'||kind==='select'?kind:'input');
  el.name=name;el.required=needed;el.disabled=!canEdit();el.maxLength=name==='linhas'?9500:(kind==='textarea'?2000:180);
  if(el.tagName==='INPUT')el.type=kind;
  if(kind==='number'){el.min='0';el.max='9999999';el.step='1';}
  if(name==='linhas')el.placeholder='P; Filtro de óleo; 1; 30,00\nS; Mão de obra; 1; 50,00';
  let v=existing[name];
  if(name==='linhas'&&existing.itens)v=Object.values(existing.itens).map(i=>[i.tipo,i.desc,i.qtd,(i.centavos/100).toFixed(2)].join('; ')).join('\n');
  if(name==='preco'&&existing.centavos>=0)v=(existing.centavos/100).toFixed(2);
  if(kind==='select')fillSelect(el,name,v??(name==='status'?etapas[0]:''));
  else el.value=v??'';
 }
 if(active==='ordens')add(f,'p','P = peça. S = serviço. Separe os quatro campos por ponto e vírgula, um item por linha.');
 if(active==='cotacoes')add(f,'p','O comparador agrupa apenas pela referência que você informou. Confira a equivalência antes de usar o menor preço.');
 if(canEdit()&&(active!=='perfil'||demo||role==='superadmin')){
  const row=add(f,'div',undefined,'actions');const b=add(row,'button','Salvar');b.disabled=busy;
  if(editing)actions(row,'Cancelar edição',()=>loadEditor(active));
 }
}
function edit(id,r){editing=id;renderEditor(r);$('titulo').scrollIntoView({block:'start'});}
function printOrder(o,id){
 const box=$('imprimir');box.replaceChildren();box.hidden=false;
 const head=add(box,'div',undefined,'print-head');add(head,'h1',o.oficina?.nome||'Auto Elétrico e Mecânica Valêncio');add(head,'p',[o.oficina?.telefone,o.oficina?.endereco].filter(Boolean).join(' · '));
 add(box,'h2','Ordem de serviço · '+id);add(box,'p','Realização: '+o.data.split('-').reverse().join('/')+' · '+o.status);
 const c=add(box,'div',undefined,'cliente');add(c,'strong','Cliente: '+o.cliente.nome);if(o.cliente.telefone)add(c,'div','Contato: '+o.cliente.telefone);
 const v=o.veiculo;add(box,'p',[v.tipo,v.marca,v.modelo,v.ano,'Placa '+v.placa,o.km===''?'':'KM '+o.km].filter(Boolean).join(' · '));
 if(o.queixa)add(box,'p','Queixa: '+o.queixa);if(o.diagnostico)add(box,'p','Diagnóstico: '+o.diagnostico);
 for(const [tipo,label] of [['P','Peças'],['S','Serviços']]){
  const items=Object.values(o.itens??{}).filter(i=>i.tipo===tipo);if(!items.length)continue;
  add(box,'h3',label);const t=add(box,'table'), th=add(add(t,'thead'),'tr');
  for(const h of ['Descrição','Qtd.','Unitário','Subtotal'])add(th,'th',h);
  const body=add(t,'tbody');for(const i of items){const tr=add(body,'tr');for(const value of [i.desc,i.qtd,money(i.centavos),money(i.centavos*i.qtd)])add(tr,'td',value);}
 }
 const p=add(box,'div',undefined,'pix');add(p,'strong','Total: '+money(total(o.itens)));if(o.oficina?.pix)add(p,'div','Pix: '+o.oficina.pix);
 add(box,'p','Assinatura: __________________________________');
 add(box,'small','by thIAguinho Soluções');window.print();box.hidden=true;box.replaceChildren();
}
function renderList(){
 if(active==='equipe'){renderEquipeList();return;}
 const list=$('lista');list.replaceChildren();
 const filter=$('busca').value.trim().toLowerCase();$('lista-titulo').textContent=active==='perfil'?'Acesso e dados da oficina':'Até 100 registros recentes';
 if(active==='perfil'){add(list,'p','Perfil ativo: '+(demo?'demonstração':role));add(list,'p','O primeiro Super Admin é criado pelo responsável no Firebase. Não existe senha padrão.');return;}
 const found=records(active).filter(([,r])=>!filter||JSON.stringify(r).toLowerCase().includes(filter));
 if(!found.length){add(list,'p','Nenhum registro encontrado.');return;}
 const rows=active==='cotacoes'?comparar(found.map(([id,r])=>({...r,id}))).flatMap(g=>g.rows.map(r=>[r.id,r])):found;
 for(const [id,r] of rows){
  const row=add(list,'div',undefined,'row');const name=active==='clientes'?r.nome:active==='veiculos'?r.placa+' · '+r.modelo:active==='ordens'?r.veiculo.placa+' · '+r.cliente.nome:r.referencia+' · '+r.descricao;
  add(row,'strong',name);
  add(row,'p',active==='clientes'?(r.telefone||'Sem telefone'):active==='veiculos'?(cliente(r.clienteId)?.nome??'Cliente fora da lista recente'):active==='ordens'?r.data.split('-').reverse().join('/')+' · '+r.status+' · '+money(total(r.itens)):r.fornecedor+' · '+(r.centavos<0?'Preço pendente':money(r.centavos)));
  const a=add(row,'div',undefined,'actions');
  if(canEdit())actions(a,'Editar',()=>edit(id,r));
  if(active==='ordens')actions(a,'Imprimir / PDF',()=>printOrder(r,id));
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
  const app=sdk.initializeApp(confereFirebase(firebaseConfig),'CadastroEquipe-'+crypto.randomUUID());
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
 $('sessao').textContent=demo?'DEMONSTRAÇÃO · apenas dados fictícios; nada é enviado ou salvo.':'Banco da oficina · '+role;
 $('secoes').replaceChildren();
 for(const [k,n] of Object.entries(title)){
  if((k==='perfil'&&!demo&&role!=='superadmin')||(k==='equipe'&&(demo||role!=='superadmin')))continue;
  actions($('secoes'),n,(ev)=>{for(const b of $('secoes').children)b.removeAttribute('aria-current');ev.currentTarget.setAttribute('aria-current','true');loadEditor(k);if(k==='perfil')renderEditor(ds.perfil??{});});
 }
 $('secoes').children[2].setAttribute('aria-current','true');loadEditor('ordens');notice('');
}
async function write(key,id,record){
 if(demo){if(key==='perfil')memory.perfil=record;else (memory[key]??={})[id||crypto.randomUUID()]=record;ds=memory;return;}
 if(!user||!canEdit())throw Error('Sem permissão.');
 const base=sdk.ref(db,'oficina/'+key);
 await sdk.set(key==='perfil'?base:id?sdk.child(base,id):sdk.push(base),record);
}
$('editor').addEventListener('submit',async e=>{
 e.preventDefault();if(active==='equipe'){await submitEquipe(e.currentTarget);return;}if(busy||!canEdit())return;
 const f=e.currentTarget;const record=Object.fromEntries([...new FormData(f)].map(([k,v])=>[k,v.trim()]));
 const key=active,id=editing, gen=generation;
 try{
  for(const [name,label,,required=true] of fields[key])if(required&&!record[name])throw Error('Preencha: '+label+'.');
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
   record.cliente=preserva?old.cliente:{nome:c.nome,telefone:c.telefone||''};
   record.veiculo=preserva?old.veiculo:{tipo:v.tipo,marca:v.marca,modelo:v.modelo,ano:v.ano||'',placa:v.placa};
   record.oficina=preserva?old.oficina:(ds.perfil??{nome:'Auto Elétrico e Mecânica Valêncio'});
   record.itens=lerItens(record.linhas);delete record.linhas;
  }
  if(key==='cotacoes'){record.referencia=record.referencia.toUpperCase();record.centavos=record.preco===''?-1:cents(record.preco);delete record.preco;}
  if(key!=='perfil'){record.updatedAt=demo?Date.now():sdk.serverTimestamp();record.updatedBy=demo?'demo':user.uid;}
 }catch(err){notice(err.message,true);return;}
 busy=true;
 const save=f.querySelector('button');if(save)save.disabled=true;
 try{await write(key,id,record);if(gen===generation){notice(demo?'Salvo só nesta demonstração.':'Salvo no Realtime Database.');if(active===key){editing='';renderEditor(key==='perfil'?record:{});renderList();}}}
 catch(err){if(gen===generation)notice(safeError(err),true);}
 finally{busy=false;if(save)save.disabled=false;const current=$('editor').querySelector('button');if(current)current.disabled=false;}
});
$('busca').addEventListener('input',renderList);
$('demo').addEventListener('click',()=>{demo=true;ds=memory;showDesk();});
$('sair').addEventListener('click',async()=>{
 if(demo){demo=false;for(const k of Object.keys(memory))delete memory[k];clearSession();notice('Demonstração encerrada.');return;}
 try{await sdk.signOut(auth);}catch(e){notice(safeError(e),true);}
});
async function start(){
 if(!firebaseConfig){$('modo').textContent='O Firebase da oficina ainda não foi configurado. Use a demonstração sem dados reais.';$('demo').hidden=false;return;}
 try{
  const cfg=confereFirebase(firebaseConfig);
  const dir='https://www.gstatic.com/firebasejs/12.17.0/';
  const [a,b,c]=await Promise.all([import(dir+'firebase-app.js'),import(dir+'firebase-auth.js'),import(dir+'firebase-database.js')]);
  sdk={...a,...b,...c};
  const app=a.initializeApp(cfg,'OficinaValencio');
  auth=sdk.getAuth(app);await sdk.setPersistence(auth,sdk.browserSessionPersistence);db=sdk.getDatabase(app);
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
    for(const k of ['clientes','veiculos','ordens','cotacoes','perfil']){
     const base=sdk.ref(db,'oficina/'+k);
     const ref=k==='perfil'?base:sdk.query(base,sdk.limitToLast(100));
     stops.push(sdk.onValue(ref,snapshot=>{
      if(gen!==generation)return;ds[k]=snapshot.val()??{};
      if(active!=='equipe')for(const el of $('editor').querySelectorAll('select'))fillSelect(el,el.name,el.value);
      if(k==='perfil'&&active==='perfil'&&!$('editor').contains(document.activeElement))renderEditor(ds.perfil);
      renderList();
     },e=>{delete ds[k];renderList();notice(safeError(e),true);}));
    }
   },e=>notice(safeError(e),true));
  });
  $('login').addEventListener('submit',async e=>{
   e.preventDefault();const f=e.currentTarget,b=f.querySelector('button'),v=new FormData(f);b.disabled=true;
   try{await sdk.signInWithEmailAndPassword(auth,v.get('email'),v.get('senha'));f.reset();}catch(err){notice(safeError(err),true);}finally{b.disabled=false;}
  });
 }catch(e){$('modo').textContent='Configuração inválida ou Firebase indisponível. Nenhum acesso foi iniciado.';notice(safeError(e),true);}
}
start();
if('serviceWorker' in navigator&&window.isSecureContext)navigator.serviceWorker.register('./sw.js').catch(()=>{});
