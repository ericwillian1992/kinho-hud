// Converte o que o leitor de tela enxerga em numero de verdade.
// "3,966" e "3.966" = 3966 | "241.5K" = 241500 | "1.2M" = 1200000
function numero(txt) {
  const m = String(txt).replace(/\s+/g, '').match(/(\d[\d.,]*)([KkMmBb])?/);
  if (!m) return null;
  let s = m[1].replace(/[.,]+$/, '');
  if (m[2]) {
    const v = parseFloat(s.replace(/,/g, '.').replace(/\.(?=.*\.)/g, ''));
    return Math.round(v * { k: 1e3, m: 1e6, b: 1e9 }[m[2].toLowerCase()]);
  }
  if (/^\d{1,3}([.,]\d{3})+$/.test(s)) return parseInt(s.replace(/[.,]/g, ''), 10);
  if (/^\d+$/.test(s)) return parseInt(s, 10);
  return null; // separador fora do lugar: leitura duvidosa, melhor descartar
}
function numeros(txt) {
  return (String(txt).match(/\d[\d.,]*\s?[KkMmBb]?(?![A-Za-z])/g) || []).map(numero).filter(v => v !== null);
}
module.exports = { numero, numeros };
