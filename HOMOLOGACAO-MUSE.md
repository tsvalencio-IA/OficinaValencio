# Oficina Teste Muse · homologação isolada
A versão vem do Oficina Valêncio, mas só funciona com um projeto Firebase Spark novo. Não reutilize `valencionardim`, a configuração de produção, credenciais reais ou exportação do banco real. Não faça merge desta branch para `main`.

## Provisionar (proprietário)
1. No [Firebase Console](https://console.firebase.google.com/), crie um projeto com ID `oficina-valencio-muse-<sufixo>` (2 a 8 caracteres alfanuméricos minúsculos no sufixo). Sem Analytics, sem faturamento. Ative Authentication → E-mail/senha e Realtime Database na instância padrão, em modo bloqueado. Registre um app Web sem Hosting.
2. No Authentication do **novo** projeto, crie três usuários com endereços exclusivos de teste e senhas fortes. Não use credenciais da produção, não convide por e-mail e não envie senhas no chat. Anote os UIDs na ordem: gestor geral, operador, consulta.
3. Na pasta desta branch, com Firebase CLI autenticado como proprietário do **projeto de teste**, rode:

   ```text
   node muse-admin.mjs configurar PROJETO CONFIRMO-PROJETO UID_GESTOR UID_OPERADOR UID_CONSULTA
   ```

   Substitua `PROJETO` pelo ID real nos dois campos. O comando valida o padrão, escolhe explicitamente a instância padrão do teste, recusa banco não vazio, grava somente o perfil e o seed fictício e aplica as regras. O perfil do gestor geral é `superadmin` só no projeto de teste; o operador edita e movimenta OS; consulta não grava e não lê caixa ou boletos. E-mail, WhatsApp, emissão/consulta de boleto, Pix e pagamentos externos não fazem parte deste ambiente. Registre apenas boletos já emitidos fictícios por lançamento manual no SaaS.
4. Na Vercel, no escopo **Preview, branch `homologacao-muse` somente**, salve o JSON completo da configuração Web de **teste** em `MUSE_FIREBASE_WEB_CONFIG` e refaça o deploy desta branch. Sem a variável, a página fica fechada. Parâmetro de URL não ativa outro ambiente. Não altere `FIREBASE_WEB_CONFIG`, a branch ou domínio de produção, nem afrouxe a proteção geral da Vercel. Se o preview exigir acesso Vercel, use acesso individual autorizado para este deploy ou um projeto de hospedagem exclusivo.
5. Entre em três sessões separadas no preview. Confirme a faixa, o build e o ID do projeto. O Pátio começa vazio. A busca por `TST1A23` encontra o único veículo fictício. Grave uma OS fictícia de identificação única e valide que ela e o PDF têm a faixa, que a segunda sessão vê a OS e que Consulta não pode movê-la nem ver Caixa. O proprietário confirma, pelo ambiente real em uma sessão separada, que a **OS fictícia criada no teste** não existe na produção, sem copiar nenhum registro real. Por fim, execute o reset abaixo e confirme a ausência da OS e a permanência das três contas. Só depois envie o link e o acesso de teste ao Muse por um canal seguro.

## Instância de homologação

A instância isolada `oficina-valencio-muse-qa-default-rtdb` foi provisionada em `europe-west1` no projeto Spark `oficina-valencio-muse-qa`. A configuração Web correspondente pertence apenas ao Preview desta branch. Não promova esse deployment para produção.

## Reset
```text
node muse-admin.mjs reiniciar PROJETO CONFIRMO-PROJETO UID_GESTOR
```

O comando confirma o ID, instância, marcador imutável `/ambiente` e UID gestor, substitui apenas `/oficina` pelo seed fictício, preserva contas e valida Pátio vazio e a placa de teste. Faça com os testadores fora do ambiente, evitando gravações concorrentes. Se um tester tiver aberto o app, peça para recarregar após o reset.

Powered by thIAguinho Soluções Digitais
