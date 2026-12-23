/* Animações que o CSS sozinho não faz: abrir e fechar pela altura, números que correm.
   Quem pede menos movimento no aparelho (prefers-reduced-motion) recebe tudo pronto, sem animação. */
const Anima = (() => {
  'use strict';
  const DUR = 240;
  const CURVA = 'cubic-bezier(.2, .7, .2, 1)';
  const reduz = window.matchMedia('(prefers-reduced-motion: reduce)');
  const quieto = () => reduz.matches || document.hidden || !Element.prototype.animate;
  const naTela = (el) => el.getClientRects().length > 0;
  const ativas = new WeakMap();   // animação de altura em andamento em cada elemento

  function roda(el, quadros) {
    const a = el.animate(quadros, { duration: DUR, easing: CURVA });
    ativas.set(el, a);
    el.style.overflow = 'hidden';
    // true = terminou; false = foi interrompida por outra
    return a.finished.then(() => { ativas.delete(el); el.style.overflow = ''; return true; }, () => false);
  }

  // Abre (de 0 à altura natural) ou fecha. Se já estava no meio do caminho, continua de onde parou.
  function altura(el, abrir) {
    const antes = ativas.get(el);
    if (quieto() || !naTela(el)) {
      if (antes) { antes.cancel(); ativas.delete(el); el.style.overflow = ''; }
      return Promise.resolve(true);
    }
    const cs = getComputedStyle(el);
    const estado = () => ({ height: `${el.getBoundingClientRect().height}px`, paddingTop: cs.paddingTop, paddingBottom: cs.paddingBottom, marginTop: cs.marginTop, opacity: cs.opacity });
    const agora = estado();
    if (antes) antes.cancel();
    const cheio = estado();
    // o espaço entre blocos do pai também some, senão a tela dá um pulo no fim
    const vao = parseFloat(getComputedStyle(el.parentElement).rowGap) || 0;
    const zero = { height: '0px', paddingTop: '0px', paddingBottom: '0px', marginTop: `${-vao}px`, opacity: 0 };
    return roda(el, [antes ? agora : abrir ? zero : cheio, abrir ? cheio : zero]);
  }

  // Troca o atributo hidden com animação. Pode ser chamada a cada render: só age quando muda.
  const visivel = new WeakMap();
  function mostra(el, v) {
    const antes = visivel.get(el);
    if (antes === v) return;
    visivel.set(el, v);
    if (antes === undefined) { el.hidden = !v; return; }
    if (v) { el.hidden = false; altura(el, true); return; }
    altura(el, false).then(() => { if (visivel.get(el) === false) el.hidden = true; });
  }

  // <details> que abre e fecha pela altura
  function details(d) {
    d.querySelector('summary').addEventListener('click', (e) => {
      if (quieto()) return;
      e.preventDefault();
      const abrir = !d.open || d.classList.contains('fechando');
      const de = d.offsetHeight;
      if (ativas.has(d)) ativas.get(d).cancel();
      d.classList.remove('fechando');
      d.open = abrir;
      const ate = d.offsetHeight;
      d.open = true;
      d.classList.toggle('fechando', !abrir);
      roda(d, [{ height: `${de}px` }, { height: `${ate}px` }]).then((ok) => {
        if (ok && !abrir) { d.open = false; d.classList.remove('fechando'); }
      });
    });
  }

  // Mantém um elemento parado na tela enquanto algo acima dele muda de altura
  function segura(el, topo, fim) {
    let vivo = true;
    const passo = () => { const d = el.getBoundingClientRect().top - topo; if (Math.abs(d) > 0.5) window.scrollBy(0, d); };
    const volta = () => { passo(); if (vivo) requestAnimationFrame(volta); };
    fim.then(() => { vivo = false; passo(); });
    volta();
  }

  function surge(el) {
    if (el && !quieto()) el.animate([{ opacity: 0, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }], { duration: DUR, easing: CURVA });
  }

  // Troca um valor curto com um leve pulo, só quando ele muda
  function valor(el, txt) {
    const antes = el.textContent;
    if (antes === String(txt)) return;
    el.textContent = txt;
    if (antes && !quieto()) el.animate([{ transform: 'scale(1.18)' }, { transform: 'none' }], { duration: 200, easing: CURVA });
  }

  // Número que corre até o novo valor
  const corridas = new WeakMap();
  function numero(el, ate, fmt) {
    const c = corridas.get(el);
    if (c && c.ate === ate) return;
    if (c) cancelAnimationFrame(c.quadro);
    const novo = { ate, atual: c ? c.atual : ate, quadro: 0 };
    corridas.set(el, novo);
    if (!c || quieto() || !naTela(el)) { novo.atual = ate; el.textContent = fmt(ate); return; }
    const de = novo.atual;
    const t0 = performance.now();
    const passo = (t) => {
      const k = Math.min(1, Math.max(0, (t - t0) / 280));
      novo.atual = de + (ate - de) * (1 - (1 - k) ** 3);
      el.textContent = fmt(novo.atual);
      if (k < 1) novo.quadro = requestAnimationFrame(passo);
    };
    novo.quadro = requestAnimationFrame(passo);
  }

  // Espera as animações de CSS do elemento terminarem
  const fim = (el) => Promise.allSettled(el.getAnimations({ subtree: false }).map((a) => a.finished));

  return { altura, mostra, details, segura, surge, valor, numero, fim };
})();
