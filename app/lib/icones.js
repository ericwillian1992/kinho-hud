// Imagens dos itens: baixadas do site oficial do jogo na primeira vez que o item cai e guardadas no PC.
// O caminho (item -> imagem) foi visto em https://github.com/nuriland/aion2-api (MIT).
const fs = require('fs'), path = require('path'), { pathToFileURL } = require('url');
const API = process.env.KH_ITENS || 'https://tw.ncsoft.com/aion2/api/gameconst/item?enchantLevel=0&lang=en&id=', IMG = process.env.KH_IMAGENS || 'https://assets.playnccdn.com/static-aion2-gamedata/resources/';
// Moedas nao aparecem na busca de itens.
const FIXOS = { 930100023: 'Icon_Enchant_Bless_Stone_003.png', 930100001: 'Icon_Currency_Coin_GoldBinding.png', 930100031: 'Icon_Currency_Coin_GoldBinding.png' };
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
module.exports = function criarIcones({ pasta, buscar, aoChegar }) {
  const IDX = path.join(pasta, 'itens.json'), fila = [], falhou = new Map(); let nomes = {}, rodando = false;
  try { nomes = JSON.parse(fs.readFileSync(IDX, 'utf8')); } catch {}
  const arq = n => path.join(pasta, n), prazo = () => AbortSignal.timeout(15000);
  async function baixar(id) {
    let n = nomes[id] || FIXOS[id];
    if (!n) { const r = await buscar(API + id, { signal: prazo() }); if (!r.ok) throw new Error('HTTP ' + r.status); n = String((await r.json()).icon || '').split('/').pop(); }
    if (!/^[\w-]{3,120}\.png$/.test(n)) { falhou.set(id, Infinity); return; } // o site nao conhece este item
    if (!fs.existsSync(arq(n))) {
      const r = await buscar(IMG + n, { signal: prazo(), redirect: 'error' }); if (!r.ok) throw new Error('HTTP ' + r.status);
      const b = Buffer.from(await r.arrayBuffer()); if (b.length > 1 << 20 || !b.subarray(0, 4).equals(PNG)) throw new Error('imagem invalida');
      fs.mkdirSync(pasta, { recursive: true }); fs.writeFileSync(arq(n), b);
    }
    nomes[id] = n; fs.writeFileSync(IDX, JSON.stringify(nomes)); aoChegar();
  }
  async function rodar() {
    if (rodando) return; rodando = true;
    while (fila.length) { const id = fila.shift(); try { await baixar(id); } catch { falhou.set(id, Date.now() + 10 * 60000); } await new Promise(r => setTimeout(r, 250)); }
    rodando = false;
  }
  return id => { // endereco da imagem, ou null enquanto ela nao chegou
    const n = nomes[id]; if (n && fs.existsSync(arq(n))) return pathToFileURL(arq(n)).href;
    if (!fila.includes(id) && !((falhou.get(id) || 0) > Date.now())) { fila.push(id); rodar(); } return null;
  };
};
