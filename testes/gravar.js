/* Regrava os resultados conferidos. Use só quando mudar um valor ou a fórmula de propósito,
   e confira no git diff se os preços novos são os que você espera. */
const fs = require('fs');
const path = require('path');
const { inicia } = require('./apoio');
const { calcula } = require('./cenarios');

(async () => {
  const app = await inicia();
  try {
    const r = await calcula(app);
    fs.writeFileSync(path.join(__dirname, 'esperado.json'), JSON.stringify(r, null, 1) + '\n');
    console.log(`${r.length} resultados gravados. Confira o git diff antes de enviar.`);
  } finally { await app.fecha(); }
})();
