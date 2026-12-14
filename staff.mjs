export const funcoesEquipe=Object.freeze({gestor:'Operação (edita)',leitura:'Somente consulta',bloqueado:'Bloqueado'});
export function validaFuncionario({nome,email,funcao}){
 nome=String(nome??'').trim();email=String(email??'').trim().toLowerCase();
 if(!nome||nome.length>100)throw Error('Informe o nome do funcionário (até 100 caracteres).');
 if(email.length>254||!/^\S+@[^@\s]+\.[^@\s]+$/.test(email)||email.split('@').length!==2)throw Error('Informe um e-mail válido.');
 if(!['gestor','leitura'].includes(funcao))throw Error('Escolha um perfil de funcionário.');
 return {nome,email,funcao};
}
export function alteracaoEquipe(uid,dados,autor,agora){
 if(!/^[A-Za-z0-9_-]{1,128}$/.test(uid)||uid===autor||!Object.hasOwn(funcoesEquipe,dados.funcao))throw Error('Permissão inválida para a equipe.');
 return {['acessos/'+uid]:dados.funcao,['equipe/'+uid]:{nome:dados.nome,email:dados.email,funcao:dados.funcao,atualizadoPor:autor,atualizadoEm:agora}};
}
export function senhaDeAtivacao(){
 return 'Va!9'+Array.from(crypto.getRandomValues(new Uint8Array(24)),b=>b.toString(16).padStart(2,'0')).join('');
}
export async function cadastrarEquipe(dados,{criar,gravar,reverter,convidar}){
 const registro=validaFuncionario(dados);
 const conta=await criar(registro.email,senhaDeAtivacao());
 try{await gravar(conta.uid,registro);}
 catch(err){
  try{await reverter(conta);}catch{throw Error('Não confirmei o cadastro na oficina e não consegui desfazer a conta de login. Confira o acesso antes de tentar novamente.');}
  throw err;
 }
 try{await convidar(registro.email);return {emailEnviado:true};}
 catch{return {emailEnviado:false};}
}
