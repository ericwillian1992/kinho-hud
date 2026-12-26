const SERVIDOR = require('../../dados/servidores.json');
// A sala da masmorra. Conta como novidade quem entrou, quem marcou pronto e quem pediu para entrar.
const sinais = s => [String(s.chave), ...s.membros.flatMap(m => ['m' + m.nome, m.nome + m.pronto]), ...s.candidatos.map(c => c.nome + c.em)];
// Soma so o que aumenta em cada jogador e marca o tempo so de quem esta na lista.
// Assim, gente de fora batendo no mesmo alvo nao entra no dano nem no tempo.
class Luta {
  constructor() { this.antes = {}; this.zerar(); }
  zerar() { this.j = {}; this.rec = []; this.ini = this.fim = null; }
  // O tempo vai do primeiro ao ultimo golpe, pela hora em que cada golpe aconteceu, e nao pela hora da leitura.
  ler(todos, vale, alvo, agora, pausa) {
    // Guarda a conta de todos: quem entrar na lista no meio conta so dali em diante.
    const g = [], a = this.antes[alvo] || {}, n = this.antes[alvo] = {};
    for (const x of todos) { const d = x.dano - (a[x.id] || 0); n[x.id] = x.dano; if (d > 0 && vale(x)) g.push([x, d, x.ult > agora - 2000 && x.ult <= agora ? x.ult : agora]); } // se diminuiu, um alvo antigo saiu da soma
    if (!g.length) return;
    const pri = Math.min(...g.map(x => x[2])), ult = Math.max(...g.map(x => x[2]));
    if (this.ini === null || pri - this.fim > pausa * 1000) { this.zerar(); this.ini = pri; this.fim = ult; }
    this.fim = Math.max(this.fim, ult);
    for (const [x, d, t] of g) { const k = x.eu ? 'eu' : x.id; this.rec.push([t, k, d]); this.j[k] = { ...x, dano: (this.j[k]?.dano || 0) + d }; }
  }
  // DPS dos ultimos 5 segundos.
  jaja(agora) { this.rec = this.rec.filter(r => agora - r[0] < 5000); const s = Math.min(5000, Math.max(1000, agora - this.ini)) / 1000, o = {}; for (const [, k, d] of this.rec) o[k] = (o[k] || 0) + d / s; return o; }
  // Mortes desta luta e se a pessoa ainda esta no chao. Quem voltou a bater ja levantou.
  mortes(x) { const l = (x.mortes || []).filter(m => m[0] >= this.ini - 1000 && m[0] <= this.fim + 15000), u = l.at(-1); return { mortes: l.length, caido: !!u && !u[1] && !(x.ult > u[0] + 10000) }; }
  viva(agora) { return this.ini !== null && agora - this.fim < 3000; }
  duracao() { return this.ini === null ? 0 : Math.max(1000, this.fim - this.ini); } // para o DPS: nao cai entre um golpe e outro
  relogio(agora) { return this.ini === null ? 0 : (this.viva(agora) ? agora : this.fim) - this.ini; }
}
module.exports = {
  id: 'dps', nome: 'DPS', descricao: 'DPS, dano total e Power, seu e do grupo.', usaMotor: true, tamanho: [500, 250], regioes: [],
  opcoes: [
    { id: 'quem', nome: 'Quem aparece', tipo: 'escolha', valores: [['pt', 'Eu e minha PT'], ['eu', 'Só eu'], ['todos', 'Todos por perto']], padrao: 'pt', dica: 'O jogo manda a lista da PT quando ela muda ou quando você troca de mapa. Abra o app antes disso.' },
    { id: 'sala', nome: 'Mostrar a sala e os candidatos', tipo: 'liga', padrao: true, dica: 'Ao montar grupo para expedição ou transcendência, o painel mostra quem está na sala e quem pediu para entrar. No primeiro golpe, volta para o DPS.' },
    { id: 'modo', nome: 'O que contar', tipo: 'escolha', valores: [['allTargets', 'Todos os alvos'], ['bossTargets', 'Só chefes'], ['lastHitByMe', 'Último alvo que eu bati'], ['trainTargets', 'Boneco de treino']], padrao: 'allTargets', reiniciaMotor: true },
    { id: 'pausa', nome: 'Nova luta depois de quantos segundos sem dano', tipo: 'numero', padrao: 15 },
    { id: 'linhas', nome: 'Jogadores visíveis', tipo: 'numero', padrao: 8 },
  ],
  acoes: [{ id: 'zerar', nome: 'Zerar' }],
  criar(ctx) {
    let quem = null, estava = false, caiu = '', sala = null, vistos = new Set(), salaEm = 0, chefe = null; const L = new Luta();
    const naSala = () => {
      const o = ctx.opcoes(), agora = Date.now(); if (!sala || !o.sala || (L.fim && (salaEm <= L.fim || agora - L.fim < 10000))) return null;
      const c = sala.candidatos, sou = sala.membros.find(x => x.eu) || sala.membros.find(x => x.nome === o.meuNome) || sala.membros.find(x => x.power && x.power === ctx.meuPower());
      if (sou && o.meuNome !== sou.nome) { o.meuNome = sou.nome; ctx.salvar?.(); } // para as vezes em que o jogo ainda nao disse o seu nome
      const f = y => { const x = { ...y, eu: y === sou }; return fim(x); }, fim = x => ({ ...x, power: (x.eu && ctx.meuPower()) || x.power, servidor: SERVIDOR[x.servidor] || '' });
      if (sala.membros.length < 2 && !c.length && !sala.masmorra) return null;
      const m = sala.membros.map(f).sort((a, b) => b.power - a.power);
      return { membros: m, candidatos: c.map(f).sort((a, b) => b.power - a.power), prontos: m.filter(x => x.pronto || x.lider).length, media: m.length ? m.reduce((s, x) => s + x.power, 0) / m.length : 0 };
    };
    return {
      aoMotor(x) {
        sala = x.sala || null; const sn = sala ? sinais(sala) : [], novo = sn.some(k => !vistos.has(k)); if (novo) salaEm = Date.now(); if (novo || sn.length !== vistos.size) ctx.mudou?.(); vistos = new Set(sn);
        const o = ctx.opcoes(), agora = Date.now();
        const vale = j => j.eu || o.quem === 'todos' || (o.quem === 'pt' && j.pt), l = x.luta.jogadores.filter(vale);
        if ((chefe = x.chefe || null, quem !== o.quem)) { quem = o.quem; L.zerar(); }
        L.ler(x.luta.jogadores, vale, x.luta.alvoId || 0, agora, Math.max(3, +o.pausa || 15));
        for (const j of l) { const k = j.eu ? 'eu' : j.id; if (L.j[k]) Object.assign(L.j[k], { nome: j.nome, classe: j.classe, power: j.power, ult: j.ult, mortes: j.mortes }); } // nome que chega depois
        const viva = L.viva(agora); const mt = l.map(j => j.mortes?.length + '.' + !!j.mortes?.at(-1)?.[1]).join(); if (viva || estava || mt !== caiu) ctx.mudou?.(); caiu = mt; estava = viva;
      },
      acao() { L.zerar(); },
      estado() {
        const t = L.duracao(), viva = L.viva(Date.now()), ja = L.jaja(Date.now()), l = Object.values(L.j), tot = l.reduce((s, x) => s + x.dano, 0), o = ctx.opcoes();
        let r = l.map(x => ({ ...x, ...L.mortes(x), dps: Math.round(x.dano / t * 1000), agora: Math.round(ja[x.eu ? 'eu' : x.id] || 0), nome: x.nome && !/^\d+$/.test(x.nome) ? x.nome : x.eu ? 'Você' : x.classe || 'Jogador', power: (x.eu && ctx.meuPower()) || x.power, parte: tot ? x.dano / tot : 0 })).sort((a, b) => b.dano - a.dano).map((x, i) => ({ ...x, lugar: i + 1 }));
        const n = Math.max(1, +o.linhas), eu = r.findIndex(x => x.eu); if (eu >= n) r.splice(n - 1, 0, r.splice(eu, 1)[0]); // voce sempre aparece
        return { sala: naSala(), lista: r.slice(0, n), total: tot, dps: Math.round(tot / t * 1000) || 0, chefe, viva, tempo: Math.floor(L.relogio(Date.now()) / 1000), motor: ctx.motor() };
      },
    };
  },
  _teste: { Luta },
};
