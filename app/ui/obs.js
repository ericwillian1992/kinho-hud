// Faz o painel funcionar dentro do OBS: recebe os dados do app e se ajusta ao tamanho da fonte.
(() => {
const ID_OBS = decodeURIComponent(location.pathname.slice(1)), ouvintes = {}, dizer = (c, x) => (ouvintes[c] || []).forEach(f => f(x));
window.ID_OBS_PAINEL = ID_OBS; document.documentElement.classList.add('obs'); document.documentElement.classList.add('fora');
let ultimoObs = null, alto = 0, versao = null, chegou; const primeiro = new Promise(r => { chegou = r; });
const passar = () => {
  if (!ultimoObs) return; const [w, h] = ultimoObs.tamanho, z = Math.min(innerWidth / w, innerHeight / Math.max(h, alto));
  ultimoObs.pacote = { opacidade: ultimoObs.estado.fundo, zoom: { [ID_OBS]: z }, mods: [{ id: ID_OBS.split(':')[0], nome: ultimoObs.nome, estado: ultimoObs.estado.estado }] };
  dizer('quadro', { perto: ultimoObs.marcar, zoom: z }); dizer('estado', ultimoObs.pacote);
  const c = document.getElementById('c'); document.documentElement.classList.toggle('vago', !ultimoObs.marcar && !!c && c.children.length === 1 && c.firstElementChild.className === 'vazio');
};
window.hud = {
  info: () => primeiro.then(() => ({ mods: ultimoObs.pacote.mods, pacote: ultimoObs.pacote })), catalogo: () => fetch('/catalogo').then(r => r.json()),
  ouvir: (c, f) => { if (c !== 'aviso') (ouvintes[c] ||= []).push(f); },
  enviar: (c, id, h) => { if (c === 'altura' && !document.body.classList.contains('livre') && h > alto + 1 && h < 900) { alto = h; setTimeout(passar); } },
};
(function ligar() {
  const s = new WebSocket(`ws://${location.host}/?id=${encodeURIComponent(ID_OBS)}`);
  s.onmessage = m => {
    const x = JSON.parse(m.data);
    if (x.versao) { if (versao && versao !== x.versao) location.reload(); versao = x.versao; return; } // o app atualizou
    if (x.evento) { dizer('evento', x.evento); return; }
    document.documentElement.classList.toggle('fora', !!x.sumiu); if (x.sumiu) return;
    ultimoObs = x; passar(); chegou();
  };
  s.onclose = () => { document.documentElement.classList.add('fora'); setTimeout(ligar, 2000); }; // app fechado: some da live e volta sozinho
})();
addEventListener('resize', passar);
})();
