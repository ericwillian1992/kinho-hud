// Recorta uma area, amplia e deixa letra escura em fundo claro, que e o que o leitor le melhor.
function recortar(fonte, L, A, r, tipo, ajustado) {
  const alvo = tipo === 'texto' ? 150 : 110, gama = tipo === 'numero' ? 1 : 1.8; // medidos em quadros reais do jogo
  const x = Math.round(r.x * L), y = Math.round(r.y * A), w = Math.max(4, Math.round(r.w * L)), h = Math.max(4, Math.round(r.h * A));
  const z = tipo === 'lista' ? 5 : Math.min(8, Math.max(2, alvo / h)), m = 24;
  const c = new OffscreenCanvas(Math.round(w * z) + 2 * m, Math.round(h * z) + 2 * m), g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high'; g.drawImage(fonte, x, y, w, h, m, m, w * z, h * z);
  const d = g.getImageData(m, m, c.width - 2 * m, c.height - 2 * m), p = d.data, n = p.length / 4, v = new Uint8Array(n), hist = new Uint32Array(256);
  let borda = 0, nb = 0; const W = d.width, H = d.height;
  for (let i = 0; i < n; i++) {
    const R = p[i * 4], G = p[i * 4 + 1], B = p[i * 4 + 2]; v[i] = tipo === 'numero' ? Math.min(R, G, B) * .6 + (R + G + B) / 3 * .4 : Math.max(R, G, B) * .5 + (R + G + B) / 3 * .5; hist[v[i]]++;
    const X = i % W, Y = (i / W) | 0; if (Y < 2 || Y >= H - 2 || X < 2 || X >= W - 2) { borda += v[i]; nb++; }
  }
  const claro = borda / nb > 140; let ac = 0, lo = 0, hi = 255; // estica o contraste entre 2% e 99,5%
  for (let i = 0; i < 256; i++) { ac += hist[i]; if (ac < n * (claro ? .005 : .5)) lo = i; if (ac < n * .985) hi = i; }
  const e = Math.max(30, hi - lo);
  for (let i = 0; i < n; i++) { let k = Math.max(0, Math.min(255, (v[i] - lo) * 255 / e)); if (gama !== 1) k = 255 * Math.pow(k / 255, gama); if (!claro) k = 255 - k; p[i * 4] = p[i * 4 + 1] = p[i * 4 + 2] = k; p[i * 4 + 3] = 255; }
  const tinta = (X, Y) => p[(Y * W + X) * 4] < 90;
  if (tipo === 'texto' && !ajustado) { // aperta a altura na linha do texto e amplia de novo
    let ini = -1, melhor = [0, 0], soma = 0;
    const lin = Array.from({ length: H }, (_, Y) => { let k = 0; for (let X = 0; X < W; X++) k += tinta(X, Y); return k; }), lim = Math.max(3, Math.max(...lin) * .12);
    for (let Y = 0; Y <= H; Y++) { if (Y < H && lin[Y] > lim) { if (ini < 0) { ini = Y; soma = 0; } soma += lin[Y]; } else if (ini >= 0) { if (soma > melhor[0]) melhor = [soma, ini, Y]; ini = -1; } }
    const alt = melhor[2] - melhor[1];
    if (alt > 6 * z && alt < H * .75) { const f = alt * .45, y0 = Math.max(0, melhor[1] - f), y1 = Math.min(H, melhor[2] + f); return recortar(fonte, L, A, { x: r.x, w: r.w, y: r.y + y0 / H * r.h, h: (y1 - y0) / H * r.h }, tipo, true); }
  }
  if (tipo === 'numero') { // apaga pedaco de icone encostado na borda
    const col = X => { for (let Y = 0; Y < H; Y++) if (p[(Y * W + X) * 4] < 170) return true; return false; };
    const limpar = (de, passo) => { let X = de; if (!col(de) && !col(de + passo)) return; while (X >= 0 && X < W && (col(X) || Math.abs(X - de) < 2)) X += passo; if (Math.abs(X - de) > W * .3) return; for (let k = de; k !== X; k += passo) for (let Y = 0; Y < H; Y++) { const i = (Y * W + k) * 4; p[i] = p[i + 1] = p[i + 2] = 255; } };
    limpar(0, 1); limpar(W - 1, -1);
  }
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.putImageData(d, m, m); return c;
}
const paraPng = async c => new Uint8Array(await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer());
