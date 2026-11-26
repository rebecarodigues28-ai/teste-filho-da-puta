(() => {
  'use strict';
  const config = window.BIBLIOTECH_CONFIG || {};
  const form = document.querySelector('#admin-token-form');
  const input = document.querySelector('#admin-token');
  const button = document.querySelector('#validate-token');
  const message = document.querySelector('#token-message');
  const requestButton = document.querySelector('#request-admin-access');
  const openTokenButton = document.querySelector('#open-token-entry');
  const tokenPanel = document.querySelector('#token-entry-panel');
  const closeTokenButton = document.querySelector('#close-token-entry');
  if (!form) return;
  if (!window.supabase?.createClient || !config.supabaseUrl || !config.supabasePublishableKey) {
    message.textContent = 'Não foi possível carregar a configuração do Supabase.';
    return;
  }
  const client = window.supabase.createClient(config.supabaseUrl, config.supabasePublishableKey);

  async function currentUser() {
    const { data, error } = await client.auth.getUser();
    if (error || !data?.user) throw new Error('Entre na sua conta antes de solicitar ou validar o acesso.');
    return data.user;
  }

  requestButton?.addEventListener('click', async () => {
    requestButton.disabled = true;
    message.textContent = 'Enviando sua solicitação…';
    try {
      await currentUser();
      const { data, error } = await client.rpc('solicitar_acesso_administrador');
      if (error) throw error;
      message.textContent = data === 'ja_pendente'
        ? 'Sua solicitação já está pendente de análise.'
        : data === 'ja_autorizado'
          ? 'Sua conta já possui acesso administrativo.'
          : 'Solicitação enviada! Seu nome e e-mail já podem ser visualizados pela administração. Aguarde a geração do token.';
    } catch (error) {
      console.error('Falha ao solicitar acesso administrativo:', error);
      message.textContent = error.message || 'Não foi possível enviar a solicitação.';
    } finally {
      requestButton.disabled = false;
    }
  });

  openTokenButton?.addEventListener('click', () => {
    tokenPanel.hidden = false;
    input.focus();
  });
  closeTokenButton?.addEventListener('click', () => { tokenPanel.hidden = true; });
  tokenPanel?.addEventListener('click', event => {
    if (event.target === tokenPanel) tokenPanel.hidden = true;
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const token = input.value.trim().toUpperCase();
    if (!/^[A-F0-9]{32}$/.test(token)) {
      message.textContent = 'Digite o token completo de 32 caracteres.';
      return;
    }
    button.disabled = true;
    message.textContent = 'Validando token…';
    try {
      const user = await currentUser();
      const { data, error } = await client.rpc('validar_token_administrador', { p_token: token });
      if (error) throw error;
      if (data !== true) throw new Error('Token inválido, expirado, revogado ou já utilizado.');
      const { data: profile, error: profileError } = await client.from('usuarios')
        .select('id,nome,email,perfil,status,auth_user_id')
        .eq('auth_user_id', user.id).single();
      if (profileError) throw profileError;
      if (profile.perfil !== 'Administrador' || profile.status !== 'Ativo') {
        throw new Error('O token foi validado, mas o perfil ainda não foi atualizado pelo banco. Peça à administração para verificar a configuração.');
      }
      localStorage.setItem('usuario_logado', JSON.stringify({
        id: profile.id, auth_user_id: profile.auth_user_id, nome: profile.nome,
        email: profile.email, perfil: profile.perfil, status: profile.status, tipo: 'admin'
      }));
      message.textContent = 'Token validado! Sua conta agora é administradora.';
      setTimeout(() => location.assign('admi-usuarios.html'), 900);
    } catch (error) {
      console.error('Falha ao validar token administrativo:', error);
      message.textContent = error.message || 'Não foi possível validar o token.';
    } finally {
      button.disabled = false;
    }
  });
})();