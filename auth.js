
(() => {
  'use strict';

  const USERS_KEY = 'bibliotech-users';
  const SESSION_KEY = 'usuario_logado';

  const config = window.BIBLIOTECH_CONFIG || {};
  const useSupabase = config.authMode === 'supabase';

  const supabaseReady = Boolean(
    useSupabase &&
    window.supabase?.createClient &&
    /^https:\/\/[\w-]+\.supabase\.co$/.test(config.supabaseUrl || '') &&
    config.supabasePublishableKey &&
    !config.supabasePublishableKey.includes('SUA_CHAVE')
  );

  const supabaseClient = supabaseReady
    ? window.supabase.createClient(
        config.supabaseUrl,
        config.supabasePublishableKey
      )
    : null;

  const readUsers = () => {
    try {
      const value = JSON.parse(localStorage.getItem(USERS_KEY) || '[]');
      return Array.isArray(value) ? value : [];
    } catch {
      return [];
    }
  };

  const saveSession = async user => {
    if (!user?.id) throw new Error('Usuário autenticado inválido.');

    let perfil = 'Aluno';
    let idUsuario = user.id;
    let nome = user.user_metadata?.full_name || user.email || 'Leitor';
    let status = 'Ativo';

    if (supabaseReady) {
      const { data, error } = await supabaseClient
        .from('usuarios')
        .select('id, nome, perfil, status')
        .eq('auth_user_id', user.id)
        .maybeSingle();

      if (error) throw new Error(`Não foi possível consultar seu perfil: ${error.message}`);
      if (!data) throw new Error('Sua conta foi autenticada, mas não foi encontrado um cadastro correspondente na tabela usuarios.');
      if (data.status !== 'Ativo') throw new Error('Esta conta não está ativa. Procure a administração da Bibliotech.');

      perfil = data.perfil || 'Aluno';
      idUsuario = data.id;
      nome = data.nome || nome;
      status = data.status || status;
    }

    const sessionUser = {
      id: idUsuario,
      auth_user_id: user.id,
      nome,
      email: user.email,
      perfil,
      status,
      tipo: perfil === 'Administrador' ? 'admin' : 'usuario'
    };
    localStorage.setItem(SESSION_KEY, JSON.stringify(sessionUser));
    renderHeaderSession(sessionUser);
    return sessionUser;
  };

  const renderHeaderSession = sessionUser => {
    const actions = document.querySelector('.site-header .header-actions');
    if (!actions || !sessionUser) return;

    actions.replaceChildren();
    const identity = document.createElement('span');
    identity.className = 'session-identity';
    identity.textContent = `Olá, ${sessionUser.nome || 'Leitor'}`;
    actions.append(identity);

    if (sessionUser.perfil === 'Administrador') {
      const adminLink = document.createElement('a');
      adminLink.href = 'admi-usuarios.html';
      adminLink.textContent = 'Painel administrativo';
      actions.append(adminLink);
    }

    const logout = document.createElement('button');
    logout.type = 'button';
    logout.className = 'button button-small';
    logout.textContent = 'Sair';
    logout.addEventListener('click', async () => {
      if (supabaseReady) {
        const { error } = await supabaseClient.auth.signOut();
        if (error) {
          console.error('Falha ao sair:', error);
          alert('Não foi possível encerrar a sessão. Tente novamente.');
          return;
        }
      }
      clearSession();
      location.assign('login.html');
    });
    actions.append(logout);
  };

  const renderGuestHeader = () => {
    const actions = document.querySelector('.site-header .header-actions');
    if (!actions) return;
    actions.replaceChildren();
    const login = document.createElement('a');
    login.href = 'login.html';
    login.textContent = 'Entrar';
    const register = document.createElement('a');
    register.href = 'cadastro.html';
    register.className = 'button button-small';
    register.textContent = 'Criar conta';
    actions.append(login, register);
  };

  const clearSession = () => {
    localStorage.removeItem(SESSION_KEY);
    renderGuestHeader();
  };

  const safeReturnUrl = () => {
    const target =
      new URLSearchParams(location.search).get('returnTo') || 'livros.html';

    return /^(livros|card2|inicio|favoritos|perfil|configura|sobre|suporte|admi-usuarios)\.html(?:[?#].*)?$/i.test(target)
      ? target
      : 'livros.html';
  };

  const currentPage = () => {
    const page = location.pathname.split('/').pop() || 'livros.html';
    return `${page}${location.search || ''}`;
  };

  const goToLogin = () => {
    location.replace(
      `login.html?returnTo=${encodeURIComponent(currentPage())}`
    );
  };

  const showConfigError = () => {
    alert(
      'A conexão com Supabase ainda não está configurada. Confira auth-config.js e a conexão com a internet.'
    );
  };

  // Valida a sessão diretamente no servidor do Supabase.
  // Retorna true somente quando existe um usuário autenticado.
  const syncSupabaseSession = async (redirectIfMissing = false) => {
    if (!supabaseReady) {
      clearSession();
      if (redirectIfMissing) goToLogin();
      return false;
    }

    try {
      const { data, error } = await supabaseClient.auth.getUser();
      if (error || !data?.user) {
        clearSession();
        if (redirectIfMissing) goToLogin();
        return false;
      }

      await saveSession(data.user);
      return true;
    } catch (error) {
      console.error('Falha ao validar a sessão no Supabase:', error);
      clearSession();
      if (redirectIfMissing) goToLogin();
      return false;
    }
  };

  // Intercepta qualquer clique em links do Acervo em todas as páginas.
  // A navegação só continua depois que o Supabase confirmar a sessão.
  document.addEventListener('click', async event => {
    const link = event.target.closest('a[href]');
    if (!link || event.defaultPrevented || event.button !== 0 ||
        event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;

    let destination;
    try { destination = new URL(link.href, window.location.href); }
    catch { return; }

    if (destination.origin !== window.location.origin) return;
    const destinationFile = destination.pathname.split('/').pop().toLowerCase();
    if (!['livros.html', 'card2.html'].includes(destinationFile)) return;

    event.preventDefault();
    const returnTo = `${destinationFile}${destination.search}${destination.hash}`;
    const authenticated = await syncSupabaseSession(false);

    if (!authenticated) {
      location.assign(`login.html?returnTo=${encodeURIComponent(returnTo)}`);
      return;
    }

    location.assign(returnTo);
  }, true);

  document.addEventListener('DOMContentLoaded', async () => {
    const currentPath = location.pathname.toLowerCase().replace(/\/+$/, '');
    const currentFile = currentPath.split('/').pop() || '';
    const isProtectedPage = ['livros.html', 'card2.html'].includes(currentFile);

    try {
      const cachedSession = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
      if (cachedSession?.auth_user_id) renderHeaderSession(cachedSession);
    } catch {
      clearSession();
    }

    // Páginas do acervo são protegidas por padrão: sem Supabase válido ou
    // sem usuário confirmado pelo servidor, o visitante é redirecionado.
    if (isProtectedPage) {
      const authenticated = await syncSupabaseSession(true);
      if (!authenticated) return;
      document.documentElement.style.visibility = 'visible';
    } else if (supabaseReady) {
      const { data, error } = await supabaseClient.auth.getUser();
      if (!error && data?.user) {
        try {
          await saveSession(data.user);
        } catch (sessionError) {
          console.error('Falha ao carregar o perfil do usuário:', sessionError);
          clearSession();
        }
      } else {
        clearSession();
      }
    }

    // Sincronização de sessão entre abas e redirecionamento após logout.
    if (supabaseReady) {
      supabaseClient.auth.onAuthStateChange((event, session) => {
        if (session?.user) {
          // Agenda a consulta fora do callback interno do Supabase Auth.
          Promise.resolve().then(() => saveSession(session.user)).catch(error => {
            console.error('Não foi possível sincronizar o perfil:', error);
            clearSession();
          });
        } else {
          clearSession();
        }

        if (event === 'SIGNED_OUT' && isProtectedPage) goToLogin();
      });

      // Confere novamente quando o usuário retorna à aba.
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && isProtectedPage) {
          syncSupabaseSession(true);
        }
      });

      // Detecta alterações no armazenamento entre abas.
      window.addEventListener('storage', event => {
        if (
          event.key === SESSION_KEY ||
          (event.key?.startsWith('sb-') &&
           event.key?.endsWith('-auth-token'))
        ) {
          if (isProtectedPage) syncSupabaseSession(true);
        }
      });
    }

    // CADASTRO
    const register = document.querySelector('.register-form');

    if (register) {
      const password = document.getElementById('senha');

      password?.addEventListener('input', () => {
        const value = password.value;

        const score = [
          value.length >= 8,
          /[A-Z]/.test(value),
          /[0-9]/.test(value),
          /[^A-Za-z0-9]/.test(value)
        ].filter(Boolean).length;

        document.querySelectorAll('.strength-bars span')
          .forEach((bar, index) => {
            bar.classList.toggle('active', index < score);
          });
      });

      register.addEventListener('submit', async event => {
        event.preventDefault();

        const nome = document.getElementById('nome')?.value.trim();
        const email = document.getElementById('email')?.value.trim().toLowerCase();
        const senha = document.getElementById('senha')?.value;
        const confirmar = document.getElementById('confirmar-senha')?.value;

        if (!nome || !email || !senha || !confirmar) {
          alert('Preencha todos os campos.');
          return;
        }

        if (senha.length < 8) {
          alert('A senha precisa ter pelo menos 8 caracteres.');
          return;
        }

        if (!/[A-Z]/.test(senha) || !/[0-9]/.test(senha) || !/[^A-Za-z0-9]/.test(senha)) {
          alert('A senha precisa conter pelo menos uma letra maiúscula, um número e um caractere especial.');
          return;
        }

        if (senha !== confirmar) {
          alert('As senhas não coincidem.');
          return;
        }

        if (useSupabase) {
          if (!supabaseReady) {
            showConfigError();
            return;
          }

          const submitButton = register.querySelector('button[type="submit"]');
          if (submitButton) submitButton.disabled = true;

          try {
            const { data, error } = await supabaseClient.auth.signUp({
              email,
              password: senha,
              options: {
                data: { full_name: nome },
                emailRedirectTo: new URL(
                  'login.html?returnTo=ativar-admin.html',
                  window.location.href
                ).href
              }
            });

            if (error) throw error;

            if (!data.session) {
              alert(
                'Conta criada. Confirme seu e-mail pelo link enviado para entrar.'
              );

              location.assign(
                `login.html?returnTo=${encodeURIComponent('ativar-admin.html')}`
              );

              return;
            }

            await saveSession(data.session.user);
            location.assign('ativar-admin.html');
          } catch (error) {
            console.error('Falha no cadastro Supabase:', error);
            alert(`Não foi possível criar a conta: ${error.message || 'verifique sua conexão e tente novamente.'}`);
          } finally {
            if (submitButton) submitButton.disabled = false;
          }
          return;
        }

        const users = readUsers();

        if (users.some(user => user.email === email)) {
          alert('Já existe uma conta com esse e-mail neste navegador.');
          return;
        }

        const user = {
          id: crypto.randomUUID
            ? crypto.randomUUID()
            : `${Date.now()}-${Math.random()}`,
          nome,
          email,
          senha
        };

        users.push(user);

        try {
          localStorage.setItem(USERS_KEY, JSON.stringify(users));
          await saveSession(user);
          location.assign(safeReturnUrl());
        } catch (error) {
          console.error(error);
          alert('Não foi possível salvar sua conta neste navegador.');
        }
      });
    }

    // RECUPERAÇÃO DE SENHA (Supabase)
    const recoveryForm = document.querySelector('.recovery-form');

    if (recoveryForm) {
      recoveryForm.addEventListener('submit', async event => {
        event.preventDefault();
        const email = document.getElementById('recovery-email')?.value.trim().toLowerCase();

        if (!email) {
          alert('Informe o e-mail cadastrado.');
          return;
        }
        if (!useSupabase || !supabaseReady) {
          alert('A recuperação de senha exige a conexão com o Supabase.');
          return;
        }

        const button = recoveryForm.querySelector('button[type="submit"]');
        if (button) button.disabled = true;
        try {
          const redirectTo = new URL('redefinir-senha.html', window.location.href).href;
          const { error } = await supabaseClient.auth.resetPasswordForEmail(email, { redirectTo });
          if (error) throw error;
          alert('Se o endereço estiver cadastrado, você receberá um e-mail com as instruções para redefinir a senha.');
          recoveryForm.reset();
        } catch (error) {
          console.error('Falha ao solicitar recuperação de senha:', error);
          alert(`Não foi possível solicitar a recuperação: ${error.message || 'erro de conexão.'}`);
        } finally {
          if (button) button.disabled = false;
        }
      });
    }

    // DEFINIÇÃO DE NOVA SENHA (link enviado pelo Supabase)
    const resetForm = document.querySelector('.reset-password-form');
    if (resetForm) {
      resetForm.addEventListener('submit', async event => {
        event.preventDefault();
        const senha = document.getElementById('nova-senha')?.value || '';
        const confirmar = document.getElementById('confirmar-nova-senha')?.value || '';
        if (senha.length < 8) {
          alert('A nova senha precisa ter pelo menos 8 caracteres.');
          return;
        }
        if (!/[A-Z]/.test(senha) || !/[0-9]/.test(senha) || !/[^A-Za-z0-9]/.test(senha)) {
          alert('A senha precisa conter pelo menos uma letra maiúscula, um número e um caractere especial.');
          return;
        }
        if (senha !== confirmar) {
          alert('As senhas não coincidem.');
          return;
        }
        if (!supabaseReady) {
          showConfigError();
          return;
        }
        const button = resetForm.querySelector('button[type="submit"]');
        if (button) button.disabled = true;
        try {
          const { data } = await supabaseClient.auth.getSession();
          if (!data.session) throw new Error('O link de recuperação expirou ou já foi utilizado. Solicite um novo link.');
          const { error } = await supabaseClient.auth.updateUser({ password: senha });
          if (error) throw error;
          alert('Senha alterada com sucesso. Você já pode entrar com a nova senha.');
          await supabaseClient.auth.signOut();
          clearSession();
          location.replace('login.html');
        } catch (error) {
          console.error('Falha ao redefinir senha:', error);
          alert(error.message || 'Não foi possível alterar a senha.');
        } finally {
          if (button) button.disabled = false;
        }
      });
    }

    // LOGIN
    const login = document.querySelector('.login-page form');

    if (login) {
      login.addEventListener('submit', async event => {
        event.preventDefault();

        const email = document.getElementById('email')?.value.trim().toLowerCase();
        const senha = document.getElementById('senha')?.value;

        if (!email || !senha) {
          alert('Informe seu e-mail e sua senha.');
          return;
        }

        if (useSupabase) {
          if (!supabaseReady) {
            showConfigError();
            return;
          }

          try {
            const { data, error } =
              await supabaseClient.auth.signInWithPassword({ email, password: senha });

            if (error) {
              console.error('Falha no login Supabase:', error);
              alert(error.message || 'Não foi possível entrar. Confira suas credenciais.');
              return;
            }

            await saveSession(data.user);
            location.assign(safeReturnUrl());
          } catch (error) {
            console.error('Erro de conexão durante o login:', error);
            alert('Não foi possível conectar ao serviço de autenticação. Verifique sua internet e tente novamente.');
          }
          return;
        }

        const user = readUsers().find(
          item => item.email === email && item.senha === senha
        );

        if (!user) {
          alert('E-mail ou senha incorretos.');
          return;
        }

        await saveSession(user);
        location.assign(safeReturnUrl());
      });
    }
  });
})();