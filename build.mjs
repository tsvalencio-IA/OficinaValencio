import {mkdir,writeFile,copyFile} from 'node:fs/promises';
import {confereFirebase} from './core.mjs';
const entrada=process.env.FIREBASE_WEB_CONFIG;
if(!entrada)throw Error('Configure FIREBASE_WEB_CONFIG antes de publicar.');
let config;
try{config=confereFirebase(JSON.parse(entrada));}catch{throw Error('FIREBASE_WEB_CONFIG inválida ou Auth e RTDB de projetos diferentes.');}
if(config.projectId!=='valencionardim')throw Error('Este build só aceita o projeto dedicado da Oficina Valêncio.');
const campos=['apiKey','authDomain','databaseURL','projectId','storageBucket','messagingSenderId','appId'];
const publico=Object.fromEntries(campos.filter(k=>typeof config[k]==='string').map(k=>[k,config[k]]));
await mkdir('dist',{recursive:true});
for(const f of ['index.html','app.css','app.mjs','core.mjs','staff.mjs','desk-core.mjs','desk.mjs','inventory.mjs','nfe.mjs','cadastro-nfe.mjs','recebiveis.mjs','recebiveis-core.mjs','app.webmanifest','sw.js','icone.svg','icone-192.png','icone-512.png'])await copyFile(f,'dist/'+f);
await writeFile('dist/config.mjs','export const firebaseConfig = '+JSON.stringify(publico)+';\n');
