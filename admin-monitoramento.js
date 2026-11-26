/* BIBLIOTECH — Painel administrativo de monitoramento */
(() => {
  'use strict';
  const config = window.BIBLIOTECH_CONFIG || {};
  const statusEl = document.querySelector('#admin-monitor-status');
  const tbody = document.querySelector('#admin-monitor-body');
  const refresh = document.querySelector('#admin-refresh');
  const content = document.querySelector('#admin-monitor-content');
  if (!window.supabase?.createClient || !config.supabaseUrl || !config.supabasePublishableKey) {
    if (statusEl) statusEl.textContent = 'Configuração do Supabase não encontrada.';
    return;
  }
  const client = window.supabase.createClient(config.supabaseUrl, config.supabasePublishableKey);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const date = value => value ? new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(value)) : '—';
  const activityLabel = row => {
    if (row.livro_titulo) return `${row.atividade_atual || 'Lendo'}: ${row.livro_titulo}`;
    return row.atividade_atual || row.pagina_atual || 'Sem atividade registrada';
  };

  async function load() {
    refresh.disabled = true;
    refresh.textContent = 'Atualizando…';
    statusEl.textContent = 'Consultando dados do Supabase…';
    try {
      const { data: userData, error: userError } = await client.auth.getUser();
      if (userError || !userData?.user) throw new Error('Entre com sua conta para acessar o painel.');

      const { data: profile, error: profileError } = await client
        .from('usuarios')
        .select('nome, perfil, status')
        .eq('auth_user_id', userData.user.id)
        .maybeSingle();
      if (profileError) throw new Error(`Não foi possível validar seu perfil: ${profileError.message}`);
      if (!profile || profile.perfil !== 'Administrador' || profile.status !== 'Ativo') {
        throw new Error('Acesso restrito: sua conta não possui perfil de administrador ativo.');
      }

      const { data, error } = await client.rpc('painel_admin_monitoramento');
      if (error) throw error;
      const rows = Array.isArray(data) ? data : [];
      const online = rows.filter(row => row.online).length;
      document.querySelector('#stat-total').textContent = rows.length;
      document.querySelector('#stat-online').textContent = online;
      document.querySelector('#stat-reading').textContent = rows.filter(row => row.online && row.livro_titulo).length;
      document.querySelector('#stat-inactive').textContent = rows.filter(row => !row.online).length;
      tbody.innerHTML = rows.map(row => `
        <tr>
          <td><strong>${esc(row.nome || 'Usuário')}</strong><small>${esc(row.email || '')}</small></td>
          <td><span class="monitor-pill ${row.online ? 'is-online' : 'is-offline'}">${row.online ? 'Online' : 'Offline'}</span></td>
          <td>${esc(activityLabel(row))}</td>
          <td>${row.ultima_pagina_lida ? `Página ${esc(row.ultima_pagina_lida)}` : '—'}</td>
          <td>${esc(date(row.ultima_atividade))}</td>
        </tr>`).join('');
      if (!rows.length) tbody.innerHTML = '<tr><td colspan="5">Nenhum usuário encontrado.</td></tr>';
      statusEl.textContent = `Dados atualizados às ${new Intl.DateTimeFormat('pt-BR', { timeStyle: 'short' }).format(new Date())}.`;
      content.hidden = false;
    } catch (error) {
      console.error('Erro no painel administrativo:', error);
      statusEl.textContent = error.message || 'Não foi possível carregar o painel.';
      if (/admin|permiss|not allowed|não autorizado/i.test(error.message || '')) {
        content.hidden = true;
        statusEl.textContent = 'Acesso restrito: somente administradores ativos podem consultar este painel.';
      }
    } finally {
      refresh.disabled = false;
      refresh.textContent = 'Atualizar painel';
    }
  }
  refresh?.addEventListener('click', load);
  load();
})();
