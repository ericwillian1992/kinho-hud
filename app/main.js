const { shell, clipboard, app, BrowserWindow, ipcMain, screen, globalShortcut, Tray, Menu, nativeImage, desktopCapturer, session, Notification, net } = require('electron');
const fs = require('fs'), path = require('path');
const leitor = require('./lib/leitor'), criarMotor = require('./lib/motor'), criarIcones = require('./lib/icones'), criarObs = require('./lib/obs'), atualizacao = require('./lib/atualizar');
if (!app.requestSingleInstanceLock()) app.quit();

// ---------- modulos: cada pasta em /modulos vira uma funcao do app
const PASTA = path.join(__dirname, 'modulos');
const MODS = fs.readdirSync(PASTA).filter(d => fs.existsSync(path.join(PASTA, d, 'modulo.js'))).map(d => {
  try { return { pasta: d, ...require(path.join(PASTA, d, 'modulo.js')) }; } catch (e) { console.error('Modulo com erro:', d, e.message); return null; }
}).filter(Boolean);
const ORDEM = ['dps', 'skills', 'costas', 'golpes', 'inimigos', 'contador', 'eventos'];
MODS.sort((a, b) => (ORDEM.indexOf(a.id) + 1 || 99) - (ORDEM.indexOf(b.id) + 1 || 99));

// ---------- configuracao salva
const ARQ = () => path.join(app.getPath('userData'), 'config.json'), HIST = () => path.join(app.getPath('userData'), 'historico.json');
const json = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
let cfg, salvarT;
const salvar = () => { clearTimeout(salvarT); salvarT = setTimeout(gravar, 400); };
const gravar = () => { if (!cfg) return; clearTimeout(salvarT); fs.writeFileSync(ARQ(), JSON.stringify(cfg, null, 2)); };
function carregar() {
  cfg = { fixo: false, visivel: true, menuJogo: true, obs: true, obsFundo: 88, opacidade: 88, escala: 100, ocultarGravacao: false, tela: null, intervalo: 1, mod: {}, ...json(ARQ(), {}) }; delete cfg.travado;
  MODS.forEach((m, i) => {
    const c = cfg.mod[m.id] = { ligado: true, rel: null, tam: 100, regioes: {}, opcoes: {}, ...cfg.mod[m.id] };
    for (const o of m.opcoes || []) if (c.opcoes[o.id] === undefined) c.opcoes[o.id] = o.padrao;
  });
}

// Um modulo tem o proprio painel e pode ter outros (cada skill solta e um).
const conf = id => cfg.mod[id] ||= { ligado: true, rel: null, tam: 100, regioes: {}, opcoes: {} };
const extras = m => m.janelas && cfg.mod[m.id].ligado ? m.janelas(cfg.mod[m.id].opcoes).map(x => (conf(x.id), { ...x, pai: m.id })) : [];
// O botao do Kinho HUD dentro do jogo: fechado e so o simbolo, aberto lista os paineis para ligar e desligar.
let menuAberto = false, menuFora = 0, menuLado = {}; const BOTAO = 44;
const MENU = { id: 'menu', pai: 'menu', nome: 'Menu', livre: true, menu: true, tamanho: () => menuAberto ? [230, BOTAO + MODS.length * 30 + 82 + (aions().length > 1 ? aions().length * 30 + 9 : 0)] : [BOTAO, BOTAO], inicio: g => [g.x + g.width - BOTAO - 12, g.y + g.height * .33] };
const paineis = () => [...MODS.flatMap(m => [m, ...extras(m)]), ...(cfg.menuJogo ? (conf('menu'), [MENU]) : [])];
// Um painel fixado ignora o mouse: nao acende, nao arrasta e deixa o clique passar para o jogo.
const janelasDe = m => [...(aberto(m) ? [m] : []), ...extras(m)], preso = m => { const L = janelasDe(m); return L.length ? L.every(x => !!cfg.mod[x.id].preso) : !!cfg.mod[m.id].preso; };
const aberto = m => !!m.pai || (cfg.mod[m.id].ligado && !m.vazio?.(cfg.mod[m.id].opcoes));
const medida = m => typeof m.tamanho === 'function' ? m.tamanho(cfg.mod[m.id].opcoes) : m.tamanho;
let painel, captura, calib, tray, motor, atu, obs, vivos = {}; const jan = {}, ultimo = {};
const pre = { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, backgroundThrottling: false };
const tela = () => screen.getAllDisplays().find(d => String(d.id) === String(cfg.tela)) || screen.getPrimaryDisplay();
const icone = () => nativeImage.createFromPath(path.join(__dirname, 'ui', 'icone.png'));

// ---------- lugar dos paineis: sempre medido a partir da janela do jogo
let jogo = null, minimizado = false; const alturas = {}; // alturas em 100%, sem o tamanho escolhido
const area = () => jogo || tela().workArea;
const mostrando = id => (cfg.visivel || id === 'menu') && !minimizado;
const esc = m => cfg.escala / 100 * cfg.mod[m.id].tam / 100;
const largura = m => Math.round(medida(m)[0] * esc(m)), altura = m => Math.ceil((alturas[m.id] || medida(m)[1]) * esc(m));
const TAM = [50, 250], entre = (v, a, b) => Math.min(b, Math.max(a, v));
const guardarLugar = (m, b) => { if (m.menu) { const t = BOTAO * esc(m); b = { x: menuLado.dir ? b.x + b.width - t : b.x, y: menuLado.cima ? b.y + b.height - t : b.y, width: t, height: t }; } const g = area(); cfg.mod[m.id].rel = [(b.x - g.x) / Math.max(1, g.width - b.width), (b.y - g.y) / Math.max(1, g.height - b.height)]; };
function lugares() {
  const g = area(), L = {}, postos = [], P = paineis();
  for (const m of P) { // os que voce ja colocou no lugar
    const c = cfg.mod[m.id]; if (!c.rel || m.menu) continue; const w = largura(m), h = altura(m);
    let x = g.x + c.rel[0] * Math.max(1, g.width - w), y = g.y + c.rel[1] * Math.max(1, g.height - h);
    const d = screen.getDisplayNearestPoint({ x: Math.round(x + w / 2), y: Math.round(y + 12) }).bounds;
    if (x + w / 2 < d.x || x + w / 2 > d.x + d.width || y < d.y - 4 || y > d.y + d.height - 24) { x = entre(x, g.x, Math.max(g.x, g.x + g.width - w)); y = entre(y, g.y, Math.max(g.y, g.y + g.height - h)); }
    L[m.id] = [x, y]; if (aberto(m) && !m.livre) postos.push([x, y, w, h]);
  }
  // Sem lugar escolhido: coluna da esquerda abaixo dos menus do jogo e, quando ela enche, a da direita abaixo do minimapa.
  let dir = false, y = g.y + g.height * .13;
  for (const m of P) {
    if (L[m.id]) continue; const w = largura(m), h = altura(m);
    if (m.menu) { // o botao guarda o proprio lugar; aberto, a lista so se ajusta para caber na tela
      const c = cfg.mod.menu, b = BOTAO * esc(m), [x, y] = c.rel ? [g.x + c.rel[0] * (g.width - b), g.y + c.rel[1] * (g.height - b)] : m.inicio(g);
      // O botao nao sai do lugar: sem espaco, a lista abre para a esquerda ou para cima.
      const dir = x + w > g.x + g.width && x + b - w >= g.x, cima = y + h > g.y + g.height && y + b - h >= g.y; menuLado = { dir: menuAberto && dir, cima: menuAberto && cima };
      L.menu = [dir ? x + b - w : x, cima ? y + b - h : y]; continue;
    }
    if (m.inicio) { L[m.id] = m.inicio(g, w, h); continue; }
    if (m.livre) { L[m.id] = [g.x + g.width * .56, g.y + g.height * .24]; continue; }
    if (!cfg.mod[m.id].ligado) { L[m.id] = [g.x, g.y]; continue; }
    const coluna = () => dir ? g.x + g.width - w - 10 : g.x + 10;
    const bate = () => postos.find(p => coluna() < p[0] + p[2] && coluna() + w > p[0] && y < p[1] + p[3] && y + h > p[1]);
    for (let i = 0; i < 20; i++) { const p = bate(); if (p) y = p[1] + p[3] + 6; if (!dir && y + h > g.y + g.height * .8) { dir = true; y = g.y + g.height * .37; } else if (!p) break; }
    L[m.id] = [coluna(), Math.min(y, g.y + g.height - h - 10)]; y += h + 6;
  }
  return L;
}
function arrumar() {
  const L = lugares();
  for (const m of paineis()) { const j = jan[m.id]; if (!j || j.isDestroyed() || pega?.m.id === m.id) continue; const [x, y] = L[m.id].map(Math.round), b = j.getBounds(), w = largura(m), h = altura(m); if (b.x !== x || b.y !== y || b.width !== w || b.height !== h) j.setBounds({ x, y, width: w, height: h }); }
}
// ---------- mais de um AION aberto: cada um tem o seu motor e os seus numeros, e os paineis mostram o escolhido
const leituras = []; let ativo = null, criarVivos; // leituras: { pid, nome, m, vivos }
const telaDe = ([x, y, w, h]) => { if (!w) return null; const r = { x, y, width: w, height: h }, b = process.platform === 'win32' ? screen.screenToDipRect(null, r) : r, L = screen.getAllDisplays(), d = screen.getDisplayMatching(b), i = L.findIndex(t => t.id === d.id); return { id: String(d.id), n: i + 1, varias: L.length > 1 }; };
const aions = () => {
  const G = ativo?.jogos || [], T = G.map(g => telaDe(g.area)), porTela = T.every(t => t?.varias) && new Set(T.map(t => t.id)).size === G.length; // um em cada monitor: o nome e a tela
  return G.map((g, i) => ({ pid: g.pid, titulo: porTela ? `Tela ${T[i].n}` : `AION ${i + 1}`, nome: leituras.find(x => x.pid === g.pid)?.nome || '', onde: !T[i] ? 'minimizado' : `${T[i].varias && !porTela ? `Tela ${T[i].n}, ` : ''}${g.area[2]}×${g.area[3]}`, frente: g.frente, usando: g.pid === ativo.pid }));
};
function abrirLeitura(pid) {
  const l = { pid, nome: '', jogos: [], vivos: null }; l.vivos = criarVivos(l); leituras.push(l);
  l.m = criarMotor({ pid, modo: () => cfg.mod.dps?.opcoes.modo || 'allTargets',
    aoRec: x => { for (const v of Object.values(l.vivos)) v.aoRec?.(x); }, aoSaque: x => { for (const v of Object.values(l.vivos)) v.aoSaque?.(x); }, aoMouse: v => { if (l === ativo) mouseSolto = v; },
    aoLer: d => { l.jogos = d.jogos || []; if (d.eu.nome && l.nome !== d.eu.nome) { l.nome = d.eu.nome; lembrar(l); } if (l === ativo) { verJanela(d); meuPowerDoJogo(d.eu.power); } for (const v of Object.values(l.vivos)) v.aoMotor?.(d); acertarLeituras(l, d); },
    aoGolpes: x => { for (const [id, v] of Object.entries(l.vivos)) if (cfg.mod[id].ligado || (l === ativo && obs.vendo(id))) v.aoGolpes?.(x); } });
  l.m.ligar(); return l;
}
function fecharLeitura(l) { const i = leituras.indexOf(l); if (i >= 0) leituras.splice(i, 1); l.m.fechar(); }
function usar(l) {
  if (!l || l === ativo) return; ativo = l; motor = l.m; vivos = l.vivos; jogo = null; minimizado = false; mouseSolto = true; for (const v of Object.values(vivos)) v.aoUsar?.();
  for (const [i, j] of Object.entries(jan)) if (mostrando(i)) j.showInactive(); mandar();
}
// Abre um motor para cada AION novo e fecha o de quem saiu. O escolhido so muda se ele for fechado.
function acertarLeituras(l, d) {
  if (!d.jogos) return; const pids = d.jogos.map(g => g.pid);
  if (d.pid && l.pid !== d.pid) { const outro = leituras.find(x => x !== l && x.pid === d.pid); if (outro) { if (l === ativo) usar(outro); fecharLeitura(l); return; } l.pid = d.pid; l.nome = d.eu.nome || ''; }
  if (l !== ativo) return;
  if (pids.length > 1) { for (const p of pids) if (!leituras.some(x => x.pid === p)) abrirLeitura(p);
    // Dois abertos e nada escolhido ainda: vale o monitor da ultima vez, ate o nome do personagem aparecer.
    if (!leituras.some(x => x.escolhido || (x.nome && x.nome === cfg.aionNome)) && cfg.aionTela) { const N = d.jogos.filter(g => telaDe(g.area)?.id === cfg.aionTela); if (N.length === 1 && N[0].pid !== l.pid) { usar(leituras.find(x => x.pid === N[0].pid)); return; } }
  }
  for (const x of [...leituras]) if (x !== l && !pids.includes(x.pid)) fecharLeitura(x);
}
// O personagem escolhido volta a ser o acompanhado quando os dois AIONs forem abertos de novo.
function lembrar(l) { if (l.escolhido) { if (l === ativo && cfg.aionNome !== l.nome) { cfg.aionNome = l.nome; salvar(); } } else if (cfg.aionNome === l.nome && ativo && l !== ativo && !ativo.escolhido) usar(l); }
function usarAion(pid) { const l = leituras.find(x => x.pid === pid); if (!l || l === ativo) return; leituras.forEach(x => { x.escolhido = x === l; }); usar(l); if (l.nome) lembrar(l); const t = telaDe(ativo.jogos.find(g => g.pid === pid)?.area || [0, 0, 0, 0]); if (t?.varias) { cfg.aionTela = t.id; salvar(); } for (const m of paineis()) if (!m.menu) destaque[m.id] = Date.now() + 1500; }
ipcMain.on('usar-aion', (_, pid) => usarAion(pid));
function verJanela(d) {
  d = { ...d, minimizado: d.minimizado || d.coberto }; // o outro AION por cima do escolhido: os paineis esperam
  if (minimizado !== !!d.minimizado) { minimizado = !!d.minimizado; for (const [i, j] of Object.entries(jan)) mostrando(i) ? j.showInactive() : j.hide(); }
  if (!d.janela) { if (!d.jogo && jogo) { jogo = null; arrumar(); } return; }
  const [x, y, width, height] = d.janela, r = { x, y, width, height }, n = process.platform === 'win32' ? screen.screenToDipRect(null, r) : r;
  if (!jogo || ['x', 'y', 'width', 'height'].some(k => jogo[k] !== n[k])) { jogo = n; arrumar(); }
}
ipcMain.on('altura', (ev, id, h, larg) => {
  const m = MODS.find(x => x.id === id); if (!m || m.livre || !jan[id] || ev.sender !== jan[id].webContents) return;
  // Se a pagina estiver com outro zoom (Ctrl e + mudam todas), a largura vista denuncia e a altura acompanha.
  if (larg > 50) h = Math.ceil(h * Math.max(1, medida(m)[0] / (larg + 2)));
  if (h > (alturas[id] || 0) && h < 900) { alturas[id] = h; arrumar(); } // so cresce, para nao ficar pulando na luta
});

// ---------- arrastar e mudar o tamanho a qualquer hora
// O painel so recebe o clique na barra do nome e no canto; no resto, o clique passa para o jogo.
let pega = null, mouseSolto = true, ultimoPonto = { x: 0, y: 0 }, mexeuEm = 0; const quadro = {}, destaque = {};
const dizer = (m, q) => { const j = jan[m.id], t = JSON.stringify(q); if (!j || j.isDestroyed() || quadro[m.id] === t) return; quadro[m.id] = t; j.setIgnoreMouseEvents(!q.zona); j.webContents.send('quadro', q); };
function livreParaPegar(p) { // jogando com a camera presa, o ponteiro some e fica parado: ai os paineis nao podem segurar o clique
  if (p.x !== ultimoPonto.x || p.y !== ultimoPonto.y) { ultimoPonto = p; mexeuEm = Date.now(); }
  if (mouseSolto) return true;
  const g = area(), centro = Math.abs(p.x - g.x - g.width / 2) < g.width * .06 && Math.abs(p.y - g.y - g.height / 2) < g.height * .06;
  return !centro && Date.now() - mexeuEm < 1200;
}
function olharMouse() {
  if (pega) return; const p = screen.getCursorScreenPoint(), solto = !calib && livreParaPegar(p); let achou = false;
  for (const m of paineis().reverse()) {
    const j = jan[m.id]; if (!j || j.isDestroyed()) continue; const pode = solto && (m.menu || !cfg.fixo && !cfg.mod[m.id].preso); let zona = '', perto = pode && destaque[m.id] > Date.now();
    if (pode && !achou && j.isVisible()) {
      const b = j.getBounds(), x = p.x - b.x, y = p.y - b.y, e = esc(m), canto = Math.max(18, 24 * e);
      if (x >= 0 && y >= 0 && x < b.width && y < b.height) { achou = perto = true; zona = m.menu ? 'barra' : x > b.width - Math.max(18, 24 * e) && y < Math.max(18, 24 * e) ? 'fechar' : !m.menu && x > b.width - 48 * e && y < 24 * e ? 'fixar' : x > b.width - canto && y > b.height - canto ? 'canto' : m.inteiro || y < Math.max(20, 32 * e) ? 'barra' : ''; }
    }
    dizer(m, { perto, zona, zoom: esc(m) });
    if (m.menu && menuAberto) { if (perto) menuFora = Date.now(); else if (Date.now() - menuFora > 4000) abrirMenu(false); }
  }
}
function abrirMenu(v) { menuAberto = v; menuFora = Date.now(); arrumar(); mandar(); }
ipcMain.on('menu', () => abrirMenu(!menuAberto));
ipcMain.on('abrir-app', () => { abrirMenu(false); abrirPainel(); });
// O X de cada painel. Numa skill solta ou na barra, fecha so aquela; ligar Skills de novo traz todas de volta.
ipcMain.on('fechar', ev => {
  const m = paineis().find(x => jan[x.id]?.webContents === ev.sender); if (!m || m.menu) return; const d = MODS.find(x => x.id === (m.pai || m.id));
  if (d.fechar) d.fechar(cfg.mod[d.id].opcoes, m.id); else cfg.mod[d.id].ligado = false;
  salvar(); acertar(); mandar();
});
// Pelo cadeado do painel (so aquele) ou pelo botao K e pelo app (o modulo inteiro, com cada skill solta).
ipcMain.on('fixar', (ev, id, v) => {
  const eu = paineis().find(x => jan[x.id]?.webContents === ev.sender && !x.menu), m = MODS.find(x => x.id === id);
  if (eu) { cfg.mod[eu.id].preso = true; delete destaque[eu.id]; } else if (m) for (const x of [m, ...extras(m)]) cfg.mod[x.id].preso = !!v;
  salvar(); mandar();
});
ipcMain.on('pega', (ev, tipo) => {
  const m = paineis().find(x => jan[x.id]?.webContents === ev.sender); if (!m || cfg.fixo || cfg.mod[m.id].preso || pega) return;
  for (const o of paineis()) if (jan[o.id] && !cfg.mod[o.id].rel) guardarLugar(o, jan[o.id].getBounds()); // os outros ficam onde estao
  pega = { m, tipo, p: screen.getCursorScreenPoint(), b: jan[m.id].getBounds(), tam: cfg.mod[m.id].tam, t: setInterval(seguir, 16) };
});
function seguir() {
  const { m, tipo, p, b, tam } = pega, j = jan[m.id]; if (!j || j.isDestroyed()) return soltar();
  const n = screen.getCursorScreenPoint(), dx = n.x - p.x, dy = n.y - p.y;
  if (tipo === 'canto') {
    cfg.mod[m.id].tam = Math.round(entre(tam * Math.max((b.width + dx) / b.width, (b.height + dy) / b.height), ...TAM));
    dizer(m, { perto: true, zona: 'canto', zoom: esc(m) }); j.setBounds({ x: b.x, y: b.y, width: largura(m), height: altura(m) });
  } else j.setBounds({ x: b.x + dx, y: b.y + dy, width: b.width, height: b.height });
}
function soltar() {
  if (!pega) return; const { m, t } = pega; clearInterval(t);
  if (jan[m.id] && !jan[m.id].isDestroyed()) { seguir(); guardarLugar(m, jan[m.id].getBounds()); }
  pega = null; salvar(); arrumar(); mandar();
}
ipcMain.on('solta', soltar);
ipcMain.on('tamanho', (_, id, v) => { const m = paineis().find(x => x.id === id); if (!m) return; const j = jan[id], b = j?.getBounds(); cfg.mod[id].tam = entre(+v || 100, ...TAM); if (b && cfg.mod[id].rel) guardarLugar(m, { x: b.x, y: b.y, width: largura(m), height: altura(m) }); salvar(); arrumar(); mandar(); });

function abrirWidget(m) {
  const pos = lugares()[m.id];
  const j = jan[m.id] = new BrowserWindow({ x: Math.round(pos[0]), y: Math.round(pos[1]), width: largura(m), height: altura(m), frame: false, transparent: true, resizable: false, skipTaskbar: true, focusable: false, show: false, hasShadow: false, maximizable: false, fullscreenable: false, webPreferences: pre });
  j.setAlwaysOnTop(true, 'screen-saver'); j.setIgnoreMouseEvents(true); j.setContentProtection(cfg.ocultarGravacao);
  j.loadFile(m.menu ? 'ui/menu.html' : 'ui/widget.html', { query: { id: m.id } });
  j.webContents.on('did-finish-load', () => { j.webContents.setZoomLevel(0); delete quadro[m.id]; });
  j.once('ready-to-show', () => { if (mostrando(m.id)) j.showInactive(); });
  j.on('closed', () => { if (jan[m.id] === j) delete jan[m.id]; });
}
// O jogo e outros programas podem passar na frente dos paineis: de tempos em tempos eles voltam para cima, sem tirar o foco do jogo.
function porCima() { if (calib || pega || !jogo || minimizado) return; for (const [i, j] of Object.entries(jan)) if (!j.isDestroyed() && mostrando(i)) { if (!j.isVisible()) j.showInactive(); j.setAlwaysOnTop(true, 'screen-saver'); j.moveTop(); } }
function fecharWidget(id) { if (jan[id]) { const j = jan[id]; delete jan[id]; j.destroy(); } }
// Abre o que falta e fecha o que sobrou. Painel novo aparece marcado por uns segundos, para voce achar.
function acertar(marcar) {
  const P = paineis().filter(aberto), ids = new Set(P.map(m => m.id));
  for (const id of Object.keys(jan)) if (!ids.has(id)) fecharWidget(id);
  for (const m of P) if (!jan[m.id]) { if (marcar && m.livre) destaque[m.id] = Date.now() + 8000; abrirWidget(m); }
  arrumar();
}
function aplicar() {
  for (const [i, j] of Object.entries(jan)) { j.setContentProtection(cfg.ocultarGravacao); mostrando(i) ? j.showInactive() : j.hide(); }
  arrumar(); mandar();
}

function abrirPainel() {
  if (painel) { painel.show(); painel.focus(); return; }
  painel = new BrowserWindow({ width: 1000, height: 760, minWidth: 760, minHeight: 520, title: 'Kinho HUD', backgroundColor: '#0d1117', autoHideMenuBar: true, icon: icone(), webPreferences: pre });
  painel.loadFile('ui/painel.html'); painel.removeMenu(); painel.on('closed', () => { painel = null; });
}

// ---------- leitura da tela
const regioesAtivas = () => MODS.filter(m => cfg.mod[m.id].ligado).flatMap(m => m.regioes.filter(r => cfg.mod[m.id].regioes[r.id]).map(r => ({ mod: m.id, id: r.id, tipo: r.tipo, r: cfg.mod[m.id].regioes[r.id] })));
function abrirCaptura() {
  if (captura) captura.destroy();
  captura = new BrowserWindow({ show: false, width: 300, height: 200, webPreferences: pre });
  captura.loadFile('ui/captura.html');
}
let ocupado = false;
async function lerTela() {
  if (ocupado || calib || !captura || !regioesAtivas().length) return;
  ocupado = true;
  try { captura.webContents.send('cortar', regioesAtivas()); } catch { ocupado = false; }
  clearTimeout(lerTela.t); lerTela.t = setTimeout(() => { ocupado = false; }, 15000);
}
ipcMain.on('recortes', async (_, l) => {
  for (const x of l) {
    try {
      const txt = await leitor.ler(Buffer.from(x.png), x.tipo);
      ultimo[x.mod + '.' + x.id] = txt; vivos[x.mod]?.aoLer?.(x.id, txt);
    } catch (e) { console.error('leitura', x.mod, x.id, e.message); }
  }
  ocupado = false; mandar();
});
ipcMain.on('captura-erro', (_, e) => { ocupado = false; estadoCaptura = e; mandar(); });
let estadoCaptura = '';
ipcMain.on('captura-ok', () => { estadoCaptura = ''; });

async function calibrar(mod, reg) {
  if (calib) return; const d = tela();
  if (!captura) { abrirCaptura(); await new Promise(r => captura.webContents.once('did-finish-load', r)); await new Promise(r => setTimeout(r, 900)); }
  const esconder = [painel, ...Object.values(jan)].filter(j => j && j.isVisible()); esconder.forEach(j => j.hide());
  await new Promise(r => setTimeout(r, 350));
  const foto = await new Promise(r => { ipcMain.once('foto', (_, b) => r(b)); captura.webContents.send('foto'); setTimeout(() => r(null), 5000); });
  const m = MODS.find(x => x.id === mod), R = m.regioes.find(x => x.id === reg);
  const volta = () => { calib = null; painel?.show(); aplicar(); };
  if (!foto) { estadoCaptura = 'Não consegui capturar a tela.'; return volta(); }
  calib = new BrowserWindow({ ...d.bounds, frame: false, skipTaskbar: true, resizable: false, backgroundColor: '#000', webPreferences: pre });
  calib.setAlwaysOnTop(true, 'screen-saver'); calib.setBounds(d.bounds);
  calib.loadFile('ui/calibrar.html');
  calib.webContents.once('did-finish-load', () => calib.webContents.send('calibrar', { foto, nome: `${m.nome}: ${R.nome}`, dica: R.dica, tipo: R.tipo, atual: cfg.mod[mod].regioes[reg] }));
  calib.on('closed', volta);
  calibrar.alvo = [mod, reg];
}
ipcMain.handle('testar', async (_, png, tipo) => leitor.ler(Buffer.from(png), tipo));
ipcMain.on('regiao', (_, r) => { const [m, g] = calibrar.alvo; if (r) { cfg.mod[m].regioes[g] = r; delete ultimo[m + '.' + g]; salvar(); } calib?.close(); });

// ---------- estado e comandos
function pacote() {
  const mods = MODS.map(m => { let e = {}; try { e = cfg.mod[m.id].ligado ? vivos[m.id].estado() : {}; } catch (x) { e = { erro: x.message }; } return { id: m.id, estado: e }; });
  return { aions: aions(), meuPower: cfg.mod.inimigos?.opcoes.meupower, fixo: cfg.fixo, menuAberto, menuLado, ligado: Object.fromEntries(MODS.map(m => [m.id, cfg.mod[m.id].ligado])), naTela: MODS.map(m => ({ id: m.id, nome: m.nome, preso: preso(m), on: cfg.mod[m.id].ligado && (aberto(m) || extras(m).length > 0) })), zoom: Object.fromEntries(paineis().map(m => [m.id, esc(m)])), visivel: cfg.visivel, motor: motor?.situacao(), opacidade: cfg.opacidade, estadoCaptura, mods, lido: ultimo };
}
// Os paineis do OBS nao dependem do que esta ligado no jogo: cada fonte pede o seu.
const paraObs = () => MODS.flatMap(m => {
  const o = cfg.mod[m.id].opcoes, L = m.janelas ? m.janelas({ ...o, itens: (o.itens || []).map(x => ({ ...x, fora: false })) }) : [];
  return [...(m.vazio?.({ ...o, barraFora: false }) ? [] : [{ id: m.id, nome: m.janelas ? m.nome + ' (barra)' : m.nome, tamanho: m.janelas ? [medida(m)[0], medida(m)[1] - 28] : medida(m) }]), ...L.map(x => ({ id: x.id, nome: x.nome, tamanho: x.tamanho }))];
});
function estadoObs(id) {
  let e = {}; try { e = vivos[id].estado(); } catch (x) { e = {}; }
  const base = require('url').pathToFileURL(path.join(app.getPath('userData'), 'imagens')).href + '/';
  return JSON.parse(JSON.stringify({ fundo: cfg.obsFundo, estado: e }, (_, v) => typeof v === 'string' && v.startsWith(base) ? '/imagens/' + v.slice(base.length) : v));
}
ipcMain.handle('obs', () => obs.situacao());
ipcMain.on('obs-marcar', () => { obs.marcar(30); setTimeout(() => obs.mandar(), 30100); });
ipcMain.on('obs-copiar', (_, id) => { const l = obs.situacao().links.find(x => x.id === id); if (l) clipboard.writeText(l.link); });
function mandar() { obs?.mandar(); const p = pacote(); for (const j of [painel, ...Object.values(jan)]) if (j && !j.isDestroyed()) j.webContents.send('estado', p); }
ipcMain.handle('info', () => ({
  mods: MODS.map(m => ({ id: m.id, pasta: m.pasta, nome: m.nome, descricao: m.descricao, usaMotor: !!m.usaMotor, regioes: m.regioes, opcoes: m.opcoes || [], acoes: m.acoes || [] })),
  atualizacao: atu.estado(), cfg, telas: screen.getAllDisplays().map((d, i) => ({ id: String(d.id), nome: `Tela ${i + 1} (${Math.round(d.size.width * d.scaleFactor)}×${Math.round(d.size.height * d.scaleFactor)})` })), telaAtual: String(tela().id), historico: json(HIST(), []), pacote: pacote(),
}));
ipcMain.on('opcao', (_, m, o, v) => { cfg.mod[m].opcoes[o] = v; salvar(); if (MODS.find(x => x.id === m).opcoes.find(x => x.id === o)?.reiniciaMotor) leituras.forEach(l => l.m.reiniciar()); if (MODS.find(x => x.id === m).janelas) acertar(true); mandar(); });
// Texto para mandar a quem cuida do app. Sem nomes, senhas nem dados do trafego.
ipcMain.handle('diagnostico', () => {
  const d = motor.diag(), t = JSON.stringify({ versao: atu.estado().versao, situacao: motor.situacao().texto, windows: require('os').release(), telas: screen.getAllDisplays().map(x => [x.bounds.width, x.bounds.height, x.scaleFactor]), ...d, lido: d.lido ? Math.round((Date.now() - d.lido) / 1000) + ' s' : 'nunca', visivel: cfg.visivel, paineis: Object.entries(jan).filter(([, j]) => j.isVisible()).map(([i, j]) => [i, ...Object.values(j.getBounds())]) }, null, 1);
  clipboard.writeText(t); return t;
});
ipcMain.on('npcap', () => shell.openExternal('https://npcap.com/#download'));
ipcMain.on('ligar', (_, id, v) => { cfg.mod[id].ligado = v; const m = MODS.find(x => x.id === id); if (v) m.reabrir?.(cfg.mod[id].opcoes); salvar(); acertar(true); mandar(); });
ipcMain.on('geral', (_, k, v) => { cfg[k] = v; salvar(); if (k === 'tela' && captura) abrirCaptura(); if (k === 'intervalo') ritmo(); if (k === 'menuJogo') acertar(); if (k === 'obs') v ? obs.ligar() : obs.desligar(); aplicar(); });
ipcMain.on('acao', (_, m, a) => { vivos[m]?.acao?.(a); mandar(); });
ipcMain.on('calibrar', (_, m, r) => calibrar(m, r));
ipcMain.on('apagar-regiao', (_, m, r) => { delete cfg.mod[m].regioes[r]; delete ultimo[m + '.' + r]; salvar(); mandar(); });
ipcMain.on('posicoes', (_, id) => { for (const k in cfg.mod) if (!id || k === id || k.startsWith(id + ':')) Object.assign(cfg.mod[k], { rel: null, tam: 100 }); salvar(); arrumar(); mandar(); });

// O ultimo Power que o jogo informou fica salvo para a proxima vez que o app abrir.
function meuPowerDoJogo(p) { const o = cfg.mod.inimigos?.opcoes; if (p > 0 && o && o.meupower !== p) { o.meupower = p; salvar(); mandar(); } }
function avisar(titulo, corpo) { if (Notification.isSupported()) new Notification({ title: titulo, body: corpo, icon: icone() }).show(); for (const j of Object.values(jan)) j.webContents.send('aviso', titulo, corpo); }
let relogio; function ritmo() { clearInterval(relogio); relogio = setInterval(lerTela, Math.max(.5, cfg.intervalo) * 1000); }
const mudou = {};
const trocar = k => { cfg[k] = !cfg[k]; salvar(); aplicar(); };

app.on('second-instance', abrirPainel);
app.on('window-all-closed', () => {});
ipcMain.handle('catalogo', (_, id) => MODS.find(m => m.id === id)?.catalogo?.());
ipcMain.on('procurar', () => atu.procurar(true));
ipcMain.on('atualizar', () => atu.atualizar());
app.on('before-quit', () => { atu?.deuCerto(); gravar(); leitor.fechar(); leituras.forEach(l => l.m.fechar()); });
app.whenReady().then(() => {
  app.setAppUserModelId('kinho.hud'); carregar();
  session.defaultSession.setDisplayMediaRequestHandler(async (_, cb) => {
    try { const s = await desktopCapturer.getSources({ types: ['screen'] }); cb({ video: s.find(x => x.display_id === String(tela().id)) || s[0] }); } catch { cb({}); }
  });
  const imagem = criarIcones({ pasta: path.join(app.getPath('userData'), 'imagens'), buscar: (u, o) => net.fetch(u, o), aoChegar: () => mandar() });
  // Os modulos que leem o jogo tem um estado por AION; os outros (a agenda de eventos) sao um so.
  const comuns = {}; criarVivos = l => Object.fromEntries(MODS.map(m => [m.id, m.usaMotor ? novoVivo(m, l) : comuns[m.id] ||= novoVivo(m, null)]));
  const novoVivo = (m, l) => m.criar({
    imagem, ativo: () => !l || l === ativo,
    motor: () => (l?.m || motor)?.situacao(), opcoes: () => cfg.mod[m.id].opcoes, meuPower: () => +cfg.mod.inimigos?.opcoes.meupower || null, salvar, refazer: () => { acertar(true); mandar(); }, mudou: () => { if (l && l !== ativo) return; mudou.t ||= setTimeout(() => { mudou.t = 0; obs.mandar(m.id); const p = pacote(); for (const [id, j] of Object.entries(jan)) if (id.split(':')[0] === m.id && !j.isDestroyed()) j.webContents.send('estado', p); }, 40); }, temRegiao: r => !!cfg.mod[m.id].regioes[r], avisar, enviar: x => { if (l && l !== ativo) return; obs.evento(m.id, x); const j = jan[m.id]; if (j && !j.isDestroyed()) j.webContents.send('evento', x); },
    historico: x => { const h = json(HIST(), []); h.unshift({ modulo: m.id, ...x }); fs.writeFileSync(HIST(), JSON.stringify(h.slice(0, 500), null, 1)); painel?.webContents.send('historico', h.slice(0, 500)); },
  });
  obs = criarObs({ versao: json(path.join(__dirname, 'versao.json'), {}).versao || '0', paineis: paraObs, estado: estadoObs, catalogo: () => MODS.find(m => m.id === 'skills').catalogo().icones, imagens: path.join(app.getPath('userData'), 'imagens'), aoMudar: () => { if (painel && !painel.isDestroyed()) painel.webContents.send('obs', obs.situacao()); } });
  if (cfg.obs) obs.ligar();
  atu = atualizacao.criar({
    pasta: path.join(app.getPath('userData'), 'atualizacao'), buscar: (u, o) => net.fetch(u, o),
    aoMudar: s => { if (painel && !painel.isDestroyed()) painel.webContents.send('atualizacao', s); tray?.setToolTip(s.fase === 'disponivel' ? 'Kinho HUD: versão ' + s.nova + ' disponível' : 'Kinho HUD'); },
    antesDeTrocar: () => { gravar(); leituras.forEach(l => l.m.fechar()); obs.desligar(); }, reabrir: () => { app.relaunch(); app.exit(0); },
  });
  setTimeout(() => atu.deuCerto(), 12000); setTimeout(() => atu.procurar(), 3000); setInterval(() => atu.procurar(), 36e5);
  ativo = abrirLeitura(null); motor = ativo.m; vivos = ativo.vivos;
  if (regioesAtivas().length) abrirCaptura(); acertar(); abrirPainel(); ritmo(); setInterval(mandar, 1000); setInterval(porCima, 2000); setInterval(olharMouse, 50);
  tray = new Tray(icone().resize({ width: 16, height: 16 })); tray.setToolTip('Kinho HUD');
  tray.setContextMenu(Menu.buildFromTemplate([{ label: 'Abrir painel', click: abrirPainel }, { label: 'Mostrar / esconder no jogo', click: () => trocar('visivel') }, { label: 'Fixar / soltar todos os painéis', click: () => trocar('fixo') }, { label: 'Voltar painéis para o lugar inicial', click: () => ipcMain.emit('posicoes') }, { type: 'separator' }, { label: 'Fechar o Kinho HUD', click: () => app.quit() }]));
  tray.on('click', abrirPainel);
  globalShortcut.register('Control+Shift+H', () => trocar('visivel'));
  globalShortcut.register('Control+Shift+L', () => trocar('fixo'));
  globalShortcut.register('Control+Shift+A', () => { const f = aions().find(g => g.frente); if (f) usarAion(f.pid); });
  globalShortcut.register('Control+Shift+F9', () => { vivos.contador?.acao('alternar'); mandar(); });
  if (process.env.KH_TESTE) require(process.env.KH_TESTE)({ cfg, jan, painel: () => painel, calib: () => calib, calibrar, pacote, obs, app, leituras, usarAion, aplicar, atu });
});
