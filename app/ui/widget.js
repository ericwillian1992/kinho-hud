const idJ = window.ID_OBS_PAINEL || new URLSearchParams(location.search).get('id'), [id, solta] = idJ.split(':'), inteiro = !!solta || id === 'inimigos', $ = i => document.getElementById(i);
const zoom = z => { document.documentElement.style.zoom = z; };
let Sk = null; if (id === 'inimigos') document.body.classList.add('livre', 'inteiro');
hud.info().then(async i => { if (id === 'skills') { const c = await hud.catalogo('skills'); $('c').className = 'barra'; Sk = new Skills($('c'), c.icones, solta); document.body.classList.add('livre', 'icones'); if (inteiro) document.body.classList.add('inteiro'); setInterval(() => Sk.passo(), 100); }
  $('t').textContent = i.mods.find(m => m.id === id).nome; pintar(i.pacote); });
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
function pintar(p) {
  document.documentElement.style.setProperty('--op', p.opacidade / 100); if (!pego) zoom(p.zoom[idJ]);
  const e = p.mods.find(m => m.id === id)?.estado; if (!e) return;
  if (id === 'skills' && !e.erro) { if (e.itens) Sk?.estado(e); return; }
  if (e.erro || !TELAS[id]) { $('c').innerHTML = marcar(esc(e.erro || 'Módulo sem tela')); return; }
  if (id === 'golpes' || id === 'eventos' && !e.lista) return;
  const r = TELAS[id](e); $('info').textContent = r.info || ''; remendar($('c'), r.html); hud.enviar('altura', id, $('w').offsetHeight + 8);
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
