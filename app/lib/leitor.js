// Leitor de texto (OCR) local: nada sai do computador.
const path = require('path');
const { createWorker } = require('tesseract.js');
let w, fila = Promise.resolve();
async function iniciar() {
  w = await createWorker('eng', 1, {
    langPath: path.join(__dirname, '..', 'node_modules', '@tesseract.js-data', 'eng', '4.0.0_best_int'),
    cacheMethod: 'none', gzip: true,
  });
}
const LISTAS = { numero: '0123456789.,KMB', texto: '' };
function ler(png, tipo) {
  const p = fila.then(async () => {
    if (!w) await iniciar();
    await w.setParameters({
      tessedit_char_whitelist: LISTAS[tipo] || '',
      tessedit_pageseg_mode: tipo === 'lista' ? '6' : '7',
      user_defined_dpi: '300',
    });
    return (await w.recognize(png)).data.text.trim();
  });
  fila = p.catch(() => {});
  return p;
}
module.exports = { ler, fechar: () => w && w.terminate() };
