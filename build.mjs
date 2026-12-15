import {mkdir,writeFile,copyFile,readFile,cp} from 'node:fs/promises';
import {configBuildMuse,BUILD_TESTE} from './sandbox-muse.mjs';
let config;
try{config=configBuildMuse(process.env);}catch(e){throw Error('Build de teste bloqueado: '+e.message);}
const campos=['apiKey','authDomain','databaseURL','projectId','messagingSenderId','appId'];
const publico=config?Object.fromEntries(campos.filter(k=>typeof config[k]==='string').map(k=>[k,config[k]])):null;
await mkdir('dist',{recursive:true});
for(const f of ['sandbox-muse.mjs','app.css','app.mjs','core.mjs','nav-core.mjs','importar-pdf.mjs','importar-pdf-core.mjs','desk-core.mjs','desk.mjs','inventory.mjs','nfe.mjs','cadastro-nfe.mjs','recebiveis.mjs','recebiveis-core.mjs','app.webmanifest','icone.svg','icone-192.png','icone-512.png'])await copyFile(f,'dist/'+f);
const [source,css]=await Promise.all([readFile('index.html','utf8'),readFile('app.css','utf8')]);
const link='<link rel="stylesheet" href="./app.css">';
if(!source.includes(link)||/<\/style(?:\s|>)/i.test(css))throw Error('Não foi possível empacotar os estilos da oficina.');
await writeFile('dist/index.html',source.replaceAll('__MUSE_BUILD__',BUILD_TESTE).replace(link,()=>'<style id="oficina-estilos">'+css+'</style>'));
await writeFile('dist/config.mjs','export const firebaseConfig = '+JSON.stringify(publico)+';\n');

await mkdir('dist/pdf',{recursive:true});
const vendor='node_modules/pdfjs-dist/legacy/build/';
for(const [fonte,destino] of [['pdf.min.mjs','pdf.mjs'],['pdf.worker.min.mjs','pdf.worker.mjs'],['pdf.renderer.min.mjs','pdf.renderer.mjs']])await copyFile(vendor+fonte,'dist/pdf/'+destino);
await copyFile('node_modules/pdfjs-dist/LICENSE','dist/pdf/LICENSE-PDFjs.txt');
await cp('node_modules/pdfjs-dist/standard_fonts','dist/pdf/standard_fonts',{recursive:true});
