const $ = i => document.getElementById(i), zoom = z => { document.documentElement.style.zoom = z; }; let visto = '';
const CADEADO = f => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2" ${f ? 'fill="currentColor"' : ''}/><path d="M8 11V8a4 4 0 0 1 ${f ? '8 0v3' : '7.500-2'}"/></svg>`;
function pintar(p) {
  zoom(p.zoom.menu); const v = JSON.stringify([p.aions, p.naTela, p.menuAberto, p.visivel, p.menuLado]); if (v === visto) return; visto = v;
  document.body.classList.toggle('aberto', p.menuAberto); document.body.classList.toggle('dir', !!p.menuLado.dir); document.body.classList.toggle('cima', !!p.menuLado.cima); $('l').hidden = !p.menuAberto;
  const bt = (t, c, f, chave) => { const b = document.createElement('button'); b.className = c; b.append(t); if (chave) { b.append(document.createElement('i')); b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', c === 'on'); } b.onclick = f; return b; };
  const A = p.aions?.length > 1 ? [...p.aions.map(a => { const b = bt(a.titulo + (a.nome ? ': ' + a.nome : ''), 'ai' + (a.usando ? ' on' : ''), () => hud.enviar('usar-aion', a.pid)), e = document.createElement('small'); e.textContent = a.usando ? 'Em uso' : 'Usar'; b.append(e); b.title = `${a.titulo}: ${a.onde}`; return b; }), document.createElement('hr')] : [];
  $('l').replaceChildren(...A, ...p.naTela.map(m => {
    const d = document.createElement('div'), f = document.createElement('button'); d.className = 'lin'; f.className = 'cad' + (m.preso ? ' on2' : ''); f.innerHTML = CADEADO(m.preso); f.hidden = !m.on;
    f.title = m.preso ? 'Fixado: ignora o mouse. Clique para soltar.' : 'Clique para fixar: o painel passa a ignorar o mouse.'; f.setAttribute('aria-label', 'Fixar ' + m.nome); f.setAttribute('aria-pressed', !!m.preso); f.onclick = () => hud.enviar('fixar', m.id, !m.preso);
    d.append(bt(m.nome, m.on ? 'on' : '', () => hud.enviar('ligar', m.id, !m.on), true), f); return d; }), document.createElement('hr'),
    bt(p.visivel ? 'Esconder tudo' : 'Mostrar tudo', 'ac', () => hud.enviar('geral', 'visivel', !p.visivel)), bt('Abrir o app', 'ac', () => hud.enviar('abrir-app')));
}
hud.info().then(i => pintar(i.pacote)); hud.ouvir('estado', pintar); hud.ouvir('quadro', q => { document.body.classList.toggle('perto', q.perto); zoom(q.zoom); });
// Clique abre a lista; segurar e mexer arrasta o botao.
let de = null, leva = false; const b = $('b'), fim = clique => { if (!de) return; de = null; if (leva) hud.enviar('solta'); else if (clique) hud.enviar('menu'); leva = false; };
b.onpointerdown = v => { if (v.button) return; b.setPointerCapture(v.pointerId); de = [v.screenX, v.screenY]; };
b.onpointermove = v => { if (!de) return; if (!v.buttons) return fim(false); if (!leva && Math.hypot(v.screenX - de[0], v.screenY - de[1]) > 5) { leva = true; hud.enviar('pega', 'barra'); } };
b.onpointerup = () => fim(true); b.onpointercancel = b.onlostpointercapture = () => fim(false);
