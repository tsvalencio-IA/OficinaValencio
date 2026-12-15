import {confereFirebase} from './core.mjs';

export const OFICINA_TESTE='Oficina Teste Muse';
export const AVISO_TESTE='AMBIENTE DE TESTE — dados fictícios';
export const BUILD_TESTE='oficina-muse-qa-1';
export const ROTULOS=Object.freeze({superadmin:'Gestor de teste (caixa e financeiro)',gestor:'Operador de teste (Pátio)',leitura:'Consulta (somente leitura)'});

export function projetoMuse(id){
 if(!/^oficina-valencio-muse-[a-z0-9]{2,8}$/.test(id??''))throw Error('Use somente um projeto exclusivo oficina-valencio-muse-<sufixo>.');
 return id;
}
export function validaConfigMuse(config){
 const id=projetoMuse(config?.projectId);
 confereFirebase(config);
 const db=new URL(config.databaseURL);
 if(!db.hostname.startsWith(id+'-default-rtdb.'))throw Error('Use a instância padrão do projeto Muse.');
 if(!/^\d+$/.test(config.messagingSenderId??'')||!config.appId.startsWith('1:'+config.messagingSenderId+':web:'))throw Error('A configuração deve vir inteira do app Web de teste.');
 if(config.storageBucket&&![id+'.firebasestorage.app',id+'.appspot.com'].includes(config.storageBucket))throw Error('Bucket fora do projeto de teste.');
 return config;
}
export function configBuildMuse(env){
 if(env.VERCEL_ENV==='production'||env.VERCEL_TARGET_ENV==='production')throw Error('O build Muse não pode ser publicado em produção neste projeto Vercel.');
 if(!env.MUSE_FIREBASE_WEB_CONFIG)return null;
 return validaConfigMuse(JSON.parse(env.MUSE_FIREBASE_WEB_CONFIG));
}
export function perfilMuse(){return {nome:OFICINA_TESTE,endereco:'Dados fictícios · não pagar'};}
export function baseMuse(uid,agora=Date.now()){
 if(!/^[A-Za-z0-9_-]{10,128}$/.test(uid??''))throw Error('Informe o UID do gestor de teste.');
 const origem={updatedBy:uid,updatedAt:agora};
 return {
  perfil:perfilMuse(),
  clientes:{'teste-muse-cliente':{nome:'Cliente Teste Muse (fictício)',...origem}},
  veiculos:{'teste-muse-veiculo':{clienteId:'teste-muse-cliente',tipo:'Automóvel',marca:'Fiat',modelo:'Veículo Teste Muse',ano:'2014',placa:'TST1A23',...origem}}
 };
}
