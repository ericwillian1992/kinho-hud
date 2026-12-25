const taxa = x => (x.costas + x.frente ? x.costas / (x.costas + x.frente) : null);
class Luta {
  constructor() { this.costas = this.frente = this.dano = this.danoCostas = this.danoLado = this.criticos = this.golpes = 0; this.hab = {}; this.ultimos = []; this.ini = this.fim = Date.now(); this.pvp = false; }
  golpe(g) {
    this.fim = Date.now(); if (g.jogador) this.pvp = true; this.dano += g.dano;
    if (g.tempo || g.errou || !(g.costas || g.frente)) return; // sem lado, nao entra na taxa
    const h = this.hab[g.nome || 'Outra'] ??= { nome: g.nome || 'Outra', costas: 0, frente: 0, dano: 0 }, k = g.costas ? 'costas' : 'frente';
    this[k]++; h[k]++; h.dano += g.dano; this.danoLado += g.dano; this.golpes++; if (g.critico) this.criticos++; if (g.costas) this.danoCostas += g.dano;
    this.ultimos.push(g.costas ? 1 : 0); if (this.ultimos.length > 16) this.ultimos.shift();
  }
}
module.exports = {
  id: 'costas', nome: 'Costas', descricao: 'Quantos dos seus golpes pegaram pelas costas, no total e em cada habilidade.', usaMotor: true, tamanho: [330, 250], regioes: [],
  opcoes: [
    { id: 'pausa', nome: 'Nova luta depois de quantos segundos sem bater', tipo: 'numero', padrao: 15 },
    { id: 'linhas', nome: 'Habilidades visíveis', tipo: 'numero', padrao: 5 },
    { id: 'so', nome: 'Contar golpes em', tipo: 'escolha', valores: [['todos', 'Jogadores e monstros'], ['pvp', 'Só jogadores']], padrao: 'todos' },
  ],
  acoes: [{ id: 'zerar', nome: 'Zerar' }],
  criar(ctx) {
    let L = null;
    const guardar = () => { if (L && L.golpes >= 5 && !L.salva) { L.salva = true; ctx.historico({ quando: new Date(L.fim).toISOString(), segundos: Math.round((L.fim - L.ini) / 1000), pvp: L.pvp, golpes: L.golpes, costas: taxa(L), dano: L.dano, hab: Object.values(L.hab).sort((a, b) => b.dano - a.dano).slice(0, 8) }); } };
    return {
      aoGolpes(l) {
        const o = ctx.opcoes(); l = l.filter(g => o.so === 'todos' || g.jogador); if (!l.length) return;
        if (!L || Date.now() - L.fim > Math.max(3, o.pausa) * 1000) { guardar(); L = new Luta(); }
        l.forEach(g => L.golpe(g));
      },
      acao() { guardar(); L = null; },
      estado() {
        if (!L) return { motor: ctx.motor() };
        if (Date.now() - L.fim > Math.max(3, ctx.opcoes().pausa) * 1000) guardar();
        return { motor: ctx.motor(), taxa: taxa(L), golpes: L.golpes, dano: L.dano, parteDano: L.danoLado ? L.danoCostas / L.danoLado : 0, ultimos: L.ultimos, hab: Object.values(L.hab).map(h => ({ ...h, taxa: taxa(h) })).sort((a, b) => b.dano - a.dano).slice(0, +ctx.opcoes().linhas) };
      },
    };
  },
  _teste: { Luta, taxa },
};
