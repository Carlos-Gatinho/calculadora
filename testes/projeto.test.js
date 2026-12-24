/* Conferências nos arquivos, sem abrir o app: versão, arquivos do modo offline e privacidade. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { ler } = require('./apoio');

const RAIZ = path.join(__dirname, '..');
const git = (...a) => execFileSync('git', a, { cwd: RAIZ, encoding: 'utf8' });
const arquivos = git('ls-files', '-co', '--exclude-standard').split('\n').filter((a) => a && fs.existsSync(path.join(RAIZ, a)));
const html = ler('index.html');
const entrar = ler('entrar.html');
const sw = ler('sw.js');
const doApp = ['css', 'js'].flatMap((d) => fs.readdirSync(path.join(RAIZ, d)).map((f) => `${d}/${f}`));

test('a versão é a mesma no sw.js, no index.html e no CHANGELOG', () => {
  const versao = sw.match(/calc-cg-(\d+\.\d+\.\d+)'/)[1];
  const usadas = [...(html + entrar + sw).matchAll(/\?v=(\d[\w.-]*)/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(usadas)], [versao], 'rode npm run versao X.Y.Z');
  assert.equal(ler('CHANGELOG.md').match(/^## (\d+\.\d+\.\d+)/m)[1], versao, 'falta a entrada desta versão no CHANGELOG.md');
});

test('todo arquivo do app está na página e no modo offline', () => {
  doApp.forEach((a) => {
    if (a === 'js/entrar.js') { assert.ok(entrar.includes(`"${a}?v=`)); return; }   // só com internet
    assert.ok(html.includes(`"${a}?v=`), `${a} não está no index.html`);
    assert.ok(sw.includes(`'./${a}?v=`), `${a} não está na lista do sw.js`);
  });
  [...sw.matchAll(/'\.\/([^'?]+)(?:\?[^']*)?'/g)].forEach(([, a]) => assert.ok(fs.existsSync(path.join(RAIZ, a)), `sw.js lista ${a}, que não existe: o app deixaria de instalar`));
});

test('todo id que o código procura existe na página', () => {
  const tudo = html + doApp.filter((a) => a.endsWith('.js')).map(ler).join('\n');
  const faltam = new Set();
  doApp.filter((a) => a.endsWith('.js')).forEach((a) => [...ler(a).matchAll(/\$\('([\w-]+)'\)/g)].forEach(([, id]) => { if (!tudo.includes(`id="${id}"`)) faltam.add(`${a}: ${id}`); }));
  assert.deepEqual([...faltam], []);
});

test('a política de segurança da página continua fechada', () => {
  const csp = Object.fromEntries(html.match(/Content-Security-Policy" content="([^"]+)"/)[1].split(';').map((d) => { const [k, ...v] = d.trim().split(/\s+/); return [k, v.join(' ')]; }));
  assert.equal(csp['default-src'], "'self'");
  assert.equal(csp['script-src'], "'self'", 'só scripts do próprio site');
  assert.equal(csp['object-src'], "'none'");
  assert.equal(csp['base-uri'], "'self'");
  assert.equal(csp['form-action'], "'none'");
  Object.entries(csp).forEach(([k, v]) => assert.ok(!/unsafe|\*|https?:(\s|$)/.test(v), `${k} está aberto demais: ${v}`));
  assert.ok(!/<script(?![^>]*\ssrc=)|\son[a-z]+="|\sstyle="|javascript:/i.test(html), 'script, evento ou estilo escrito direto no HTML');
  doApp.filter((a) => a.endsWith('.js')).forEach((a) => assert.ok(!/\beval\(|new Function|document\.write|\sstyle="/.test(ler(a)), `${a}: eval, document.write ou style="" no código`));
});

test('a página de entrada só aceita código do próprio site e do botão do Google', () => {
  const csp = entrar.match(/Content-Security-Policy" content="([^"]+)"/)[1];
  assert.match(csp, /default-src 'none'; script-src 'self' https:\/\/accounts\.google\.com\/gsi\/client;/);
  assert.ok(!/firestore|unsafe-eval|\*/.test(csp), 'ela não fala com o banco');
  assert.ok(!/<script(?![^>]*\ssrc=)|\son[a-z]+="|\sstyle="|javascript:/i.test(entrar));
});

test('o CSS usa só as medidas do design system', () => {
  const css = ler('css/style.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const regras = css.slice(css.indexOf('* { box-sizing'));   // antes disso ficam as próprias medidas
  const soltas = [...regras.matchAll(/(?<![\w-])(font-size|gap|row-gap|column-gap): ([^;}]*\d+px[^;}]*)/g)].map((m) => m[0]).filter((x) => !/\+ 2px\)/.test(x));
  assert.deepEqual(soltas, [], 'use --f-* para letra e --e-*, --calha ou --v-* para espaço (DESIGN.md)');
  const usadas = new Set([...css.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]));
  assert.deepEqual([...usadas].filter((v) => v !== '--p' && !css.includes(`${v}:`)), [], 'medida ou cor que não existe');
});

test('nada pessoal entra no repositório público', () => {
  const nomes = arquivos.filter((a) => /pessoal|backup.*\.json$|tabela-.*\.json$|(^|\/)pacotes[^/]*\.md$|\.(env|pem|key|p12)$/i.test(a));
  assert.deepEqual(nomes, [], 'arquivo pessoal ou de credencial');
  const achados = [];
  arquivos.filter((a) => /\.(js|json|md|html|css|yml|webmanifest|txt|csv)$/.test(a) && a !== 'package-lock.json' && !a.startsWith('testes/')).forEach((a) => {
    const t = ler(a);
    // um preço de exemplo é normal; vários no mesmo arquivo são uma tabela
    if ((t.match(/["']?\bpreco(Cartao|Pix)["']?\s*:\s*\d{2,}/g) || []).length > 3) achados.push(`${a}: tabela de preços`);
    if (/-----BEGIN [A-Z ]*PRIVATE KEY|\bgh[pousr]_[A-Za-z0-9]{20,}|\bAKIA[0-9A-Z]{16}|\bsk-[A-Za-z0-9_-]{20,}|\bAIza[\w-]{30,}/.test(a === 'js/conta.js' ? t.replace(/^const NUVEM = \{ chave: 'AIza[\w-]+'/m, '') : t)) achados.push(`${a}: chave ou senha`);
    if (/[\w.+-]+@(gmail|hotmail|outlook|yahoo|icloud)\.\w+/i.test(t)) achados.push(`${a}: e-mail pessoal`);
    if (/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b|\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/.test(t)) achados.push(`${a}: CPF ou CNPJ`);
  });
  assert.deepEqual(achados, []);
});
