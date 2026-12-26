const idJ = window.ID_OBS_PAINEL || new URLSearchParams(location.search).get('id'), [id, solta] = idJ.split(':'), inteiro = !!solta || id === 'inimigos', $ = i => document.getElementById(i);
const zoom = z => { document.documentElement.style.zoom = z; };
let Sk = null, nomeJ = ''; if (id === 'inimigos') document.body.classList.add('livre', 'inteiro');
hud.info().then(async i => { if (id === 'skills') { const c = await hud.catalogo('skills'); $('c').className = 'barra'; Sk = new Skills($('c'), c.icones, solta); document.body.classList.add('livre', 'icones'); if (inteiro) document.body.classList.add('inteiro'); setInterval(() => Sk.passo(), 100); }
  $('t').textContent = nomeJ = i.mods.find(m => m.id === id).nome; pintar(i.pacote); });
// Muda so o que mudou, para o painel nao piscar com cinco atualizacoes por segundo.
function remendar(raiz, html) {
  const t = document.createElement('template'); t.innerHTML = html;
  const igual = (a, b) => a.nodeType === b.nodeType && a.nodeName === b.nodeName;
  (function f(a, b) {
    const A = [...a.childNodes], B = [...b.childNodes];
    B.forEach((n, i) => {
      const v = A[i]; if (!v) { a.append(n); return; } if (!igual(v, n)) { v.replaceWith(n); return; }
      if (n.nodeType !== 1) { if (v.nodeValue !== n.nodeValue) v.nodeValue = n.nodeValue; return; }
      for (const x of [...v.attributes]) if (!n.hasAttribute(x.name)) v.removeAttribute(x.name);
      for (const x of n.attributes) if (v.getAttribute(x.name) !== x.value) v.setAttribute(x.name, x.value);
      f(v, n);
    });
    A.slice(B.length).forEach(n => n.remove());
  })(raiz, t.content);
}
// No DPS os numeros correm ate o valor novo, em vez de pular. Um valor que diminuiu muito (luta nova) troca na hora.
const CORRE = ['dano', 'agora', 'dps']; let meta = null, visto = null, quando = 0, rodando = false;
function correr(e) {
  const antes = visto; meta = e; visto = { ...e, lista: e.lista.map(x => { const a = antes?.lista.find(y => y.id === x.id && y.eu === x.eu); return a && x.dano >= a.dano ? { ...x, ...Object.fromEntries(CORRE.map(k => [k, a[k]])) } : { ...x }; }) };
  if (antes && e.total >= antes.total) { visto.total = antes.total; visto.dps = antes.dps; }
  if (!rodando) { rodando = true; quando = performance.now(); requestAnimationFrame(quadroDps); }
}
function quadroDps(t) {
  const dt = t - quando; if (dt < 30) { requestAnimationFrame(quadroDps); return; } quando = t; // ate 30 quadros por segundo
  if (meta.sala) { rodando = false; return; }
  const f = 1 - Math.exp(-Math.min(dt, 200) / 55); let falta = false;
  const anda = (o, m, k) => { const d = m[k] - o[k]; if (Math.abs(d) < Math.max(1, Math.abs(m[k]) * .0002)) o[k] = m[k]; else { o[k] += d * f; falta = true; } };
  meta.lista.forEach((m, i) => { for (const k of CORRE) anda(visto.lista[i], m, k); }); anda(visto, meta, 'total'); anda(visto, meta, 'dps');
  desenhar(visto); if (falta) requestAnimationFrame(quadroDps); else rodando = false;
}
function desenhar(e) { const r = TELAS[id](e); $('info').textContent = r.info || ''; if (nomeJ) $('t').textContent = r.titulo || nomeJ; remendar($('c'), r.html); hud.enviar('altura', id, alturaCerta()); }
// Pede tambem o que ficou para fora da janela: no Windows, o arredondamento da escala pode cortar o fim do painel.
function alturaCerta() {
  const w = $('w'), h = w.offsetHeight + 8, a = w.getBoundingClientRect(), b = $('canto').getBoundingClientRect();
  if (!b.height || !a.width) return h; const u = b.height / 20, falta = (a.bottom - b.bottom) / u - 1; // o canto fica a 4 do fim da janela, e a margem do painel e 3
  return falta > 0 && falta < 700 && Math.abs((window.falta0 ?? 0) - falta) < 1 ? Math.ceil(Math.max(h, (b.bottom / u) + 4 + falta + 1)) : (window.falta0 = falta, h);
}
function pintar(p) {
  document.documentElement.style.setProperty('--op', p.opacidade / 100); if (!pego) zoom(p.zoom[idJ]);
  const e = p.mods.find(m => m.id === id)?.estado; if (!e) return;
  if (id === 'skills' && !e.erro) { if (e.itens) Sk?.estado(e); return; }
  if (e.erro || !TELAS[id]) { $('c').innerHTML = marcar(esc(e.erro || 'Módulo sem tela')); return; }
  if (id === 'golpes' || id === 'eventos' && !e.lista) return;
  if (id === 'dps' && e.lista.length && !e.sala) correr(e); else { visto = null; if (meta) meta = { ...e, lista: [], total: 0, dps: 0 }, visto = { ...meta, lista: [] }; desenhar(e); }
}
// arrastar pela barra do nome, mudar o tamanho pelo canto
let pego = false; const larga = () => { if (pego) { pego = false; hud.enviar('solta'); } };
hud.ouvir('quadro', q => { document.body.classList.toggle('perto', q.perto); zoom(q.zoom); if (Sk) { Sk.fantasma = q.perto; Sk.passo(); } });
for (const [e, tipo] of [[inteiro ? $('w') : document.querySelector('header'), 'barra'], [$('canto'), 'canto']]) {
  e.onpointerdown = v => { if (v.button) return; e.setPointerCapture(v.pointerId); pego = true; hud.enviar('pega', tipo); };
  e.onpointerup = e.onpointercancel = e.onlostpointercapture = larga; e.onpointermove = v => { if (!v.buttons) larga(); };
}
hud.ouvir('estado', pintar);
if (id === 'eventos') hud.ouvir('aviso', () => { const a = new AudioContext(); [660, 880].forEach((f, i) => { const o = a.createOscillator(), g = a.createGain(); o.frequency.value = f; o.connect(g).connect(a.destination); g.gain.setValueAtTime(.12, a.currentTime + i * .16); g.gain.exponentialRampToValueAtTime(.001, a.currentTime + i * .16 + .3); o.start(a.currentTime + i * .16); o.stop(a.currentTime + i * .16 + .32); }); });

if (id === 'golpes') {
  document.body.classList.add('livre'); let faixa = 0;
  hud.ouvir('evento', x => {
    x.golpes.forEach((g, i) => setTimeout(() => {
      const d = document.createElement('div'), lado = x.marca !== 'nada' && !g.errou ? (g.costas ? 'cost' : g.frente ? 'fren' : '') : '';
      d.className = `num ${lado} ${g.critico ? 'crit' : ''} ${g.errou ? 'perdeu' : ''}`; d.textContent = g.errou ? 'Errou' : fmt.format(g.dano);
      const extra = [x.marca === 'rotulo' && lado ? (g.costas ? 'COSTAS' : 'FRENTE') : '', x.habilidade ? g.nome : ''].filter(Boolean).join(' ');
      if (extra) { const s = document.createElement('small'); s.textContent = ' ' + extra; d.append(s); }
      faixa = (faixa + 1) % 2; d.style.left = [0, 50][faixa] + '%'; $('c').append(d); d.onanimationend = () => d.remove();
      while ($('c').children.length > 24) $('c').firstChild.remove();
    }, i * 90));
  });
}
$('x').onclick = () => hud.enviar('fechar');
