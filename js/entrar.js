/* Página de entrada. Fica separada do app para o código do Google não rodar na página da calculadora. */
(() => {
  'use strict';
  const aviso = document.getElementById('aviso');
  const volta = () => location.replace('./#config/nuvem');
  if (!Conta.pronta) { volta(); return; }

  async function entra({ credential }) {
    aviso.textContent = 'Entrando…';
    try { await Conta.entra(credential); volta(); } catch (e) {
      aviso.textContent = e.tipo === 'offline' ? 'Sem internet. Tente de novo quando voltar.' : 'Não deu para entrar com essa conta.';
    }
  }

  const s = document.createElement('script');
  s.src = 'https://accounts.google.com/gsi/client';
  s.onload = () => {
    const { id } = window.google.accounts;
    id.initialize({ client_id: NUVEM.cliente, callback: entra, auto_select: false });
    id.renderButton(document.getElementById('botao'), { type: 'standard', theme: 'filled_black', size: 'large', shape: 'pill', text: 'signin_with', locale: 'pt-BR' });
    aviso.textContent = '';
  };
  s.onerror = () => { aviso.textContent = 'O botão do Google não carregou. Verifique a internet e abra esta página de novo.'; };
  document.head.appendChild(s);
})();
