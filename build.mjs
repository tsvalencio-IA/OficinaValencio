import {mkdir,writeFile,copyFile,readFile,cp} from 'node:fs/promises';
import {confereFirebaseOficina} from './core.mjs';
const modo=process.env.OFICINA_BUILD_MODE??'producao';
const entrada=process.env.FIREBASE_WEB_CONFIG;
if(!entrada)throw Error('Configure FIREBASE_WEB_CONFIG antes de publicar.');
let config;
try{config=confereFirebaseOficina(JSON.parse(entrada),modo);}catch{throw Error('FIREBASE_WEB_CONFIG inválida ou Auth e RTDB de projetos diferentes.');}

const campos=['apiKey','authDomain','databaseURL','projectId','storageBucket','messagingSenderId','appId'];
const publico=Object.fromEntries(campos.filter(k=>typeof config[k]==='string').map(k=>[k,config[k]]));
await mkdir('dist',{recursive:true});
for(const f of ['app.css','app.mjs','core.mjs','staff.mjs','operacao-os.mjs','orcamento-core.mjs','recepcao-core.mjs','recepcao-store.mjs','recepcao.mjs','nav-core.mjs','agenda-core.mjs','agenda.mjs','importar-pdf.mjs','importar-pdf-core.mjs','desk-core.mjs','desk.mjs','inventory.mjs','nfe.mjs','cadastro-nfe.mjs','recebiveis.mjs','recebiveis-core.mjs','app.webmanifest','sw.js','icone.svg','icone-192.png','icone-512.png'])await copyFile(f,'dist/'+f);
const [source,css]=await Promise.all([readFile('index.html','utf8'),readFile('app.css','utf8')]);
const link='<link rel="stylesheet" href="./app.css">';
if(!source.includes(link)||/<\/style(?:\s|>)/i.test(css))throw Error('Não foi possível empacotar os estilos da oficina.');
await writeFile('dist/index.html',source.replace(link,()=>'<style id="oficina-estilos">'+css+'</style>').replace('<html lang="pt-BR"','<html lang="pt-BR" data-ambiente-oficina="'+modo+'"'));
await writeFile('dist/config.mjs','export const firebaseConfig = '+JSON.stringify(publico)+';\n');

await mkdir('dist/pdf',{recursive:true});
const vendor='node_modules/pdfjs-dist/legacy/build/';
for(const [fonte,destino] of [['pdf.min.mjs','pdf.mjs'],['pdf.worker.min.mjs','pdf.worker.mjs'],['pdf.renderer.min.mjs','pdf.renderer.mjs']])await copyFile(vendor+fonte,'dist/pdf/'+destino);
await copyFile('node_modules/pdfjs-dist/LICENSE','dist/pdf/LICENSE-PDFjs.txt');
await cp('node_modules/pdfjs-dist/standard_fonts','dist/pdf/standard_fonts',{recursive:true});
