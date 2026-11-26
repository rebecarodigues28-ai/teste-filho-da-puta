/* BIBLIOTECH — Registro de presença e atividade do usuário.
   Usa somente a chave publishable/anon; nunca inserir service_role no navegador. */
(() => {
  'use strict';

  const config = window.BIBLIOTECH_CONFIG || {};
  if (!window.supabase?.createClient || !config.supabaseUrl || !config.supabasePublishableKey) return;

  const client = window.supabase.createClient(config.supabaseUrl, config.supabasePublishableKey);
  const pageName = () => {
    const file = location.pathname.split('/').pop() || 'inicio.html';
    const map = {
      'inicio.html': ['Início', 'Navegando no início'],
      'livros.html': ['Catálogo', 'Navegando no catálogo'],
      'card2.html': ['Detalhes do livro', 'Visualizando detalhes de um livro'],
      'favoritos.html': ['Favoritos', 'Consultando favoritos'],
      'perfil.html': ['Perfil', 'Visualizando o próprio perfil'],
      'configura.html': ['Configurações', 'Consultando configurações'],
      'suporte.html': ['Suporte', 'Acessando o suporte'],
      'sobre.html': ['Sobre', 'Visualizando a página Sobre']
    };
    return map[file] || ['Site', 'Navegando no Bibliotech'];
  };

  let current = { pagina: pageName()[0], atividade: pageName()[1], codigo: null, titulo: null };
  let timer = null;
  let started = false;

  async function sendPresence() {
    try {
      const { data: { user }, error: userError } = await client.auth.getUser();
      if (userError || !user) return;
      const { error } = await client.rpc('registrar_presenca', {
        p_pagina: current.pagina,
        p_atividade: current.atividade,
        p_livro_codigo: current.codigo,
        p_livro_titulo: current.titulo
      });
      if (error) console.warn('Não foi possível registrar a presença:', error.message);
    } catch (error) {
      console.warn('Falha ao registrar presença:', error);
    }
  }

  function start() {
    if (started) return;
    started = true;
    sendPresence();
    timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') sendPresence();
    }, 45000);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') sendPresence();
    });
    window.addEventListener('pagehide', () => {
      if (timer) clearInterval(timer);
    });
  }

  window.BibliotechPresence = {
    setActivity(kind) {
      const fallback = pageName();
      current.pagina = kind === 'catalogo' ? 'Catálogo' : fallback[0];
      current.atividade = kind === 'catalogo' ? 'Navegando no catálogo' : fallback[1];
      current.codigo = null;
      current.titulo = null;
      sendPresence();
    },
    setReading(book, chapter = null) {
      if (!book) return;
      current.pagina = 'Leitor';
      current.atividade = chapter ? 'Lendo um capítulo' : 'Lendo um livro';
      current.codigo = String(book.id || '');
      current.titulo = chapter ? `${book.title || book.series || 'Livro'} — Capítulo ${chapter.number}` : (book.title || 'Livro sem título');
      sendPresence();
    }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
