const $ = i => document.getElementById(i); let a, r, tipo, ini;
hud.ouvir('calibrar', x => { a = x; tipo = x.tipo; $('n').textContent = x.nome; $('d').textContent = x.dica || ''; $('f').src = URL.createObjectURL(new Blob([x.foto])); if (x.atual) { r = x.atual; pintar(); $('f').onload = testar; } });
function pintar() { const s = $('s'); s.hidden = false; s.style.cssText = `left:${r.x * innerWidth}px;top:${r.y * innerHeight}px;width:${r.w * innerWidth}px;height:${r.h * innerHeight}px`; $('c').classList.toggle('topo', r.y + r.h > .7); }
async function testar() {
  $('r').textContent = 'Lendo...'; const f = $('f'), t = await hud.testar(await paraPng(recortar(f, f.naturalWidth, f.naturalHeight, r, tipo)), tipo);
  $('r').textContent = t ? 'Li: ' + t : 'Não li nada aqui. Tente deixar uma folga pequena em volta do texto.'; $('ok').disabled = false;
}
onmousedown = e => { if (e.target.closest('#c')) return; ini = [e.clientX, e.clientY]; };
onmousemove = e => { if (!ini) return; const x = Math.min(ini[0], e.clientX), y = Math.min(ini[1], e.clientY); r = { x: x / innerWidth, y: y / innerHeight, w: Math.abs(e.clientX - ini[0]) / innerWidth, h: Math.abs(e.clientY - ini[1]) / innerHeight }; pintar(); };
onmouseup = () => { if (!ini) return; ini = null; if (r && r.w * innerWidth > 8 && r.h * innerHeight > 6) testar(); };
$('ok').onclick = () => hud.enviar('regiao', r); $('x').onclick = () => hud.enviar('regiao', null); onkeydown = e => { if (e.key === 'Escape') hud.enviar('regiao', null); };
