const { numero } = require('../../lib/numeros');
const ITENS = require('../../dados/itens.json'); // id: [raridade 0 a 4, nome, 1 se for de refino]. Tabelas do A2 Tools, GPL-3.0.
const KINAH = [930100001, 930100031]; // vinculado e comum: o jogo guarda os dois separados
// Desenho de cada tipo de item, pelo comeco do numero dele.
const tipoDe = i => { const p = String(i); return ITENS[i]?.[2] ? 'pedra' : /^(10|11[0-4])/.test(p) ? 'arma' : /^115/.test(p) ? 'escudo' : /^2/.test(p) ? 'armadura' : /^3/.test(p) ? 'joia' : /^6/.test(p) ? 'material' : /Ba[úu]/.test(ITENS[i]?.[1] || '') ? 'bau' : 'outro'; };
// O que entrou na mochila durante a contagem.
class Saque {
  constructor() { this.pecas = new Set(); this.zerar(); }
  zerar() { this.kinah = 0; this.abates = 0; this.d = new Map(); this.r = new Map(); this.o = new Map(); this.mais = new Set(); this.ultimo = null; this.viu = false; }
  ler(s, conta) {
    const cai = new Map(); for (const [i, n, dono] of s.cai || []) if (dono === 'you' || !cai.has(i)) cai.set(i, n); this.cai = [...(this.cai || []).filter(x => Date.now() - x[0] < 8000), ...[...cai].map(x => [Date.now(), ...x])];
    if (conta) this.abates += s.abates || 0;
    for (const b of s.bolsa || []) {
      const moeda = KINAH.includes(b.item), I = ITENS[b.item], peca = /^[1-3]/.test(b.item); if (moeda) this.viu = true;
      if (b.lugar === 15 || b.lugar === 2 || !b.para) continue; // armazem
      let n;
      if (peca) { n = b.novo && !this.pecas.has(b.i) ? 1 : 0; this.pecas.add(b.i); }
      else if (b.de != null) n = b.para - b.de;
      else if (moeda) n = b.lista ? b.para : 0; // sem saber quanto havia, a primeira leitura so marca o comeco
      else { n = b.novo || b.lista ? b.para : this.cai.findLast(x => x[1] === b.item)?.[2]; if (!n) { n = 1; if (conta) this.mais.add(b.item); } } // caiu, mas nao da para saber quantos: aparece como 1+
      if (!conta || n <= 0) continue;
      if (moeda) { this.kinah += n; continue; }
      if (!I || /^9/.test(b.item) && !I[2]) continue;
      const M = I[2] ? this.r : I[0] >= 3 ? this.d : this.o, t = (M.get(b.item) || 0) + n; M.delete(b.item); M.set(b.item, t); this.ultimo = { id: b.item, n };
    }
  }
  lista(M) { return [...M].map(([id, n]) => ({ id, n, mais: this.mais.has(id), nome: ITENS[id][1], cor: ITENS[id][0], tipo: tipoDe(id) })); } // na ordem em que cairam
}
// So aceita um valor depois de ler igual duas vezes, para um erro de leitura nao virar ganho.
class Medidor {
  constructor() { this.zerar(); }
  zerar() { this.inicio = null; this.atual = null; this.ganho = 0; this.candidato = null; }
  exato(v) { // valor direto do jogo, sem erro de leitura
    if (v == null) return;
    if (this.atual === null) { this.inicio = this.atual = v; return; }
    if (v > this.atual) this.ganho += v - this.atual;
    this.atual = v;
  }
  ler(v) {
    if (v === null) return;
    if (v !== this.candidato) { this.candidato = v; return; }
    if (this.atual === null) { this.inicio = this.atual = v; return; }
    // Um digito a mais na frente (3.966 virando 13.966) e erro de leitura, nao ganho.
    const a = String(this.atual), n = String(v);
    if (n.length === a.length + 1 && n.slice(1) === a) return;
    if (v > this.atual) this.ganho += v - this.atual; // gastar nao diminui o que voce farmou
    this.atual = v;
  }
}
module.exports = {
  id: 'contador', nome: 'Abismo', descricao: 'Kinah, Pontos de Abismo, itens dourados e de refino que caíram desde que você começou.',
  usaMotor: true, tamanho: [400, 230],
  regioes: [
    { id: 'pa', nome: 'Pontos de Abismo', tipo: 'numero', dica: 'Marque só o número, sem o ícone.' },
    { id: 'kinah', nome: 'Kinah', tipo: 'numero', dica: 'Marque só o número.' },
    { id: 'mapa', nome: 'Nome do mapa (opcional)', tipo: 'texto', dica: 'O texto acima do minimapa. Com ele a contagem começa sozinha quando você entra.' },
  ],
  opcoes: [
    { id: 'auto', nome: 'Começar sozinho ao entrar no Abismo', tipo: 'liga', padrao: true },
    { id: 'outros', nome: 'Mostrar também os itens que não são dourados', tipo: 'liga', padrao: true },
    { id: 'mapas', nome: 'Mapas que contam', tipo: 'texto', padrao: 'Reshanta\nAbyss', dica: 'Um por linha. Basta parte do nome.' },
  ],
  acoes: [{ id: 'alternar', nome: 'Começar / parar' }, { id: 'zerar', nome: 'Zerar' }],
  criar(ctx) {
    const m = { pa: new Medidor(), kinah: new Medidor() }, S = new Saque(), kin = () => Math.max(S.kinah, m.kinah.ganho); let ini = null, soma = 0, fora = 0, dentro = 0, auto = false, d = null;
    const foto = M => S.lista(M).reverse().map(x => ({ ...x, img: ctx.imagem?.(x.id) || null })); // o mais novo primeiro
    const seg = () => Math.round((soma + (ini ? Date.now() - ini : 0)) / 1000);
    const zerar = () => { m.pa.zerar(); m.kinah.zerar(); S.zerar(); soma = 0; if (ini) ini = Date.now(); };
    const guardar = () => { if (seg() > 20) ctx.historico({ quando: new Date().toISOString(), segundos: seg(), pa: m.pa.ganho, kinah: kin(), abates: S.abates, dourados: S.lista(S.d).map(x => ({ nome: x.nome, n: x.n })), refino: S.lista(S.r).map(x => ({ nome: x.nome, n: x.n })) }); };
    const comecar = () => { zerar(); ini = Date.now(); };
    const parar = () => { soma += Date.now() - ini; ini = null; auto = false; guardar(); };
    const direto = k => !!d && d[k] != null;
    return {
      aoMotor(x) { d = x; if (ini) for (const k of ['pa', 'kinah']) m[k].exato(x[k]); },
      aoSaque(s) { S.ler(s, !!ini); if (ini) ctx.mudou?.(); },
      aoLer(id, txt) {
        if (id === 'mapa') {
          const o = ctx.opcoes(); if (!o.auto) return;
          const bate = String(o.mapas).split('\n').map(s => s.trim().toLowerCase()).filter(Boolean).some(s => txt.toLowerCase().includes(s));
          dentro = bate ? dentro + 1 : 0; fora = bate ? 0 : fora + 1;
          if (!ini && dentro === 2) { comecar(); auto = true; }
          if (ini && auto && fora >= 15) parar();
          return;
        }
        if (ini && !direto(id)) m[id].ler(numero(txt));
      },
      acao(a) { if (a === 'alternar') ini ? parar() : comecar(); if (a === 'zerar') zerar(); },
      estado() {
        const s = seg(), h = v => s > 60 ? Math.round(v / s * 3600) : null;
        return { rodando: !!ini, segundos: s, itens: ['pa', 'kinah'].map(k => ({ id: k, nome: k === 'pa' ? 'Pontos de Abismo' : 'Kinah', ganho: k === 'pa' ? m.pa.ganho : kin(), atual: m[k].atual, hora: h(k === 'pa' ? m.pa.ganho : kin()), configurado: direto(k) || (k === 'kinah' && S.viu) || ctx.temRegiao(k), esperando: !!d && d.conectado && !direto(k) })), abates: S.abates, abatesHora: h(S.abates), dourados: foto(S.d), refino: foto(S.r), outros: ctx.opcoes().outros === false ? null : foto(S.o), kinahImg: ctx.imagem?.(930100001), douradosHora: s > 60 ? [...S.d.values()].reduce((a, b) => a + b, 0) / s * 3600 : null, ultimo: S.ultimo && { ...S.ultimo, nome: ITENS[S.ultimo.id][1], cor: ITENS[S.ultimo.id][0] }, motor: ctx.motor() };
      },
    };
  },
  _teste: { Medidor, Saque },
};
