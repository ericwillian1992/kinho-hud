const $ = i => document.getElementById(i), zoom = z => { document.documentElement.style.zoom = z; }; let visto = '';
function pintar(p) {
  zoom(p.zoom.menu); const v = JSON.stringify([p.naTela, p.menuAberto, p.visivel, p.menuLado]); if (v === visto) return; visto = v;
  document.body.classList.toggle('aberto', p.menuAberto); document.body.classList.toggle('dir', !!p.menuLado.dir); document.body.classList.toggle('cima', !!p.menuLado.cima); $('l').hidden = !p.menuAberto;
  const bt = (t, c, f, chave) => { const b = document.createElement('button'); b.className = c; b.append(t); if (chave) { b.append(document.createElement('i')); b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', c === 'on'); } b.onclick = f; return b; };
  $('l').replaceChildren(...p.naTela.map(m => bt(m.nome, m.on ? 'on' : '', () => hud.enviar('ligar', m.id, !m.on), true)), document.createElement('hr'),
    bt(p.visivel ? 'Esconder tudo' : 'Mostrar tudo', 'ac', () => hud.enviar('geral', 'visivel', !p.visivel)), bt('Abrir o app', 'ac', () => hud.enviar('abrir-app')));
}
hud.info().then(i => pintar(i.pacote)); hud.ouvir('estado', pintar); hud.ouvir('quadro', q => { document.body.classList.toggle('perto', q.perto); zoom(q.zoom); });
// Clique abre a lista; segurar e mexer arrasta o botao.
let de = null, leva = false; const b = $('b'), fim = clique => { if (!de) return; de = null; if (leva) hud.enviar('solta'); else if (clique) hud.enviar('menu'); leva = false; };
b.onpointerdown = v => { if (v.button) return; b.setPointerCapture(v.pointerId); de = [v.screenX, v.screenY]; };
b.onpointermove = v => { if (!de) return; if (!v.buttons) return fim(false); if (!leva && Math.hypot(v.screenX - de[0], v.screenY - de[1]) > 5) { leva = true; hud.enviar('pega', 'barra'); } };
b.onpointerup = () => fim(true); b.onpointercancel = b.onlostpointercapture = () => fim(false);
