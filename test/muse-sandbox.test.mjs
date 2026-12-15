import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { OFICINA_TESTE,configBuildMuse,validaConfigMuse,baseMuse } from '../sandbox-muse.mjs';
const id='oficina-valencio-muse-t1';
const cfg={projectId:id,authDomain:id+'.firebaseapp.com',databaseURL:'https://'+id+'-default-rtdb.firebaseio.com',apiKey:'fake-test-config',messagingSenderId:'123',appId:'1:123:web:123'};
test('a variável de produção nunca é usada e preview sem config não liga o Firebase',()=>{
 assert.equal(configBuildMuse({FIREBASE_WEB_CONFIG:JSON.stringify(cfg),VERCEL_ENV:'preview'}),null);
 for(const env of [{VERCEL_ENV:'production'},{VERCEL_TARGET_ENV:'production'}])assert.throws(()=>configBuildMuse({...env,MUSE_FIREBASE_WEB_CONFIG:JSON.stringify(cfg)}));
});
test('bloqueia projeto de produção, URL cruzada, domínio de Auth cruzado e bucket alheio',()=>{
 assert.deepEqual(validaConfigMuse(cfg),cfg);
 for(const changes of [
  {projectId:'valencionardim',authDomain:'valencionardim.firebaseapp.com',databaseURL:'https://valencionardim-default-rtdb.firebaseio.com'},
  {databaseURL:'https://valencionardim-default-rtdb.firebaseio.com'},
  {authDomain:'valencionardim.firebaseapp.com'},{storageBucket:'valencionardim.firebasestorage.app'},
 ])assert.throws(()=>validaConfigMuse({...cfg,...changes}));
});
test('seed recria apenas perfil, cliente e veículo fictícios sem OS nem dinheiro',()=>{
 const data=baseMuse('uidTesteDeMentira',123);
 assert.equal(data.perfil.nome,OFICINA_TESTE);
 assert.deepEqual(Object.keys(data).sort(),['clientes','perfil','veiculos']);
 assert.equal(data.veiculos['teste-muse-veiculo'].placa,'TST1A23');
 assert.equal(Object.hasOwn(data.perfil,'pix'),false);
});
test('PDF tem faixa de teste, nenhuma integração de e-mail e configurações protegidas',()=>{
 const app=readFileSync(new URL('../app.mjs',import.meta.url),'utf8');
 assert.match(app,/AVISO_TESTE\+' · '\+BUILD_TESTE,'muse-marca-pdf'/);
 assert.doesNotMatch(app,/sendPasswordResetEmail|createUserWithEmailAndPassword/);
 const {rules}=JSON.parse(readFileSync(new URL('../database.rules.json',import.meta.url),'utf8'));
 assert.equal(rules.oficina.perfil['.write'],false);
 assert.equal(rules.ambiente['.write'],false);
 for(const k of ['caixa','recebiveis']){assert.match(rules.oficina[k]['.read'],/superadmin/);assert.doesNotMatch(rules.oficina[k]['.read'],/gestor|leitura/);}
});
