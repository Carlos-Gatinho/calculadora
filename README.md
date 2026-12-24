# Calculadora de Precificação · Carlos Gatinho

Calculadora pessoal de preços para trabalhos de fotografia e vídeo: valor da hora, Uber, custos fixos, depreciação, fundo de equipamentos, imposto, margem e faixa de mercado.

Site estático (HTML, CSS e JavaScript, sem build), instalável como app (PWA) e funciona offline. As configurações ficam no aparelho de quem usa (localStorage), com backup em arquivo e sincronização opcional entre os aparelhos do dono (Firebase; ver `js/nuvem.js`, `js/conta.js` e `firestore.rules`).

Para testar localmente: `python -m http.server 8080` nesta pasta e abrir http://localhost:8080.

## Verificação automática

A cada pull request e a cada envio para a `main`, o GitHub confere:

- **Cálculo:** 107 orçamentos com preço, custos, pagamento e mensagem já conferidos (`testes/esperado.json`).
- **Uso:** serviços, ajustes, envio, dados salvos, larguras de tela e uso sem internet.
- **Segurança:** backups estragados ou mal-intencionados, política de segurança da página e análise do código (CodeQL, também toda semana).
- **Sincronização:** dois aparelhos, falta de internet, conflitos, histórico e contas não autorizadas, com um Firebase de mentira (`testes/firebase-falso.js`).
- **Projeto:** mesma versão em todos os arquivos e nada pessoal no repositório.

Todo mês, o Dependabot propõe a atualização das ferramentas de teste. O app em si não tem dependências.

Para rodar no computador (Node 22 ou mais novo): `npm install`, `npx playwright install chromium` e `npm test`.

Se você mudar um valor padrão ou a fórmula de propósito, rode `npm run test:gravar` e confira os preços novos no `git diff`.

## Publicar uma versão

1. `npm run versao X.Y.Z` troca o número em `sw.js` e `index.html`, para os aparelhos baixarem a atualização, e abre a entrada no [CHANGELOG.md](CHANGELOG.md).
2. Escreva o que mudou no CHANGELOG e abra o pull request.
3. Depois do merge na `main`, a tag `vX.Y.Z` é criada sozinha quando a verificação passa.

Versões no padrão [SemVer](https://semver.org/lang/pt-BR/) (`MAIOR.MENOR.CORREÇÃO`).
