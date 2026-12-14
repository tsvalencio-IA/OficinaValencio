import {cents} from './core.mjs';
import {qtdFiscal,subtotalItem} from './nfe.mjs';
const norm=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
const ident=v=>norm(v).replace(/[^a-z0-9]/g,'');
const dataCivil=v=>{
 const m=v?.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);if(!m)return '';
 const s=m[3]+'-'+m[2]+'-'+m[1],d=new Date(s+'T00:00:00Z');
 return Number.isFinite(+d)&&d.toISOString().slice(0,10)===s?s:'';
};
export function linhasPDF(items){
 const agrupados=new Map();
 for(const e of items){
  if(typeof e?.str!=='string'||!e.str.trim()||!e.transform)continue;
  const x=e.transform[4],y=e.transform[5],amp=e.width??0;
  if(!Number.isFinite(x)||!Number.isFinite(y))continue;
  const id=[...agrupados.keys()].find(k=>Math.abs(k-y)<=2.1)??y;
  if(!agrupados.has(id))agrupados.set(id,[]);
  agrupados.get(id).push({x,w:amp,s:e.str.trim()});
 }
 return [...agrupados.entries()].sort(([a],[b])=>b-a).map(([,a])=>a.sort((i,j)=>i.x-j.x));
}
const juntar=a=>a.map(x=>x.s).join(' ').replace(/\s+/g,' ').trim();
const moeda=s=>cents(s.replace(/\./g,'').replace(',','.'));
const real='R\\$\\s*([\\d.]+,\\d{2})';
const linhaItem=new RegExp('^(.{1,120}?)\\s+([0-9]{1,4}(?:[,.][0-9]{1,4})?)\\s+'+real+'\\s+'+real+'$');
export function interpretarOS(pages,campos={}){
 const linhas=pages.flatMap(linhasPDF), strings=linhas.map(juntar);
 if(strings.length<5)throw Error('Este PDF é uma imagem ou não tem texto legível. O importador ainda não faz OCR.');
 if(!strings.some(t=>/ordem de servi[cç]o/i.test(t)))throw Error('Não reconheci uma ordem de serviço nesse PDF.');
 let cliente='',placa='',tipo='',marca='',modelo='',km='',ano='',data='',queixa='',diagnostico='',grupo='',impresso=null;
 const itens=[],avisos=[];
 for(const [i,t] of strings.entries()){
  const n=norm(t),linha=linhas[i], prox=linhas[i+1]??[];
  if(!cliente&&/^cliente\s*:/.test(n))cliente=t.replace(/^cliente\s*:\s*/i,'').slice(0,180).trim();
  if(!cliente&&norm(linha[0]?.s)==='cliente'){
   const limite=linha[1]?.x??Infinity;
   cliente=juntar(prox.filter(c=>c.x<limite-3)).slice(0,180).trim();
  }
  if(/tipo.*marca.*modelo.*placa.*\bkm\b/.test(n)){
   const campos={};
   for(const cel of prox){
    const h=linha.filter(k=>cel.x>=k.x-4).at(-1);
    if(h)campos[norm(h.s)]=[campos[norm(h.s)],cel.s].filter(Boolean).join(' ');
   }
   const p=juntar(prox).toUpperCase().match(/\b([A-Z]{3})[ -]?([0-9][A-Z0-9][0-9]{2})\b/);
   if(p)placa=p[1]+p[2];
   tipo=(campos.tipo??'').slice(0,180);marca=(campos.marca??'').slice(0,180);
   modelo=(campos.modelo??'').slice(0,180);const k=String(campos.km??'').match(/^([\d.]+)$/)?.[1];
   if(k&&k.replace(/\D/g,'').length<=7)km=k.replace(/\D/g,'');
  }
  if(!placa){const p=t.match(/\bplaca\s*:\s*([A-Z]{3})[ -]?([0-9][A-Z0-9][0-9]{2})\b/i);if(p)placa=(p[1]+p[2]).toUpperCase();}
  if(!data){const x=t.match(/(?:realizaç[aã]o|data\s+do\s+serviço)\s*:\s*(\d{2}\/\d{2}\/\d{4})/i);if(x)data=dataCivil(x[1]);}
  if(!ano)ano=t.match(/\bano\s*:\s*(\d{4})\b/i)?.[1]??'';
  if(n.startsWith('queixa:'))queixa=t.slice(t.indexOf(':')+1).trim().slice(0,2000);
  if(n.startsWith('diagnostico:'))diagnostico=t.slice(t.indexOf(':')+1).trim().slice(0,2000);
  if(/^pecas(?: e materiais)?$/.test(n))grupo='P';
  if(/^servicos(?: e mao de obra)?$/.test(n))grupo='S';
  if(/^(?:pagamento via pix|valor total|total|total da ordem)\s*:?(?:\s|$)/.test(n)){
   grupo='';const z=t.match(new RegExp(real+'$'));if(z)impresso=moeda(z[1]);continue;
  }
  const item=grupo&&t.match(linhaItem);
  if(item){
   const q=qtdFiscal(item[2]);if(!q)throw Error('Há uma quantidade não suportada em um dos itens.');
   const it={tipo:grupo,desc:item[1],qtd:q/10000,centavos:moeda(item[3])};
   if(subtotalItem(it)!==moeda(item[4]))avisos.push('Confira o subtotal de '+it.desc+'.');
   itens.push(it);
  }else if(grupo&&t.includes('R$'))avisos.push('Uma linha da tabela não pôde ser extraída: '+t.slice(0,90));
 }
 const placaCampo=String(campos.placa??'').toUpperCase().replace(/[\s-]+/g,'');
 if(/^[A-Z]{3}\d[A-Z0-9]\d{2}$/.test(placaCampo)){
  if(placa&&placa!==placaCampo)avisos.push('A placa do campo preenchível difere da placa impressa; confira.');
  placa=placaCampo;
 }
 const kmCampo=String(campos.km??'').trim().replace(/\./g,'');
 if(/^\d{1,7}$/.test(kmCampo)){
  if(km&&km!==kmCampo)avisos.push('A quilometragem do campo preenchível difere do texto impresso; confira.');
  km=kmCampo;
 }
 if(!cliente||!placa||!data||!itens.length)throw Error('Não consegui ler cliente, placa, data e itens juntos. Use o modelo de OS do Valêncio com texto selecionável.');
 if(itens.length>60)throw Error('Essa OS passa de 60 itens e não foi carregada.');
 const soma=itens.reduce((a,i)=>a+subtotalItem(i),0);
 if(impresso!==null&&impresso!==soma)avisos.push('O total que li dos itens é diferente do total impresso. Confira todos os valores.');
 return {cliente,placa,tipo,marca,modelo,ano,km,data,queixa,diagnostico,itens,soma,avisos};
}
export function sugerirVinculo(f,clientes,veiculos){
 const placa=ident(f.placa), nome=ident(f.cliente);
 const carros=veiculos.filter(([,x])=>ident(x.placa)===placa);
 if(carros.length===1){
  const [id,v]=carros[0],c=clientes.find(([k])=>k===v.clienteId)?.[1];
  const confere=!!c&&ident(c.nome)===nome;
  return {carroId:id,clienteId:c?v.clienteId:'',divergente:!confere,motivo:confere?'Placa e nome coincidem no cadastro.':'A placa já existe, mas o nome do cliente não coincide. Confira antes de vincular.'};
 }
 const iguais=clientes.filter(([,c])=>ident(c.nome)===nome);
 return {carroId:'',clienteId:iguais.length===1?iguais[0][0]:'',divergente:carros.length>0||iguais.length>1,motivo:carros.length>1?'Há mais de um veículo com essa placa. Selecione conscientemente.':iguais.length===1?'Cliente encontrado pelo nome. Confira o veículo.':iguais.length>1?'Mais de um cliente tem esse nome. Escolha a ficha certa.':'Sem correspondência exata. Selecione o cliente ou faça o cadastro antes.'};
}
export function encontrarOSIgual(pdf,ordens){
 const sig=items=>Object.values(items??{}).map(i=>[i.tipo,norm(i.desc),Number(i.qtd),i.centavos].join('|')).sort().join('\n');
 const a=sig(pdf.itens);
 return ordens.find(([,o])=>o.data===pdf.data&&ident(o.veiculo?.placa)===ident(pdf.placa)&&a===sig(o.itens));
}
export async function lerArquivoOS(file){
 if(file.size>10*1024*1024)throw Error('Use um PDF com até 10 MB.');
 const pdfjs=await import('./pdf/pdf.mjs');
 pdfjs.GlobalWorkerOptions.workerSrc=new URL('./pdf/pdf.worker.mjs',import.meta.url).href;
 const fontBase=new URL('./pdf/standard_fonts/',import.meta.url);
 const fontPath=fontBase.protocol==='file:'?decodeURIComponent(fontBase.pathname):fontBase.href;
 const task=pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,disableFontFace:true,isOffscreenCanvasSupported:false,isImageDecoderSupported:false,useWasm:false,standardFontDataUrl:fontPath});
 try{
  const d=await task.promise;
  if(d.numPages>12)throw Error('Importe uma OS por vez, até 12 páginas.');
  let qtd=0;const pages=[],campos={};
  for(let i=1;i<=d.numPages;i++){
   const p=await d.getPage(i),t=await p.getTextContent();
   qtd+=t.items.length;if(qtd>16000)throw Error('PDF com texto acima do limite da importação.');
   pages.push(t.items);
   // Os PDFs preenchíveis da oficina gravam placa e KM como campos PDF, fora da camada de texto.
   for(const a of await p.getAnnotations({intent:'display'})){
    if(a.subtype!=='Widget'||typeof a.fieldValue!=='string')continue;
    const n=norm(a.fieldName);
    if(n==='placa'&&!campos.placa)campos.placa=a.fieldValue;
    if((n==='quilometragem (km)'||n==='quilometragem'||n==='km')&&!campos.km)campos.km=a.fieldValue;
   }
   p.cleanup();
  }
  return interpretarOS(pages,campos);
 }finally{await task.destroy();}
}
