# BiblioTech

Site estático com catálogo local de demonstração. Para usar contas reais, conecte o Supabase Auth conforme abaixo.

## Conectar ao Supabase

1. Crie um projeto no [Supabase](https://supabase.com/) e abra as configurações de API do projeto.
2. Copie a Project URL e a chave pública `publishable` (ou `anon` legada). Nunca coloque uma `service_role` ou outra chave secreta no navegador.
3. Em `auth-config.js`, altere `authMode` para `supabase` e substitua `supabaseUrl` e `supabasePublishableKey` pelos valores do projeto.
4. Em **Authentication → URL Configuration**, defina a URL pública do site como **Site URL** e adicione as URLs usadas pelo projeto à lista de URLs permitidas para redirecionamento. Inclua também `redefinir-senha.html`. Para desenvolvimento, use a URL exibida pelo seu servidor local, por exemplo `http://localhost:5500/**`.
5. Abra o site por um servidor local ou hospede-o em uma plataforma estática. Não use `file://` para a integração real, pois o fluxo de confirmação precisa de uma URL de retorno permitida.
6. Teste criando uma conta e entrando. A senha exige no mínimo 8 caracteres, uma letra maiúscula, um número e um caractere especial. O Supabase Auth armazena e valida a senha; este projeto não cria tabela de usuários nem salva senha no navegador no modo Supabase.

O cadastro entra automaticamente quando o Supabase retorna uma sessão. Se a confirmação por e-mail estiver habilitada, a pessoa precisará confirmar o endereço antes de entrar; para um protótipo que exige entrada imediata, desative a confirmação de e-mail nas configurações de Auth. Em um site público, mantenha a confirmação ativada.

O acervo contém conteúdo de demonstração no `app.js`. As páginas `livros.html` e `card2.html` exigem uma sessão de autenticação para navegação comum. A proteção de página evita a navegação comum sem sessão, mas não protege arquivos PDF que estejam em pastas públicas do site. Para restringir PDFs de verdade, armazene-os em um bucket privado do Supabase Storage e gere URLs temporárias após validar a sessão/permissão. As tabelas e APIs também precisam de políticas RLS. Nunca confie em permissões de administrador definidas pelo navegador.

## Modo local

`auth-config.js` está configurado para `authMode: 'supabase'`. Para usar o modo local de demonstração, altere manualmente para `local`; nesse modo, as contas ficam apenas neste navegador e não devem ser usadas com dados reais.

## Recursos que ainda são demonstrações locais

- Favoritos e preferências visuais ficam no armazenamento do navegador.
- O perfil e o formulário de suporte exibem estados de demonstração; ainda não gravam dados em tabelas do Supabase.
- A opção de cadastro administrativo permanece desabilitada até que o fluxo público de solicitação, token e aprovação seja integrado e validado no banco/RLS. Nenhum formulário do navegador pode conceder perfil administrativo.
- O catálogo usa dados estáticos em `app.js`. As capas e os PDFs são arquivos externos ao ZIP e podem ser adicionados posteriormente nas pastas correspondentes. Quando uma capa estiver ausente, o card mantém um espaço de fallback em vez de exibir o ícone de imagem quebrada.

## Limites desta versão

- O painel `admi-usuarios.html` ainda é apenas uma tela de protótipo e não possui autorização administrativa real. Não publique nem utilize essa página para consultar dados reais antes da implementação de políticas RLS e validação de perfil no Supabase.
- A autenticação real depende de acesso ao Supabase e das URLs de redirecionamento configuradas no painel do projeto.


## Fluxo de solicitação administrativa (atualização)
1. Execute `SUPABASE_SOLICITACOES_ADMIN.sql` no SQL Editor do Supabase.
2. O usuário entra na conta e abre `ativar-admin.html` (o cadastro Supabase já direciona para essa página após autenticação).
3. Em **Solicitar acesso administrativo**, o usuário envia a solicitação. Nome e e-mail cadastrados são apresentados no painel administrativo.
4. Um administrador ativo seleciona a solicitação e gera o token. O token continua sendo criado pela função `gerar_token_administrador` já existente e é exibido uma única vez.
5. O administrador envia o token ao solicitante, que usa **Já tenho um token** para abrir a janela modal e validar o código.

A migração pressupõe que a tabela `public.usuarios` tenha as colunas `id`, `auth_user_id`, `nome`, `email`, `perfil` e `status`, e que as funções existentes `gerar_token_administrador`, `validar_token_administrador`, `listar_tokens_administrador` e `revogar_token_administrador` já estejam instaladas. A validação final do token deve atualizar `usuarios.perfil` para `Administrador` e manter `status = 'Ativo'`.
