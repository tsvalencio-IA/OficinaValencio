# Oficina Valêncio · gestor leve (prévia)
 
Base funcional de homologação. Usa o fluxo de clientes → veículos → OS e a separação entre cotação e gestão observados no S.O.S. Valêncio, branch `oficial`, commit `6f90a3a662c751a6879c1fe6908b33a52674f398`. A interface e o armazenamento foram reestruturados, não é uma cópia integral. Não inclui integrações ou dados antigos, nem dependência do backend antigo. O comparador da prévia é manual; não usa IA nem o processamento de áudio do Valêncio OS.
 
## Teste local
 
1. Execute `python -m http.server 8000` nesta pasta.
2. Abra http://localhost:8000 e clique em **Experimentar com dados fictícios**.
3. Cadastre cliente e veículo fictícios, monte a OS, compare cotações pela referência exata e use **Imprimir / PDF**. A demonstração não grava nada e termina ao sair. Ela não é a oficina real.
4. Testes de lógica: `node --test test/core.test.mjs`.
 
## Ativação do banco novo (não feita nesta entrega)
 
- Crie um projeto separado no Firebase, ative Authentication por e-mail/senha e Realtime Database em modo bloqueado. Não habilite escrita pública. Não copie a base antiga.
- Configure a aplicação web do projeto no ambiente de homologação, em `config.mjs`. Não inclua segredo de serviço, senha, chave de terceiros ou dados de cliente no GitHub. Se usar implantação estática, proteja a administração com o login e as regras; nunca trate a config web como controle de acesso.
- Aplique `database.rules.json` **somente no projeto novo**. Antes de dados reais, teste no emulador e com contas de teste que anônimo e usuário sem função não leem dados e que leitura não grava.
- Crie o primeiro usuário no Firebase Authentication. Atribua `acessos/<UID> = "superadmin"` pelo console do projeto, com a conta proprietária. Os outros papéis são `gestor` e `leitura`. Não há cadastro aberto nem senha padrão; um usuário comum não pode alterar a própria função.
- O painel Super Admin incluído edita o cabeçalho da oficina. A ligação ao Super Admin central existente não foi ativada; isso exigirá o novo projeto e validação separada, sem editar o legado agora.
- Sirva por HTTPS para instalação pelo navegador no Windows; o manifesto não é um executável. Não há hospedagem nem instalação de produção nesta prévia. Mantenha a publicação e o projeto da oficina separados do S.O.S. original.
 
A lista exibe até 100 registros recentes por seção. Antes de produção, validar paginação para o volume real, regras com emulador, concorrência de edição, instalação física, o PDF final e o fluxo de cotação do sistema anterior.


### Equipe
Depois de publicar estas regras no Realtime Database e vincular o primeiro `superadmin` manualmente, entre como gestor geral e abra **Equipe**. Cadastre nome, e-mail e perfil (operação ou consulta). O novo funcionário define a senha pelo e-mail do Firebase e então entra no link da oficina. Se o e-mail falhar, use **Reenviar e-mail de acesso**. Bloquear revoga o acesso ao Realtime Database sem apagar a conta Firebase ou o histórico. O recurso não cadastra outro gestor geral. A aba exige Firebase real; não opera no modo fictício. Não coloque UIDs, configuração de produção ou dados de funcionários no repositório público.

### Operação da oficina
Pátio em sete colunas com leitura dos status já existentes, OS com grade de peças e serviços, cotação com entrada no estoque, histórico de compra/aplicação, caixa de acesso exclusivo do superadmin e assistente local de consultas verificáveis. Publique as regras RTDB desta versão antes de promover a aplicação. O Caixa não é a DRE contábil, e o assistente local não usa um modelo de linguagem nem envia dados para fora. Cadastros antigos do S.O.S. nunca são importados.

### Cadastro, NF-e e contas a receber
- A ficha interna pesquisa clientes por nome, documento, telefone, e-mail e placas dos veículos. Mostra histórico das OS recentes; não é um portal público.
- A OS lê XML de NF-e modelo 55 no navegador, mostra produtos, custos e duplicatas do fornecedor. Importa somente peças selecionadas com preço de venda conferido, guarda a origem fiscal e evita duplicar chave/item dentro da mesma OS. Não valida a nota na SEFAZ e não dá entrada automática no estoque ou no contas a pagar.
- Financeiro controla parcelas, linha digitável de boletos já emitidos, pagador, datas de pagamento e de crédito e comissão proporcional ao valor confirmado. Só o gestor geral acessa as cobranças. Créditos confirmados compõem o Caixa; o app não emite boleto bancário, não baixa banco automaticamente e não transfere comissão.
- Publique as regras desta versão no ValencioNardim antes de promover a interface. Não reimporte dados para atualizar as regras.

### Login e importação de OS em PDF
A opção **Manter login neste aparelho** usa a persistência de sessão do Firebase; não grava a senha no aplicativo. O navegador pode oferecer seu gerenciador de senhas. Use **Sair** em dispositivos compartilhados.

**Importar PDF de OS** lê localmente o PDF com texto no padrão da oficina, sugere o vínculo pela placa/nome e abre uma nova OS revisável. Não envia o PDF a terceiros, não sobrescreve cliente e não registra pagamentos. PDFs digitalizados (imagem) exigem OCR e não são suportados. As regras RTDB não mudam para esta versão.
