# Calculadora de Precificação · Carlos Gatinho

Calculadora pessoal de preços para trabalhos de fotografia e vídeo: valor da hora, Uber, custos fixos, depreciação, fundo de equipamentos, imposto, margem e faixa de mercado.

Site estático (HTML, CSS e JavaScript, sem build), instalável como app (PWA) e funciona offline. As configurações ficam só no aparelho de quem usa (localStorage), com backup em arquivo.

Para testar localmente: `python -m http.server 8080` nesta pasta e abrir http://localhost:8080.

Versões no padrão [SemVer](https://semver.org/lang/pt-BR/) (`MAIOR.MENOR.CORREÇÃO`), com histórico em [CHANGELOG.md](CHANGELOG.md). Ao publicar, aumente `VERSAO` em `sw.js` e o `?v=` dos arquivos em `index.html` e `sw.js`, para os aparelhos baixarem a atualização, e crie a tag `vX.Y.Z`.
