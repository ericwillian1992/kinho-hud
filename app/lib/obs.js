// Links dos paineis para o OBS. So responde neste PC (127.0.0.1) e so manda: nada do que chega muda o app.
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const UI = path.join(__dirname, '..', 'ui'), TIPO = { '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.woff2': 'font/woff2' };
const LIVRES = /^(?:(?:base|widget|comum|obs)\.css|(?:telas|skills|widget|obs)\.js|classes\/[a-z]+\.png|barlow-condensed-latin-\d+-normal\.woff2)$/;
const quadroWs = t => { const b = Buffer.from(t), n = b.length, c = n < 126 ? Buffer.from([0x81, n]) : n < 65536 ? Buffer.from([0x81, 126, n >> 8, n & 255]) : Buffer.alloc(10); if (n >= 65536) { c[0] = 0x81; c[1] = 127; c.writeBigUInt64BE(BigInt(n), 2); } return Buffer.concat([c, b]); };
module.exports = function criarObs({ porta = 17210, versao, paineis, estado, catalogo, imagens, aoMudar = () => {} }) {
  let srv = null, erro = '', de = 0; const vendo = new Map(), nossos = () => [`127.0.0.1:${porta}`, `localhost:${porta}`];
  const existe = id => paineis().find(p => p.id === id);
  function pedido(q, r) {
    const fim = (c, t, b) => { r.writeHead(c, { 'content-type': t, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'cross-origin-resource-policy': 'same-origin' }); r.end(b); };
    if (q.method !== 'GET' || !nossos().includes(q.headers.host)) return fim(403, 'text/plain', '');
    let p; try { p = decodeURIComponent(q.url.split('?')[0]).slice(1); } catch { return fim(400, 'text/plain', ''); }
    if (LIVRES.test(p)) return fs.readFile(path.join(UI, p), (e, b) => e ? fim(404, 'text/plain', '') : fim(200, TIPO[path.extname(p)], b));
    const im = /^imagens\/([\w-]{3,120}\.png)$/.exec(p); if (im) return fs.readFile(path.join(imagens, im[1]), (e, b) => e ? fim(404, 'text/plain', '') : fim(200, 'image/png', b));
    if (p === 'catalogo') return fim(200, 'application/json', JSON.stringify({ icones: catalogo() }));
    if (/^[a-z]+(:[a-z]\d+)?$/.test(p)) return fs.readFile(path.join(UI, 'widget.html'), 'utf8', (e, h) => e ? fim(404, 'text/plain', '') : fim(200, 'text/html; charset=utf-8', h.replace('<link rel="stylesheet" href="comum.css">', '$&<link rel="stylesheet" href="obs.css">').replace('<script src="telas.js">', '<script src="obs.js"></script>$&')));
    fim(404, 'text/plain; charset=utf-8', 'Painel não encontrado.');
  }
  function ligacao(q, s) {
    const id = decodeURIComponent((q.url.split('?id=')[1] || '').slice(0, 200)), k = q.headers['sec-websocket-key'], origem = String(q.headers.origin || '').replace(/^http:\/\//, '');
    if (!nossos().includes(q.headers.host) || !nossos().includes(origem) || !k || !/^[a-z]+(:[a-z]\d+)?$/.test(id) || vendo.size > 60) return s.destroy();
    s.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + crypto.createHash('sha1').update(k + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64') + '\r\n\r\n');
    const sai = () => { if (vendo.delete(s)) aoMudar(); s.destroy(); }; s.setNoDelay(true); s.on('error', sai); s.on('close', sai); s.on('end', sai); s.on('data', b => { if ((b[0] & 15) === 8) sai(); });
    vendo.set(s, id); falar(s, { versao }); mandarPara(s, id); aoMudar();
  }
  const falar = (s, x) => { if (s.writableLength < 1 << 20) s.write(quadroWs(typeof x === 'string' ? x : JSON.stringify(x))); }; // OBS travado nao acumula
  const mensagem = id => { const p = existe(id); return JSON.stringify(p ? { estado: estado(id.split(':')[0]), nome: p.nome, tamanho: p.tamanho, marcar: de > Date.now() } : { sumiu: true }); };
  const mandarPara = (s, id) => falar(s, mensagem(id));
  return {
    ligar() {
      if (srv) return; const v = srv = http.createServer(pedido); v.on('upgrade', ligacao);
      v.on('error', e => { if (srv !== v) return; srv = null; erro = e.code === 'EADDRINUSE' ? 'Outro programa está usando o endereço do OBS. Vou tentar de novo sozinho.' : e.message; aoMudar(); clearTimeout(v.t); this.t = setTimeout(() => this.ligar(), 5000); });
      v.listen(porta, '127.0.0.1', () => { erro = ''; aoMudar(); });
    },
    desligar() { clearTimeout(this.t); for (const s of vendo.keys()) s.destroy(); vendo.clear(); srv?.close(); srv = null; erro = ''; },
    mandar(mod) { const feito = new Map(); for (const [s, id] of vendo) { if (mod && id.split(':')[0] !== mod) continue; if (!feito.has(id)) feito.set(id, mensagem(id)); falar(s, feito.get(id)); } },
    evento(id, x) { for (const [s, i] of vendo) if (i === id) falar(s, { evento: x }); },
    vendo: id => [...vendo.values()].some(i => i.split(':')[0] === id),
    marcar(seg) { de = Date.now() + seg * 1000; this.mandar(); },
    situacao: () => ({ erro, ligado: !!srv, abertos: [...new Set(vendo.values())], links: paineis().map(p => ({ ...p, link: `http://127.0.0.1:${porta}/${p.id}` })) }),
  };
};
