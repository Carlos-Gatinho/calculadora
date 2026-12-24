/* Troca o número da versão em todos os lugares: npm run versao 3.1.0 */
const fs = require('fs');
const path = require('path');

const nova = process.argv[2];
if (!/^\d+\.\d+\.\d+$/.test(nova || '')) { console.error('Uso: npm run versao X.Y.Z'); process.exit(1); }
const arq = (a) => path.join(__dirname, '..', a);
const atual = fs.readFileSync(arq('sw.js'), 'utf8').match(/calc-cg-(\d+\.\d+\.\d+)'/)[1];
const maior = (a, b) => a.split('.').map((x, i) => x - b.split('.')[i]).find((x) => x) > 0;
if (!maior(nova, atual)) { console.error(`A versão nova precisa ser maior que a atual (${atual}).`); process.exit(1); }

['sw.js', 'index.html', 'entrar.html'].forEach((a) => {
  const t = fs.readFileSync(arq(a), 'utf8');
  fs.writeFileSync(arq(a), t.replace(/calc-cg-\d+\.\d+\.\d+'/g, `calc-cg-${nova}'`).replace(/\?v=\d+\.\d+\.\d+/g, `?v=${nova}`));
});
const log = fs.readFileSync(arq('CHANGELOG.md'), 'utf8');
const i = log.indexOf('\n## ') + 1;
const hoje = new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Belem' });
fs.writeFileSync(arq('CHANGELOG.md'), `${log.slice(0, i)}## ${nova} (${hoje})\n- \n\n${log.slice(i)}`);
console.log(`${atual} → ${nova}. Agora escreva o que mudou no CHANGELOG.md.`);
