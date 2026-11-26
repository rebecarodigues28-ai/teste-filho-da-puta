(() => {
  'use strict';

  const config = window.BIBLIOTECH_CONFIG || {};
  const message = document.getElementById('profile-load-message');

  const showMessage = (text, isError = false) => {
    if (!message) return;
    message.textContent = text;
    message.style.color = isError ? '#dc2626' : 'inherit';
  };

  const setValue = (id, value, fallback = 'Não informado') => {
    const element = document.getElementById(id);
    if (element) element.value = value == null || value === '' ? fallback : String(value);
  };

  const setText = (id, value, fallback = 'Não informado') => {
    const element = document.getElementById(id);
    if (element) element.textContent = value == null || value === '' ? fallback : String(value);
  };

  document.addEventListener('DOMContentLoaded', async () => {
    if (!window.supabase?.createClient || !config.supabaseUrl || !config.supabasePublishableKey) {
      showMessage('A configuração do Supabase não foi carregada. Confira auth-config.js.', true);
      return;
    }

    const client = window.supabase.createClient(
      config.supabaseUrl,
      config.supabasePublishableKey
    );

    try {
      const { data: sessionData, error: sessionError } = await client.auth.getSession();
      if (sessionError) throw sessionError;

      const authUser = sessionData?.session?.user;
      if (!authUser) {
        location.replace('login.html?redirect=perfil.html');
        return;
      }

      const { data: usuario, error } = await client
        .from('usuarios')
        .select('id, nome, email, id_ra, telefone, perfil, status, criado_em')
        .eq('auth_user_id', authUser.id)
        .maybeSingle();

      if (error) throw error;
      if (!usuario) {
        throw new Error('Não encontramos um cadastro em usuarios vinculado à sua conta autenticada.');
      }

      setValue('profile-name', usuario.nome);
      setValue('profile-email', authUser.email || usuario.email);
      setValue('profile-ra', usuario.id_ra, 'Não possui RA cadastrado');
      setValue('profile-phone', usuario.telefone);
      setText('profile-display-name', usuario.nome, 'Nome não informado');
      setText('profile-role', usuario.perfil, 'Tipo de conta não informado');
      setText('profile-account-status', usuario.status, 'Status não informado');

      if (usuario.criado_em) {
        const date = new Date(usuario.criado_em);
        setText('profile-created', Number.isNaN(date.getTime()) ? usuario.criado_em : date.toLocaleDateString('pt-BR'));
      } else {
        setText('profile-created', null);
      }

      showMessage('Informações carregadas da sua conta.');
      document.dispatchEvent(new CustomEvent('bibliotech:profile-loaded', { detail: { usuario } }));
    } catch (error) {
      console.error('Erro ao carregar perfil:', error);
      showMessage(`Não foi possível carregar seus dados: ${error.message || 'erro desconhecido'}`, true);
    }
  });
})();
