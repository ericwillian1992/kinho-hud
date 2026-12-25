// Conta das recargas, cargas e buffs do seu personagem.
// Adaptado do plugin Cooldowns do A2 Tools (https://github.com/taengu/A2Tools-Plugins), GPL-3.0, em 25/12/2026.
// O jogo nao diz a recarga quando voce usa a skill: ela sai do tempo base com a sua reducao de recarga,
// e e corrigida quando o jogo manda quanto falta de verdade.
const D = require('../../dados/skills.json');
const S = new Map(), PROC = new Map(), FAM = new Map();
for (const [cls, c] of Object.entries(D.classes)) { for (const s of c.skills) { S.set(s.g, { ...s, cls }); for (const p of s.proc || []) PROC.set(p, s.g); } for (const b of c.buffs) for (const i of b.ids) if (!FAM.has(i)) FAM.set(i, b.ids[0]); }
const grupo = id => { const v = D.variantes[id]; if (v) return v; const g = id - id % 10000; return S.has(g) ? g : S.has(id) ? id : null; };
const USO = new Map(Object.entries(D.usos).map(([k, v]) => [+k, v]));
class Recargas {
  constructor(mem = {}, salvar = () => {}) {
    this.m = { spec: {}, visto: {}, reducao: null, ...mem }; this.salvar = salvar;
    this.cd = new Map(); this.cargas = new Map(); this.usada = new Map(); this.mexida = new Set(); this.incerta = new Set(); this.amostras = new Map(); this.cedo = new Map(); this.ult = new Map();
    this.buffs = new Map(); this.relogio = null; this.niveis = new Map(); this.classe = null;
  }
  base(g) { const s = S.get(g); return s?.vc?.[this.m.spec[g]] ?? s?.cd ?? 0; }
  temRed() { return typeof this.m.reducao === 'number' && this.m.reducao >= 0 && this.m.reducao < 100; }
  fator() {
    if (this.temRed()) return 1 - this.m.reducao / 100;
    const r = Object.entries(this.m.visto).filter(([g]) => !S.get(+g)?.noCdr).map(([g, ms]) => ms / this.base(+g)).filter(x => x > 0 && x <= 1);
    return r.length ? Math.max(...r) : 1;
  }
  escala(g, ms) { return S.get(g)?.noCdr ? ms : Math.round(ms * this.fator()); }
  recarga(g) { const v = this.m.visto[g], e = this.escala(g, this.base(g)); return v && (!this.temRed() || v >= e * .9) ? v : e; }
  // ---- cargas
  tem(c, t) { return c.trava > t ? 0 : c.max - Math.min(c.max, Math.ceil(Math.max(0, c.cheia - t) / c.cada)); }
  proxima(c, t) { return c.trava > t ? c.trava : c.cheia - (Math.min(c.max, Math.ceil(Math.max(0, c.cheia - t) / c.cada)) - 1) * c.cada; }
  semCarga(g, c, t, ini) { if (this.tem(c, t) > 0) { const a = this.cd.get(g); if (a && a.fim > t) this.cd.set(g, { ...a, fim: t }); } else this.cd.set(g, { ini, fim: this.proxima(c, t) }); }
  usou(id, t) {
    const g = grupo(id), s = g && S.get(g); if (!s || !s.cd || (s.proc && !s.proc.includes(id))) return;
    if (+s.cls >= 11) this.classe = s.cls;
    if (this.m.spec[g] !== id) { const a = this.base(g); this.m.spec[g] = id; if (this.base(g) !== a) { delete this.m.visto[g]; this.amostras.delete(g); this.cedo.delete(g); } this.salvar(); }
    if (!this.base(g)) { this.cd.delete(g); this.usada.set(g, t); return; }
    const ch = s.ch?.[id];
    if (ch) {
      const c = this.cargas.get(g) || { cheia: 0 }; if (c.id !== id) c.doJogo = 0;
      c.id = id; c.max = ch[0]; c.cada = c.doJogo || (g === 18120000 ? ch[1] : this.escala(g, ch[1])); c.inteira = !c.cheia || this.tem(c, t) >= c.max;
      c.cheia = Math.min(Math.max(c.cheia, t) + c.cada, t + c.max * c.cada); c.trava = 0;
      if (ch[2] && this.tem(c, t) === 0) { c.trava = this.proxima(c, t) + c.cada; c.cheia = c.trava + (c.max - 1) * c.cada; }
      this.cargas.set(g, c); this.usada.set(g, t); this.mexida.delete(g); this.incerta.add(g); this.semCarga(g, c, t, t); return;
    }
    this.cargas.delete(g);
    // Usada de novo antes da hora, duas vezes com o mesmo intervalo: a recarga de verdade e essa.
    const antes = this.usada.get(g), devia = this.cd.get(g)?.fim;
    if (antes && devia && t < devia - 1000 && !this.mexida.has(g) && !this.incerta.has(g)) {
      const v = Math.round((t - antes) / 50) * 50;
      if (v >= this.base(g) * .5 && v < this.recarga(g)) { const a = this.cedo.get(g); this.cedo.set(g, v); if (a && Math.abs(v - a) <= Math.max(300, v * .05)) { this.m.visto[g] = Math.max(v, a); this.salvar(); } }
    }
    this.usada.set(g, t); this.mexida.delete(g); this.incerta.delete(g); this.cd.set(g, { ini: t, fim: t + this.recarga(g) });
  }
  nova(id, t) { const a = this.ult.get(id); this.ult.set(id, t); return a === undefined || Math.abs(t - a) >= 400; }
  cortar(id, t) {
    for (const [v, un, gs] of D.cortes[id] || []) for (const g of gs) {
      const c = this.cargas.get(g), cd = this.cd.get(g);
      if (c && c.cheia > t) { const d = un === 'ratio' ? Math.round((this.proxima(c, t) - t) * v / 10000) : v; c.cheia = Math.max(t, c.cheia + d); if (c.trava > t) c.trava = Math.max(t, c.trava + d); this.semCarga(g, c, t, cd && cd.fim > t ? cd.ini : t); }
      else if (!c && cd && cd.fim > t) this.cd.set(g, { ...cd, fim: Math.max(t, cd.fim + (un === 'ratio' ? Math.round((cd.fim - t) * v / 10000) : v)) });
      else continue;
      this.mexida.add(g);
    }
  }
  lancou(x) {
    const t = x.em; this.cortar(x.s, t);
    if (PROC.has(x.s)) { if (this.nova(x.s, t)) this.usou(x.s, t); return; }
    const id = USO.get(x.s) ?? x.s; if (id % 10) return; const g = grupo(id); if (!g || S.get(g).toggle) return;
    if (this.nova(id, t)) this.usou(id, t);
    if (x.cargas != null) this.cargasDoJogo(g, id, x.cargas, x.volta || 0, t);
  }
  cargasDoJogo(g, id, tem, volta, t) {
    const c = this.cargas.get(g); if (!c) return; const n = Math.max(0, Math.min(c.max, tem));
    if (n >= c.max) { c.cheia = t; c.trava = 0; }
    else if (volta > 0) {
      if (c.inteira && n === c.max - 1 && g !== 18120000) c.cada = c.doJogo = volta;
      const p = t + volta, trava = n === 0 && (!!S.get(g).ch?.[id]?.[2] || c.trava > t); c.trava = trava ? p : 0; c.cheia = trava ? p + (c.max - 1) * c.cada : p + (c.max - n - 1) * c.cada;
    } else { c.trava = 0; c.cheia = t + (c.max - n) * c.cada; }
    c.inteira = false; const cd = this.cd.get(g); this.semCarga(g, c, t, cd && cd.fim > t ? cd.ini : t); this.mexida.add(g);
  }
  lista(l, t) {
    const todas = l.length > 1;
    for (const [g, ms] of l) {
      if (!S.has(g)) continue; const a = this.cd.get(g), u = this.usada.get(g), primeira = !this.mexida.has(g), c = this.cargas.get(g);
      if (c) {
        const falta = c.max - this.tem(c, t);
        if (ms) c.cheia = t + ms + Math.max(0, falta - 1) * c.cada; else if (falta) c.cheia = t + (falta - 1) * c.cada;
        if (c.trava > t) c.trava = ms ? c.cheia - (c.max - 1) * c.cada : 0;
        this.semCarga(g, c, t, a && a.fim > t ? a.ini : t); if (!todas) this.mexida.add(g); continue;
      }
      if (!ms) { if (a && a.fim > t) this.cd.set(g, { ...a, fim: t }); if (u) this.incerta.add(g); }
      else {
        const cabe = primeira && u && t + ms <= u + this.base(g) * 1.2, resta = a && a.fim > t ? a.fim - t : 0;
        if (ms > resta + 1000 && !cabe) {
          this.incerta.add(g);
          if (!u || t - u > 1500) { this.usada.set(g, t); this.mexida.add(g); const tot = S.get(g).held ? ms : Math.max(ms, this.recarga(g)); this.cd.set(g, { ini: t + ms - tot, fim: t + ms }); continue; }
        }
        this.cd.set(g, { ini: a && a.fim > t ? a.ini : t + ms - Math.max(ms, this.recarga(g)), fim: t + ms });
      }
      if (!todas) this.mexida.add(g);
      if (!primeira || !ms || !u || this.incerta.has(g) || t - u > 6e5 || (!todas && t - u > 2000)) continue;
      const tot = t - u + ms, b = this.base(g); if (tot < b * .15 || tot > b * 1.2) continue;
      const am = [...(this.amostras.get(g) || []), tot].slice(-5); this.amostras.set(g, am); const v = Math.round(Math.max(...am) / 50) * 50;
      this.cd.set(g, { ini: u, fim: t + ms }); if (this.m.visto[g] !== v) { this.m.visto[g] = v; this.salvar(); }
    }
  }
  buff(b, t, novo) {
    if (novo) this.relogio = b.fim - b.dura - t; if (this.relogio === null) return;
    const fim = b.fim - this.relogio; this.buffs.set(b.i, { a: FAM.get(b.a) ?? b.a, ini: fim - b.dura, fim });
  }
  ler(x) {
    if (x.t === 'cast') this.lancou(x);
    else if (x.t === 'uso') { if (this.nova(x.s, x.em)) this.usou(x.s, x.em); }
    else if (x.t === 'lista') this.lista(x.l, x.em);
    else if (x.t === 'buff') this.buff(x.b, x.em, x.novo);
    else if (x.t === 'tira') { for (const i of x.l) this.buffs.delete(i); }
    else if (x.t === 'todos') { if (this.relogio === null) return; this.buffs.clear(); for (const b of x.l) this.buff(b, x.em, false); }
    else if (x.t === 'reducao') { if (this.m.reducao !== x.v) { this.m.reducao = x.v; this.salvar(); } }
    else if (x.t === 'niveis') { for (const [s, n] of x.l) { const g = grupo(s); if (g) this.niveis.set(g, Math.max(n, this.niveis.get(g) || 0)); } }
  }
  skill(g, t) {
    const cd = this.cd.get(g), c = this.cargas.get(g), r = { ini: cd && cd.fim > t ? cd.ini : 0, fim: cd && cd.fim > t ? cd.fim : 0, nivel: this.niveis.get(g) || 0 };
    if (c) Object.assign(r, { max: c.max, cada: c.cada, cheia: c.cheia, trava: c.trava || 0 }); return r;
  }
  buffAgora(a, t) { let n = 0, m = null; for (const [i, b] of this.buffs) { if (b.fim <= t) { this.buffs.delete(i); continue; } if (b.a === a) { n++; if (!m || b.fim > m.fim) m = b; } } return m ? { ini: m.ini, fim: m.fim, pilhas: n } : { ini: 0, fim: 0, pilhas: 0 }; }
}
module.exports = { Recargas, D, S };
