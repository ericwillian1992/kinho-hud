const v = document.getElementById('v'); let pronto;
function abrir() {
  return pronto = navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 5 }, audio: false }).then(async s => {
    v.srcObject = s; s.getVideoTracks()[0].onended = () => setTimeout(abrir, 1500); await v.play(); hud.enviar('captura-ok');
  }).catch(e => { hud.enviar('captura-erro', 'Não consegui capturar a tela: ' + e.message); pronto = null; });
}
abrir();
hud.ouvir('cortar', async l => {
  await (pronto || abrir()); if (!v.videoWidth) return hud.enviar('captura-erro', 'Esperando a imagem da tela.');
  const q = await createImageBitmap(v), r = [];
  for (const x of l) r.push({ mod: x.mod, id: x.id, tipo: x.tipo, png: await paraPng(recortar(q, q.width, q.height, x.r, x.tipo)) });
  q.close(); hud.enviar('recortes', r);
});
hud.ouvir('foto', async () => { await (pronto || abrir()); if (!v.videoWidth) return; const c = new OffscreenCanvas(v.videoWidth, v.videoHeight); c.getContext('2d').drawImage(v, 0, 0); hud.enviar('foto', await paraPng(c)); });
