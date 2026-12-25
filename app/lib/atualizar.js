// Atualizacao com um clique: compara a versao publicada no GitHub, baixa so o que mudou, confere cada arquivo e troca.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const APP = path.join(__dirname, '..');
const ENDERECO = process.env.KH_ATUALIZA || 'https://raw.githubusercontent.com/ericwillian1992/kinho-hud/main/';
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const ler = (f, d = null) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const maior = (a, b) => { const p = v => String(v).split('.').map(Number), x = p(a), y = p(b); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
const seguro = c => typeof c === 'string' && /^[\w .()-]+(\/[\w .()-]+)*$/.test(c) && !c.split('/').some(p => /^\.+$/.test(p)) && !c.startsWith('node_modules/');
const espera = ms => new Promise(r => setTimeout(r, ms));
async function insistir(f) { for (let i = 0; ; i++) { try { return f(); } catch (e) { if (i > 9 || !['EBUSY', 'EPERM', 'EACCES'].includes(e.code)) throw e; await espera(400); } } }
function copiar(de, para) { fs.mkdirSync(path.dirname(para), { recursive: true }); fs.copyFileSync(de, para); }
// Volta os arquivos guardados antes da troca. Usado pelo inicio.js se a versao nova nao abrir.
function desfazer(pasta) {
  const p = ler(path.join(pasta, 'plano.json')); if (!p) return false;
  for (const c of p.trocados) copiar(path.join(pasta, 'anterior', c), path.join(APP, c));
  for (const c of p.novos) fs.rmSync(path.join(APP, c), { force: true });
  fs.rmSync(path.join(pasta, 'plano.json'), { force: true }); return true;
}
function criar({ pasta, buscar, aoMudar, antesDeTrocar, reabrir }) {
  const local = ler(path.join(APP, 'versao.json'), { versao: '0', arquivos: {} });
  let s = { versao: local.versao, fase: 'parado', texto: '' }, nova = null;
  const muda = x => { s = { ...s, ...x }; aoMudar(s); };
  const pegar = async c => { const r = await buscar(ENDERECO + c.split('/').map(encodeURIComponent).join('/') + '?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) throw Object.assign(new Error('HTTP ' + r.status), { http: r.status }); return Buffer.from(await r.arrayBuffer()); };
  async function procurar(aMao) {
    if (['procurando', 'baixando', 'trocando'].includes(s.fase)) return;
    const antes = s; if (aMao) muda({ fase: 'procurando', texto: 'Procurando.' });
    try {
      const v = JSON.parse(await pegar('versao.json'));
      if (!/^\d+\.\d+\.\d+$/.test(v.versao) || !Object.keys(v.arquivos).every(seguro)) throw new Error('lista invalida');
      if (maior(v.versao, local.versao)) { nova = v; muda({ fase: 'disponivel', nova: v.versao, novidades: (v.novidades || []).map(String), texto: '' }); }
      else muda({ fase: 'parado', texto: aMao ? 'Você já está na versão mais nova.' : s.texto });
    } catch (e) { aMao ? muda({ ...antes, texto: e.http === 404 ? 'Ainda não há versão publicada.' : 'Não consegui procurar agora. Confira a internet e tente de novo.' }) : 0; }
  }
  async function atualizar() {
    if (s.fase !== 'disponivel') return; const v = nova, volta = t => muda({ fase: 'disponivel', texto: t });
    muda({ fase: 'baixando', feito: 0, texto: 'Baixando.' }); const vir = path.join(pasta, 'nova');
    const falta = Object.entries(v.arquivos).filter(([c, h]) => { let b; try { b = fs.readFileSync(path.join(APP, c)); } catch { return true; } return local.arquivos[c] !== h && sha(b) !== h; });
    try {
      fs.rmSync(vir, { recursive: true, force: true }); fs.mkdirSync(vir, { recursive: true });
      for (let i = 0; i < falta.length; i++) {
        const [c, h] = falta[i], b = await pegar('app/' + c); if (sha(b) !== h) throw Object.assign(new Error(c), { trocado: true });
        fs.mkdirSync(path.dirname(path.join(vir, c)), { recursive: true }); fs.writeFileSync(path.join(vir, c), b); muda({ feito: (i + 1) / falta.length });
      }
      fs.writeFileSync(path.join(vir, 'versao.json'), JSON.stringify(v));
    } catch (e) { return volta(e.trocado ? 'O GitHub ainda está publicando essa versão. Tente de novo em 5 minutos.' : e.code === 'ENOSPC' ? 'Falta espaço no disco.' : 'O download parou no meio. Nada foi mudado; tente de novo.'); }
    muda({ fase: 'trocando', texto: 'Trocando os arquivos. O app vai reabrir.' }); antesDeTrocar();
    try {
      await espera(700); const ant = path.join(pasta, 'anterior'); fs.rmSync(ant, { recursive: true, force: true });
      const entram = [...falta.map(x => x[0]), 'versao.json'], saem = Object.keys(local.arquivos).filter(c => seguro(c) && !(c in v.arquivos)), existe = c => fs.existsSync(path.join(APP, c));
      const trocados = [...entram, ...saem].filter(existe), novos = entram.filter(c => !existe(c));
      for (const c of trocados) copiar(path.join(APP, c), path.join(ant, c));
      fs.writeFileSync(path.join(pasta, 'plano.json'), JSON.stringify({ de: local.versao, para: v.versao, trocados, novos, tentativas: 0 }));
      for (const c of entram) await insistir(() => copiar(path.join(vir, c), path.join(APP, c)));
      for (const c of saem) await insistir(() => fs.rmSync(path.join(APP, c), { force: true }));
    } catch (e) { try { desfazer(pasta); } catch {} fs.writeFileSync(path.join(pasta, 'falhou.json'), JSON.stringify({ para: v.versao, motivo: ['EPERM', 'EACCES', 'EBUSY'].includes(e.code) ? 'O Windows não deixou trocar os arquivos. Deixe a pasta do Kinho HUD em Documentos, fora de Arquivos de Programas.' : 'A troca falhou e a versão anterior foi mantida.' })); }
    reabrir();
  }
  const deuCerto = () => fs.rmSync(path.join(pasta, 'plano.json'), { force: true });
  if (ler(path.join(pasta, 'plano.json'))?.para === local.versao) s.texto = 'Atualização instalada.';
  const f = ler(path.join(pasta, 'falhou.json')); if (f) { s.texto = f.motivo; fs.rmSync(path.join(pasta, 'falhou.json'), { force: true }); }
  return { procurar, atualizar, deuCerto, estado: () => s };
}
module.exports = { criar, desfazer, ler, maior, seguro, sha };
