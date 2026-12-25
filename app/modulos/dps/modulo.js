// Soma so o que aumenta em cada jogador e marca o tempo so de quem esta na lista.
// Assim, gente de fora batendo no mesmo alvo nao entra no dano nem no tempo.
class Luta {
  constructor() { this.antes = {}; this.zerar(); }
  zerar() { this.j = {}; this.rec = []; this.ini = this.fim = null; }
  ler(todos, vale, alvo, agora, passo, pausa) {
    // Guarda a conta de todos: quem entrar na lista no meio conta so dali em diante.
    const g = [], a = this.antes[alvo] || {}, n = this.antes[alvo] = {};
    for (const x of todos) { const d = x.dano - (a[x.id] || 0); n[x.id] = x.dano; if (d > 0 && vale(x)) g.push([x, d]); } // se diminuiu, um alvo antigo saiu da soma
    if (!g.length) return;
    if (this.ini === null || agora - this.fim > pausa * 1000) { this.zerar(); this.ini = agora - passo; }
    this.fim = agora; for (const [x, d] of g) this.rec.push([agora, x.eu ? 'eu' : x.id, d]);
    for (const [x, d] of g) { const k = x.eu ? 'eu' : x.id; this.j[k] = { ...x, dano: (this.j[k]?.dano || 0) + d }; }
  }
  // DPS dos ultimos 5 segundos.
  jaja(agora) { this.rec = this.rec.filter(r => agora - r[0] < 5000); const s = Math.min(5000, Math.max(1000, agora - this.ini)) / 1000, o = {}; for (const [, k, d] of this.rec) o[k] = (o[k] || 0) + d / s; return o; }
  tempo(agora) { return this.ini === null ? 0 : Math.max(1000, (agora - this.fim < 2500 ? agora : this.fim) - this.ini); }
}
module.exports = {
  id: 'dps', nome: 'DPS', descricao: 'DPS, dano total e Power, seu e do grupo.', usaMotor: true, tamanho: [470, 250], regioes: [],
  opcoes: [
    { id: 'quem', nome: 'Quem aparece', tipo: 'escolha', valores: [['pt', 'Eu e minha PT'], ['eu', 'Só eu'], ['todos', 'Todos por perto']], padrao: 'pt', dica: 'O jogo manda a lista da PT quando ela muda ou quando você troca de mapa. Abra o app antes disso.' },
    { id: 'modo', nome: 'O que contar', tipo: 'escolha', valores: [['allTargets', 'Todos os alvos'], ['bossTargets', 'Só chefes'], ['lastHitByMe', 'Último alvo que eu bati'], ['trainTargets', 'Boneco de treino']], padrao: 'allTargets', reiniciaMotor: true },
    { id: 'pausa', nome: 'Nova luta depois de quantos segundos sem dano', tipo: 'numero', padrao: 15 },
    { id: 'linhas', nome: 'Jogadores visíveis', tipo: 'numero', padrao: 8 },
  ],
  acoes: [{ id: 'zerar', nome: 'Zerar' }],
  criar(ctx) {
    let quem = null, visto = 0, chefe = null; const L = new Luta();
    return {
      aoMotor(x) {
        const o = ctx.opcoes(), agora = Date.now();
        const vale = j => j.eu || o.quem === 'todos' || (o.quem === 'pt' && j.pt), l = x.luta.jogadores.filter(vale);
        if ((chefe = x.chefe || null, quem !== o.quem)) { quem = o.quem; L.zerar(); }
        L.ler(x.luta.jogadores, vale, x.luta.alvoId || 0, agora, visto ? Math.min(1500, agora - visto) : 500, Math.max(3, +o.pausa || 15)); visto = agora;
        for (const j of l) { const k = j.eu ? 'eu' : j.id; if (L.j[k]) Object.assign(L.j[k], { nome: j.nome, classe: j.classe, power: j.power }); } // nome que chega depois
      },
      acao() { L.zerar(); },
      estado() {
        const t = L.tempo(Date.now()), ja = L.jaja(Date.now()), l = Object.values(L.j), tot = l.reduce((s, x) => s + x.dano, 0), o = ctx.opcoes();
        let r = l.map(x => ({ ...x, dps: Math.round(x.dano / t * 1000), agora: Math.round(ja[x.eu ? 'eu' : x.id] || 0), nome: x.nome && !/^\d+$/.test(x.nome) ? x.nome : x.eu ? 'Você' : x.classe || 'Jogador', power: (x.eu && ctx.meuPower()) || x.power, parte: tot ? x.dano / tot : 0 })).sort((a, b) => b.dano - a.dano).map((x, i) => ({ ...x, lugar: i + 1 }));
        const n = Math.max(1, +o.linhas), eu = r.findIndex(x => x.eu); if (eu >= n) r.splice(n - 1, 0, r.splice(eu, 1)[0]); // voce sempre aparece
        return { lista: r.slice(0, n), total: tot, dps: Math.round(tot / t * 1000) || 0, chefe, tempo: Math.round(t / 1000), motor: ctx.motor() };
      },
    };
  },
  _teste: { Luta },
};
