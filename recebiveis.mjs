import {cents,money} from './core.mjs';
import {valoresOrdem} from './orcamento-core.mjs';
import {dataLocal} from './desk-core.mjs';
import {criarPlano,baixar,creditar,parcelaResumo,planoResumo,previsao,formas,receberImediato} from './recebiveis-core.mjs';
const add=(r,t,x,c)=>{const m=document.createElement(t);if(x!==undefined)m.textContent=x;if(c)m.className=c;r.append(m);return m;};
const fmt=s=>s?s.split('-').reverse().join('/'):'Sem previsão';
const nomeForma={boleto:'Boleto',pix:'Pix',cartao:'Cartão',dinheiro:'Dinheiro',transferencia:'Transferência',outro:'Outro'};
function campo(r,n,k,t='text'){const i=add(add(r,'label',n),'input');i.name=k;i.type=t;return i;}
function opc(r,n,k,vals){
 const i=add(add(r,'label',n),'select');i.name=k;
 for(const [v,n] of vals)add(i,'option',n).value=v;return i;
}
function botao(r,n,fn){const b=add(r,'button',n,'alt');b.type='button';b.addEventListener('click',fn);return b;}
function form(r,title,handler,mensagem){
 const f=add(r,'form',undefined,'desk-fin-form');add(f,'h3',title);let busy=false;
 f.addEventListener('submit',async e=>{
  e.preventDefault();if(busy)return;busy=true;
  const b=f.querySelector('button:not([type=button])');if(b)b.disabled=true;
  try{await handler(Object.fromEntries(new FormData(f)));mensagem.textContent='Gravado no Realtime Database.';}
  catch(er){mensagem.textContent=er?.code?'Não foi possível gravar. Confira a conexão e as permissões.':er.message;}
  finally{busy=false;if(b)b.disabled=false;if(f.afterUpdate)f.afterUpdate();}
 });
 return f;
}
export function montarRecebiveis(root,api){
 add(root,'small','CONTROLE FINANCEIRO DA OFICINA','desk-kicker');add(root,'h1','A receber, boletos e comissões');
 add(root,'p','O vencimento do cliente, o pagamento declarado e o crédito no banco são datas diferentes. Aqui você registra boletos já existentes; o app não emite, consulta ou dá baixa automaticamente no banco.');
 const hoje=dataLocal();let abertos=new Set();
 const overview=add(root,'div'), pulse=add(root,'p');pulse.setAttribute('role','status');
 const direto=add(root,'section');let recebimentoDiretoHabilitar=null;
 if(api.ordemInicial)recebimentoDiretoHabilitar=montarDireto(direto,pulse);
 const input=campo(root,'Pesquisar cobrança por cliente ou placa','busca','search');if(api.ordemInicial)input.parentElement.hidden=true;
 const area=add(root,'div'), cadastro=add(root,'section');
 function atualizar(){
  overview.replaceChildren();area.replaceChildren();
  recebimentoDiretoHabilitar?.();
  if(!api.pronto()){add(area,'p','Aguardando cobranças e ordens do Realtime Database.');return;}
  const planos=api.planos(),ativos=Object.fromEntries(planos),d=previsao(ativos,hoje);
  const s=add(overview,'div',undefined,'desk-stats');
  for(const [n,v] of [['Em aberto',d.totais.saldo],['Vencido',d.totais.vencido],['Pago pelo cliente',d.totais.pago],['A compensar',d.totais.aCompensar],['Creditado no banco',d.totais.creditado],['Comissões após crédito',d.totais.comissao]]){
   const x=add(s,'div',undefined,'desk-stat');add(x,'small',n);add(x,'strong',money(v));
  }
  const cv=add(overview,'details');add(cv,'summary','Previsão de crédito ('+d.creditos.length+')');
  for(const e of d.creditos)add(cv,'p',fmt(e.creditoPrevisto)+' · '+e.pagador+' · '+e.placa+' · '+money(e.centavos)+(e.creditoPrevisto&&e.creditoPrevisto<hoje?' · previsão passou, confira o extrato':''));
  const comm=add(overview,'details');add(comm,'summary','Comissão por responsável');for(const [n,v] of d.comissoes)add(comm,'p',n+' · '+money(v)+' sobre valores creditados');
  const match=input.value.trim().toLocaleLowerCase('pt-BR'),encontrados=planos.filter(([,p])=>(p.cliente+' '+p.placa).toLocaleLowerCase('pt-BR').includes(match));
  if(!encontrados.length)add(area,'p','Nenhuma cobrança encontrada.');
  for(const [id,p] of encontrados){
   const r=planoResumo(p,hoje),box=add(area,'details',undefined,'row');box.open=api.ordemInicial===id||abertos.has(id);
   box.addEventListener('toggle',()=>{if(box.open)abertos.add(id);else abertos.delete(id);});
   add(box,'summary',p.placa+' · '+p.cliente+' · Saldo '+money(r.saldo));
   if(p.comissao)add(box,'p','Comissão: '+p.comissao.responsavel+' · prevista '+money(r.prevista)+' · sobre crédito confirmado '+money(r.comissao));
   for(const [pid,q] of Object.entries(p.parcelas??{})){
    const z=parcelaResumo(q,hoje),card=add(box,'section',undefined,'desk-fin-form');
    add(card,'h3','Parcela '+Number(pid.slice(1))+' · '+nomeForma[q.forma]+' · '+z.status);
    add(card,'p','Vence '+fmt(q.vencimento)+' · '+money(q.centavos)+' · Saldo '+money(z.saldo));
    if(q.forma==='boleto'){
     if(q.codigoBoleto)add(card,'p','Linha digitável registrada: '+q.codigoBoleto);
     else {
      const rr=form(card,'Registrar linha digitável de um boleto já emitido',async v=>{
       const dig=String(v.codigo??'').replace(/[.\s-]/g,'');
       if(!/^\d{47,48}$/.test(dig))throw Error('Informe uma linha digitável de 47 ou 48 dígitos.');
       await api.mudar(id,(prev,aud)=>{
        const old=prev?.parcelas?.[pid];if(!old||old.codigoBoleto||old.forma!=='boleto')throw Error('Parcela não disponível para registrar boleto.');
        return {...prev,...aud,parcelas:{...prev.parcelas,[pid]:{...old,codigoBoleto:dig}}};
       });
      },pulse);
      const cc=campo(rr,'Linha digitável','codigo');cc.required=true;cc.inputMode='numeric';cc.maxLength=72;add(rr,'button','Salvar referência');
     }
    }
    for(const [eid,pg] of Object.entries(q.pagamentos??{})){
     const ev=add(card,'div',undefined,'row');
     add(ev,'strong',pg.pagador+' pagou '+money(pg.centavos)+' em '+fmt(pg.pagoEm));
     add(ev,'p',pg.creditadoEm?'Crédito confirmado em '+fmt(pg.creditadoEm):'Crédito previsto: '+fmt(pg.creditoPrevisto));
     if(!pg.creditadoEm){
      const f=form(ev,'Confirmar crédito pelo extrato',async v=>api.mudar(id,(ant,aud)=>creditar(ant,pid,eid,v.quando,hoje,aud)),pulse);
      const dia=campo(f,'Data em que caiu','quando','date');dia.required=true;dia.value=hoje;
      add(f,'button','Confirmar crédito');
     }
    }
    if(z.saldo){
     const f=form(card,'Registrar pagamento do cliente',async v=>{
      const eventId=crypto.randomUUID();
      await api.mudar(id,(ant,aud)=>baixar(ant,pid,eventId,{...v,centavos:cents(v.valor),hoje},aud));
     },pulse);
     const g=add(f,'div',undefined,'desk-filtros');
     const pag=campo(g,'Quem pagou','pagador');pag.required=true;pag.maxLength=120;pag.value=p.cliente;
     const valor=campo(g,'Valor recebido do cliente (R$)','valor');valor.required=true;valor.value=(z.saldo/100).toFixed(2).replace('.',',');valor.inputMode='decimal';
     const quando=campo(g,'Quando o cliente pagou','pagoEm','date');quando.value=hoje;quando.required=true;
     campo(g,'Crédito previsto (se informado)','creditoPrevisto','date');
     add(f,'button','Registrar pagamento');
    }
   }
  }
  if(!cadastro.childElementCount&&api.pronto())criarFormulario();
  const sel=cadastro.querySelector('select[name=os]');if(!sel)return;
  const id=sel.value||api.ordemInicial||'';sel.replaceChildren();add(sel,'option','Selecione a OS').value='';
  for(const [k,o] of api.ordens())if(!ativos[k])add(sel,'option',o.veiculo.placa+' · '+o.cliente.nome+' · '+money(valoresOrdem(o).cobravel)).value=k;
  sel.value=id;
 }
 function criarFormulario(){
  const formulario=form(cadastro,'Criar cobrança da OS',async v=>{
   const os=api.ordens().find(([k])=>k===v.os)?.[1];if(!os)throw Error('Selecione a ordem de serviço.');
   const valores=valoresOrdem(os),valor=v.valor.trim()?cents(v.valor):valores.cobravel;
   if(valor>valores.cobravel||(os.versaoOrcamento&&valor!==valores.cobravel))throw Error('A cobrança deve respeitar o valor autorizado da OS. Ajuste o orçamento antes de receber.');
   if(valor<1)throw Error('A OS não tem saldo autorizado para cobrar.');
   await api.mudar(v.os,(ant,aud)=>{
    if(ant)throw Error('Já existe cobrança para esta OS.');
    return criarPlano({id:v.os,os,centavos:valor,quantidade:Number(v.quantidade),primeira:v.vencimento,meio:v.meio,responsavel:v.responsavel,bps:v.responsavel.trim()?5000:0,maoDeObraCentavos:valores.maoDeObra},aud);
   });
  },pulse);
  const g=add(formulario,'div',undefined,'desk-filtros');const os=opc(g,'Ordem de serviço','os',[]);os.required=true;
  campo(g,'Valor acordado (vazio = total autorizado da OS)','valor').inputMode='decimal';
  opc(g,'Forma de pagamento','meio',formas.map(k=>[k,nomeForma[k]]));
  const num=campo(g,'Número de parcelas','quantidade','number');num.required=true;num.min='1';num.max='60';num.value='1';
  const v=campo(g,'Primeiro vencimento','vencimento','date');v.required=true;v.value=hoje;
  campo(g,'Responsável pela comissão','responsavel').maxLength=120;
  add(g,'small','Comissão do responsável: 50% da mão de obra autorizada; peças não entram.');
  add(formulario,'button','Criar cobrança');
 }
 function montarDireto(root,msg){
  const aviso=add(root,'p');
  let pendente=null;
  const f=form(root,'Receber agora: dinheiro ou Pix já confirmado',async v=>{
   const id=api.ordemInicial,os=api.ordens().find(([k])=>k===id)?.[1];
   if(!os)throw Error('Abra novamente a OS salva para receber.');
   const {cobravel,maoDeObra}=valoresOrdem(os);
   const responsavel=v.responsavel||os.mecanico||'';
   const chave=JSON.stringify([id,v.forma,v.valor,v.pagoEm,v.pagador,responsavel,cobravel]);
   if(pendente?.chave!==chave)pendente={chave,id:crypto.randomUUID()};
   await api.mudar(id,(atual,aud)=>receberImediato(atual,{
    id,os,totalCentavos:cobravel,maoDeObraCentavos:maoDeObra,responsavel,eventId:pendente.id,
    pagador:v.pagador,centavos:cents(v.valor),forma:v.forma,pagoEm:v.pagoEm,hoje
   },aud));
   pendente=null;valor.value='';aplicar();
  },msg);
  const g=add(f,'div',undefined,'desk-filtros');
  const pag=campo(g,'Quem pagou','pagador');pag.required=true;pag.maxLength=120;
  const valor=campo(g,'Valor recebido (R$)','valor');valor.inputMode='decimal';valor.required=true;
  opc(g,'Forma','forma',[['dinheiro','Dinheiro'],['pix','Pix']]);
  const dia=campo(g,'Data do recebimento','pagoEm','date');dia.value=hoje;dia.required=true;
  const mec=campo(g,'Responsável pela comissão (opcional na primeira baixa)','responsavel');mec.maxLength=120;
  const btn=add(f,'button','REGISTRAR RECEBIMENTO');
  function aplicar(){
   const id=api.ordemInicial;
   const os=api.pronto()?api.ordens().find(([k])=>k===id)?.[1]:null;
   const plano=api.pronto()?api.planos().find(([k])=>k===id)?.[1]:null;
   if(!os){btn.disabled=true;aviso.textContent='Aguardando carga da OS e do caixa.';return;}
   if(!pag.value)pag.value=os.cliente.nome;
   if(!mec.value&&os.mecanico)mec.value=os.mecanico;
   const saldo=plano?planoResumo(plano,hoje).saldo:valoresOrdem(os).cobravel;
   const apto=!plano||(Object.keys(plano.parcelas??{}).length===1&&['dinheiro','pix'].includes(plano.parcelas.p01?.forma));
   aviso.textContent='Saldo a receber nesta OS: '+money(saldo)+(!apto?' · Use o formulário da parcela existente.':'');
   mec.disabled=!!plano;
   btn.disabled=!(saldo>0&&apto);
  }
  f.afterUpdate=aplicar;
  return aplicar;
 }
 input.addEventListener('input',atualizar);atualizar();return atualizar;
}
