/* Conta da sincronização: usado pelo app (nuvem.js) e pela página de entrada (entrar.js).
   Estes valores identificam o projeto do Firebase e são públicos por natureza; em branco, a sincronização não aparece.
   Quem protege os dados são as regras do banco (firestore.rules). */
const NUVEM = { chave: 'AIzaSyA9TPa0_mrn27vlJAZ1J5IlCRmVwbuWRUg', projeto: 'calculadora-cg', cliente: '1012365775091-q1tv9tml5cseq7gdeihhlsqkt65n8k5h.apps.googleusercontent.com' };

const Conta = (() => {
  'use strict';
  const CHAVE = 'calc-cg-nuvem-v1';

  class Falha extends Error { constructor(tipo, txt) { super(txt || tipo); this.tipo = tipo; } }

  /* O que fica guardado no aparelho: { uid, email, refresh, base, mudouEm, ultima, dia, antes }
     base: a configuração da última sincronização. mudouEm: última mudança feita aqui e ainda não enviada. */
  const le = () => { try { return JSON.parse(localStorage.getItem(CHAVE) || '{}') || {}; } catch (e) { return {}; } };
  const guarda = (muda) => { const n = { ...le(), ...muda }; try { localStorage.setItem(CHAVE, JSON.stringify(n)); } catch (e) { /* sem armazenamento */ } return n; };
  const limpa = () => { try { localStorage.removeItem(CHAVE); } catch (e) { /* ok */ } };

  async function pedido(url, corpo, { token } = {}) {
    let res;
    try {
      res = await fetch(url, {
        method: corpo ? 'POST' : 'GET', cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(20000),
        referrerPolicy: 'strict-origin',   // só o endereço do site, para a chave do projeto poder ser limitada a ele
        headers: { ...(corpo ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        ...(corpo ? { body: JSON.stringify(corpo) } : {}),
      });
    } catch (e) { throw new Falha('offline'); }
    let dados = {};
    try { dados = await res.json(); } catch (e) { /* resposta vazia */ }
    if (res.ok) return dados;
    const erro = dados.error || {};
    const msg = `${erro.status || ''} ${erro.message || ''}`;
    if (res.status === 404) throw new Falha('vazio');
    if (/FAILED_PRECONDITION|ABORTED|ALREADY_EXISTS/.test(msg)) throw new Falha('conflito');
    if (/TOKEN_EXPIRED|USER_DISABLED|USER_NOT_FOUND|INVALID_REFRESH_TOKEN|INVALID_IDP_RESPONSE/.test(msg) || res.status === 401) throw new Falha('entrar');
    if (res.status === 403) throw new Falha('permissao');
    if (res.status === 429) throw new Falha('cota');
    throw new Falha(res.status >= 500 ? 'offline' : 'erro');
  }

  // Troca o comprovante do Google pelo acesso ao projeto. A chave de renovação fica no aparelho até sair.
  async function entra(comprovante) {
    const r = await pedido(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=${encodeURIComponent(NUVEM.chave)}`, {
      postBody: `id_token=${encodeURIComponent(comprovante)}&providerId=google.com`, requestUri: location.origin, returnSecureToken: true, returnIdpCredential: false,
    });
    if (!r.localId || !r.refreshToken) throw new Falha('erro');
    if (le().uid !== r.localId) limpa();   // outra conta: começa do zero, sem misturar com a anterior
    guarda({ uid: r.localId, email: r.email || '', refresh: r.refreshToken });
  }

  return { CHAVE, Falha, le, guarda, limpa, pedido, entra, pronta: !!(NUVEM.chave && NUVEM.projeto && NUVEM.cliente) };
})();
