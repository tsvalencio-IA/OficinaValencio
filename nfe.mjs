const values=(e,n)=>Array.from(e?.children??[]).filter(x=>x.localName===n);
const node=(e,n)=>values(e,n)[0];
const txt=(e,n)=>node(e,n)?.textContent?.trim()??'';
const limpa=(v,n)=>String(v??'').replace(/[\u0000-\u001f\u007f]+/g,' ').replace(/\s+/g,' ').trim().slice(0,n);
export function qtdFiscal(v){
 const a=String(v??'').trim().replace(',','.');
 if(!/^\d{1,4}(?:\.\d{1,4})?$/.test(a))return null;
 const [i,f='']=a.split('.');
 const q=Number(i)*10000+Number(f.padEnd(4,'0'));
 return q>0?q:null;
}
export function subtotalItem(i){
 const q=qtdFiscal(i.qtd);
 if(!q||!Number.isSafeInteger(i.centavos)||i.centavos<0)throw Error('Quantidade ou valor inválido.');
 return Number((BigInt(q)*BigInt(i.centavos)+5000n)/10000n);
}
function inteiroFiscal(v,label,max=999999999){
 if(!/^\d{1,8}(?:\.\d{1,2})?$/.test(v))throw Error('Valor fiscal inválido: '+label+'.');
 const [i,f='']=v.split('.');
 const r=Number(i)*100+Number(f.padEnd(2,'0'));
 if(r>max)throw Error('Valor acima do limite: '+label+'.');
 return r;
}
const chaveFmt=/^\d{44}$/;
const dataFmt=/^\d{4}-\d{2}-\d{2}$/;
export function lerNFe(xml,DP=globalThis.DOMParser){
 if(typeof xml!=='string'||xml.length>2_100_000)throw Error('Use um XML de NF-e de até 2 MB.');
 if(/<!\s*(?:DOCTYPE|ENTITY)\b/i.test(xml))throw Error('XML com declaração externa não é aceito.');
 const doc=new DP().parseFromString(xml,'application/xml');
 if(doc.getElementsByTagNameNS('*','parsererror').length||doc.doctype)throw Error('XML inválido ou incompleto.');
 const r=doc.documentElement;
 if(!r||!['NFe','nfeProc'].includes(r.localName)||r.namespaceURI!=='http://www.portalfiscal.inf.br/nfe')throw Error('Use o XML original de NF-e 55. DANFE (PDF), NFC-e, CT-e e NFS-e não são este formato.');
 const n=r.localName==='nfeProc'?node(r,'NFe'):r, inf=node(n,'infNFe'), ide=node(inf,'ide');
 if(txt(ide,'mod')!=='55')throw Error('Só NF-e modelo 55 nesta importação.');
 const status=node(node(r,'protNFe'),'infProt');
 if(r.localName==='nfeProc'&&status&&!['100','150'].includes(txt(status,'cStat')))throw Error('O protocolo no arquivo não indica autorização da nota.');
 const id=inf?.getAttribute('Id')?.replace(/^NFe/,'')??'';
 if(!chaveFmt.test(id)||(status&&txt(status,'chNFe')&&txt(status,'chNFe')!==id))throw Error('Chave de acesso da NF-e inválida ou divergente.');
 const numero=txt(ide,'nNF'), data=(txt(ide,'dhEmi')||txt(ide,'dEmi')).slice(0,10), fornecedor=limpa(txt(node(inf,'emit'),'xNome'),120);
 if(!/^\d{1,9}$/.test(numero)||!dataFmt.test(data)||!fornecedor)throw Error('Nota sem número, data ou fornecedor.');
 const usados=new Set();
 const itens=values(inf,'det').map(d=>{
  const idx=Number(d.getAttribute('nItem')),p=node(d,'prod');
  const descricao=limpa(txt(p,'xProd'),120),referencia=limpa(txt(p,'cProd'),100), unidade=limpa(txt(p,'uCom'),10);
  const q=qtdFiscal(txt(p,'qCom')), custoUnit=txt(p,'vUnCom');
  if(!Number.isInteger(idx)||idx<1||idx>999||usados.has(idx)||!q||!descricao||!referencia||!unidade||!/^\d{1,10}(?:\.\d{1,10})?$/.test(custoUnit))throw Error('Item fiscal inválido na NF-e. Confira a linha '+idx+'.');
  usados.add(idx);
  const custoTotal=inteiroFiscal(txt(p,'vProd'),'produto '+idx);
  return {idx,qtd:q/10000,descricao,referencia,unidade,custoUnit,custoTotal};
 });
 if(!itens.length||itens.length>999)throw Error('Nenhum item válido para importar.');
 const total=node(node(inf,'total'),'ICMSTot');
 const valorNota=txt(total,'vNF')?inteiroFiscal(txt(total,'vNF'),'total da nota',9999999999):null;
 const duplicatas=values(node(inf,'cobr'),'dup').flatMap(d=>{
  const vence=txt(d,'dVenc'),v=txt(d,'vDup');
  return dataFmt.test(vence)&&v?[{numero:limpa(txt(d,'nDup'),24),vence,centavos:inteiroFiscal(v,'duplicata',9999999999)}]:[];
 });
 return {chave:id,numero,data,fornecedor,itens,duplicatas,valorNota,protocolo:!!status};
}
export function itemVinculado(nf,item,centavos){
 if(!Number.isInteger(centavos)||centavos<0||centavos>999999999)throw Error('Informe o preço de venda unitário.');
 return {tipo:'P',desc:item.descricao,qtd:item.qtd,centavos,nf:{chave:nf.chave,numero:nf.numero,item:item.idx,fornecedor:nf.fornecedor,referencia:item.referencia,unidade:item.unidade,custoXmlCentavos:item.custoTotal,custoUnit:item.custoUnit}};
}
export function chaveItem(i){return i?.nf?i.nf.chave+':'+i.nf.item:null;}
