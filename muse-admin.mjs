/* Operação administrativa: execute como proprietário do projeto separado, usando Firebase CLI. */
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {projetoMuse,baseMuse} from './sandbox-muse.mjs';

const [acao,alvo,confirmacao,...uids]=process.argv.slice(2);
const projeto=projetoMuse(alvo);
if(!['configurar','reiniciar'].includes(acao)||confirmacao!=='CONFIRMO-'+projeto||
 uids.length!==(acao==='configurar'?3:1)||new Set(uids).size!==uids.length||
 !uids.every(uid=>/^[A-Za-z0-9_-]{10,128}$/.test(uid)))throw Error(
 'Uso: node muse-admin.mjs configurar|reiniciar PROJETO CONFIRMO-PROJETO UID_GESTOR [UID_OPERADOR UID_CONSULTA]');
const exec=(...args)=>execFileSync('firebase',args,{encoding:'utf8',stdio:['ignore','pipe','inherit']});
const instancia=projeto+'-default-rtdb';
const dir=mkdtempSync(join(tmpdir(),'oficina-muse-'));
process.once('exit',()=>rmSync(dir,{recursive:true,force:true}));
const valor=(url)=>{
 const out=join(dir,'leitura.json');
 exec('database:get',url,'--project',projeto,'--instance',instancia,'--output',out);
 return JSON.parse(readFileSync(out,'utf8'));
};
const marker={tipo:'oficina-muse-qa',projeto};
const seed=baseMuse(uids[0]);
if(acao==='configurar'){
 if(valor('/')!==null)throw Error('A base não está vazia. Configuração inicial recusada.');
}else{
 const ativo=valor('/ambiente');
 if(ativo?.tipo!==marker.tipo||ativo?.projeto!==projeto||valor('/acessos/'+uids[0])!=='superadmin')
  throw Error('O marcador e o gestor não confirmam esta base de teste. Nenhum dado foi removido.');
}
try{
 const arquivo=join(dir,'muse.json');
 const registro=acao==='configurar'?{ambiente:marker,acessos:{[uids[0]]:'superadmin',[uids[1]]:'gestor',[uids[2]]:'leitura'},oficina:seed}:seed;
 writeFileSync(arquivo,JSON.stringify(registro),{mode:0o600});
 exec('database:set',acao==='configurar'?'/':'/oficina',arquivo,'--project',projeto,'--instance',instancia,'--force');
 if(acao==='configurar'){
  exec('deploy','--only','database','--config','firebase.json','--project',projeto);
 }
 if(valor('/oficina/veiculos/teste-muse-veiculo/placa')!=='TST1A23'||valor('/oficina/ordens')!==null)
  throw Error('Não foi possível confirmar o estado inicial.');
 console.log('Base de teste confirmada: '+projeto+'; Pátio vazio; TST1A23 disponível.');
}finally{rmSync(dir,{recursive:true,force:true});}
