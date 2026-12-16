export const formas=['boleto','pix','cartao','dinheiro','transferencia','outro'];
const limite=999999999, vals=v=>Object.values(v??{}), somar=(v,f)=>v.reduce((a,b)=>a+f(b),0);
function int(v,min,max,n){if(!Number.isSafeInteger(v)||v<min||v>max)throw Error(n+' fora do limite.');return v;}
function nome(v,n,max=120){const s=String(v??'').trim();if(!s||s.length>max)throw Error('Informe '+n+'.');return s;}
function forma(v){if(!formas.includes(v))throw Error('Forma de pagamento inválida.');return v;}
export function data(v){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(v??'')||v<'1900-01-01'||v>'2199-12-31')throw Error('Informe uma data válida.');
 const d=new Date(v+'T00:00:00Z');if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==v)throw Error('Informe uma data válida.');return v;
}
export function parcelasMensais(total,quantidade,primeira,meio){
 int(total,1,limite,'Valor total');int(quantidade,1,60,'Número de parcelas');data(primeira);forma(meio);
 if(total<quantidade)throw Error('Cada parcela precisa valer ao menos um centavo.');
 const [a,m,d]=primeira.split('-').map(Number);
 const base=Math.floor(total/quantidade),resto=total%quantidade;
 return Object.fromEntries(Array.from({length:quantidade},(_,i)=>{
  const fim=new Date(Date.UTC(a,m+i,0)).getUTCDate();
  const vencimento=data(new Date(Date.UTC(a,m+i-1,Math.min(d,fim))).toISOString().slice(0,10));
  return ['p'+String(i+1).padStart(2,'0'),{centavos:base+(i<resto?1:0),vencimento,forma:meio}];
 }));
}
export function criarPlano({id,os,centavos,quantidade,primeira,meio,responsavel,bps,maoDeObraCentavos},aud){
 const parcelas=parcelasMensais(centavos,quantidade,primeira,meio);
 const cliente=nome(os?.cliente?.nome,'o cliente da OS'),placa=os?.veiculo?.placa;
 if(!/^[A-Z]{3}\d[A-Z0-9]\d{2}$/.test(placa??''))throw Error('A OS não tem uma placa válida.');
 if(maoDeObraCentavos!==undefined)int(maoDeObraCentavos,0,limite,'Mão de obra autorizada');
 const comissao=int(bps,0,10000,'Percentual de comissão')>0?{responsavel:nome(responsavel,'o responsável pela comissão'),bps,...(maoDeObraCentavos===undefined?{}:{maoDeObraCentavos})}:null;
 return {ordemId:id,cliente,placa,totalCentavos:centavos,parcelas,...(comissao?{comissao}:{}),...aud};
}
export function baixar(plano,pid,eventId,d,aud){
 const p=plano?.parcelas?.[pid];
 if(!p||p.pagamentos?.[eventId])throw Error('Pagamento já registrado ou parcela não encontrada.');
 const pagoEm=data(d.pagoEm),hoje=data(d.hoje),valor=int(d.centavos,1,limite,'Valor pago');
 if(pagoEm>hoje)throw Error('O pagamento não pode ser registrado no futuro.');
 if(somar(vals(p.pagamentos),x=>x.centavos)+valor>p.centavos)throw Error('O valor passa do saldo desta parcela.');
 const ev={pagador:nome(d.pagador,'quem pagou'),centavos:valor,pagoEm,forma:forma(d.forma||p.forma)};
 if(d.creditoPrevisto){ev.creditoPrevisto=data(d.creditoPrevisto);if(ev.creditoPrevisto<pagoEm)throw Error('A previsão de crédito não pode ser anterior ao pagamento.');}
 if(d.referencia)ev.referencia=nome(d.referencia,'a referência',90);
 return {...plano,...aud,parcelas:{...plano.parcelas,[pid]:{...p,pagamentos:{...p.pagamentos,[eventId]:ev}}}};
}
export function creditar(plano,pid,eid,quando,hoje,aud){
 const p=plano?.parcelas?.[pid],ev=p?.pagamentos?.[eid];
 if(!ev||ev.creditadoEm)throw Error('Pagamento não encontrado ou já creditado.');
 if(data(quando)<ev.pagoEm||quando>data(hoje))throw Error('A data do crédito não pode ser futura nem anterior ao pagamento.');
 return {...plano,...aud,parcelas:{...plano.parcelas,[pid]:{...p,pagamentos:{...p.pagamentos,[eid]:{...ev,creditadoEm:quando}}}}};
}
export function parcelaResumo(p,hoje){
 const dinheiro=vals(p.pagamentos);
 const pago=somar(dinheiro,e=>e.centavos),creditado=somar(dinheiro,e=>e.creditadoEm&&e.creditadoEm<=hoje?e.centavos:0),saldo=Math.max(p.centavos-pago,0);
 const atrasado=saldo>0&&p.vencimento<hoje;
 return {pago,creditado,saldo,atrasado,status:saldo?(pago?(atrasado?'Parcial em atraso':'Parcial'):(atrasado?'Vencido':'Em aberto')):'Pago'};
}
export function planoResumo(p,hoje){
 const rs=vals(p.parcelas).map(x=>parcelaResumo(x,hoje));
 const pago=somar(rs,x=>x.pago),creditado=somar(rs,x=>x.creditado),saldo=somar(rs,x=>x.saldo),vencido=somar(rs,x=>x.atrasado?x.saldo:0);
 const prevista=p.comissao?Math.round((p.comissao.maoDeObraCentavos??p.totalCentavos)*p.comissao.bps/10000):0;
 const comissao=p.totalCentavos?Number(BigInt(prevista)*BigInt(creditado)/BigInt(p.totalCentavos)):0;
 return {pago,creditado,saldo,vencido,aCompensar:pago-creditado,prevista,comissao};
}
export function previsao(planos,hoje){
 const totais={saldo:0,pago:0,creditado:0,aCompensar:0,vencido:0,comissao:0,prevista:0},comissoes=new Map(),creditos=[];
 for(const p of vals(planos)){
  const r=planoResumo(p,hoje);
  for(const k of Object.keys(totais))totais[k]+=r[k];
  if(p.comissao)comissoes.set(p.comissao.responsavel,(comissoes.get(p.comissao.responsavel)??0)+r.comissao);
  for(const pp of vals(p.parcelas))for(const e of vals(pp.pagamentos))if(!e.creditadoEm)creditos.push({cliente:p.cliente,placa:p.placa,...e});
 }
 creditos.sort((a,b)=>(a.creditoPrevisto??'9999').localeCompare(b.creditoPrevisto??'9999'));
 return {totais,creditos,comissoes:[...comissoes]};
}

/** Caixa recebe apenas o que já caiu. Dinheiro e Pix confirmados entram no mesmo commit da OS cobrada. */
export function receberImediato(plano, {id,os,totalCentavos,maoDeObraCentavos,responsavel,eventId,...d},aud){
 if(!['pix','dinheiro'].includes(d.forma))throw Error('Use dinheiro ou Pix já recebido para esta operação.');
 if(plano&&plano.totalCentavos!==totalCentavos)throw Error('O total autorizado mudou. Concilie a cobrança existente antes de receber.');
 if(plano?.parcelas?.p01?.pagamentos?.[eventId]){
  const e=plano.parcelas.p01.pagamentos[eventId];
  if(e.centavos===d.centavos&&e.forma===d.forma&&e.pagador===d.pagador.trim()&&e.pagoEm===d.pagoEm&&e.creditadoEm===d.pagoEm)return {...plano,...aud};
  throw Error('Este comprovante já está associado a outro recebimento.');
 }
 const atual=plano??criarPlano({id,os,centavos:totalCentavos,quantidade:1,primeira:d.pagoEm,meio:d.forma,
  responsavel,bps:responsavel?5000:0,maoDeObraCentavos},aud);
 if(Object.keys(atual.parcelas??{}).length!==1||!['dinheiro','pix'].includes(atual.parcelas.p01?.forma))throw Error('Há outro plano para esta OS. Registre o pagamento na parcela existente.');
 return creditar(baixar(atual,'p01',eventId,d,aud),'p01',eventId,d.pagoEm,d.hoje,aud);
}
export function reunirCaixaComCreditos(caixa,planos){
 const juntados=[...caixa],legados=new Set(caixa.filter(([,m])=>m.ordemId&&m.tipo==='recebimento').map(([,m])=>m.ordemId));
 for(const [ordemId,plano] of planos){
  // Não inventar conciliação para vínculo legado: conservar o caixa manual como fonte até revisão.
  if(legados.has(ordemId))continue;
  for(const [pid,p] of Object.entries(plano.parcelas??{}))for(const [eid,e] of Object.entries(p.pagamentos??{})){
   if(e.creditadoEm&&!e.estornado)juntados.push(['credito-'+ordemId+'-'+pid+'-'+eid,{
    ordemId,tipo:'recebimento',data:e.creditadoEm,centavos:e.centavos,forma:e.forma,descricao:'Crédito confirmado · '+e.pagador}]);
  }
 }
 return juntados;
}
