(() => {
  'use strict';
  const config = window.BIBLIOTECH_CONFIG || {};
  const status = document.querySelector('#admin-token-status');
  const generate = document.querySelector('#admin-token-generate');
  const validity = document.querySelector('#admin-token-validity');
  const output = document.querySelector('#admin-token-created');
  const list = document.querySelector('#admin-token-list');
  const requestList = document.querySelector('#admin-request-list');
  const requestStatus = document.querySelector('#admin-request-status');
  const requestRefresh = document.querySelector('#admin-request-refresh');
  if (!status || !window.supabase?.createClient || !config.supabaseUrl || !config.supabasePublishableKey) return;
  const client = window.supabase.createClient(config.supabaseUrl, config.supabasePublishableKey);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt = value => value ? new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short'}).format(new Date(value)) : '—';
  let selectedRequest = null;

  async function authorized() {
    const {data,error} = await client.auth.getUser();
    if (error || !data?.user) throw new Error('Entre com uma conta administradora.');
    const {data: profile,error: pError} = await client.from('usuarios').select('perfil,status').eq('auth_user_id',data.user.id).maybeSingle();
    if (pError) throw pError;
    if (!profile || profile.perfil !== 'Administrador' || profile.status !== 'Ativo') throw new Error('Somente administradores ativos podem gerenciar tokens.');
  }

  async function loadRequests() {
    try {
      await authorized();
      const {data,error} = await client.rpc('listar_solicitacoes_administrador');
      if (error) throw error;
      const rows = data || [];
      requestList.innerHTML = rows.map(row => {
        const pending = row.status === 'Pendente';
        return `<tr><td><strong>${esc(row.nome)}</strong></td><td>${esc(row.email)}</td><td>${fmt(row.solicitado_em)}</td><td>${esc(row.status)}</td><td>${pending ? `<button type="button" data-generate-for="${esc(row.id)}">Gerar token</button>` : '—'}</td></tr>`;
      }).join('') || '<tr><td colspan="5">Nenhuma solicitação recebida.</td></tr>';
      requestStatus.textContent = `${rows.filter(r => r.status === 'Pendente').length} solicitação(ões) aguardando análise.`;
    } catch(error) {
      requestStatus.textContent = error.message || 'Não foi possível carregar as solicitações.';
    }
  }

  async function loadTokens() {
    try {
      await authorized();
      const {data,error} = await client.rpc('listar_tokens_administrador');
      if (error) throw error;
      list.innerHTML = (data || []).map(row => {
        const state = row.revogado_em ? 'Revogado' : row.utilizado_em ? 'Utilizado' : new Date(row.expira_em) <= new Date() ? 'Expirado' : 'Ativo';
        return `<tr><td>${esc(row.criador_nome)}</td><td>${fmt(row.criado_em)}</td><td>${fmt(row.expira_em)}</td><td>${state}</td><td>${!row.revogado_em && !row.utilizado_em && state === 'Ativo' ? `<button type="button" data-revoke="${row.id}">Revogar</button>` : '—'}</td></tr>`;
      }).join('') || '<tr><td colspan="5">Nenhum token gerado.</td></tr>';
    } catch(error) { status.textContent = error.message; }
  }

  requestList?.addEventListener('click', async event => {
    const button = event.target.closest('[data-generate-for]');
    if (!button) return;
    selectedRequest = Number(button.dataset.generateFor);
    generate.disabled = false;
    status.textContent = 'Solicitação selecionada. Escolha a validade e clique em Gerar token.';
    generate.scrollIntoView({behavior:'smooth',block:'center'});
  });

  generate?.addEventListener('click', async () => {
    if (!selectedRequest) {
      status.textContent = 'Selecione primeiro uma solicitação pendente.';
      return;
    }
    generate.disabled = true; output.hidden = true;
    try {
      await authorized();
      const hours = Number(validity.value);
      const {data,error} = await client.rpc('gerar_token_administrador',{p_validade_horas:hours});
      if (error) throw error;
      const {error: markError} = await client.rpc('marcar_solicitacao_token_gerado',{p_solicitacao_id:selectedRequest});
      if (markError) throw markError;
      output.textContent = `TOKEN: ${data}`;
      output.hidden = false;
      status.textContent = 'Token gerado para a solicitação selecionada. Copie e envie ao solicitante; ele só será exibido agora.';
      selectedRequest = null;
      await Promise.all([loadRequests(),loadTokens()]);
    } catch(error) {
      status.textContent = error.message || 'Falha ao gerar token.';
      generate.disabled = false;
    }
  });

  list?.addEventListener('click', async event => {
    const button = event.target.closest('[data-revoke]');
    if (!button) return;
    button.disabled = true;
    try {
      const {error} = await client.rpc('revogar_token_administrador',{p_id:Number(button.dataset.revoke)});
      if (error) throw error;
      status.textContent = 'Token revogado.';
      await loadTokens();
    } catch(error) { status.textContent = error.message; button.disabled = false; }
  });

  requestRefresh?.addEventListener('click',loadRequests);
  Promise.all([loadRequests(),loadTokens()]);
})();