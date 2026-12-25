const { numero } = require('../../lib/numeros');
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
  id: 'contador', nome: 'Abismo', descricao: 'Pontos de Abismo e Kinah ganhos desde que você entrou.',
  usaMotor: true, tamanho: [330, 170],
  regioes: [
    { id: 'pa', nome: 'Pontos de Abismo', tipo: 'numero', dica: 'Marque só o número, sem o ícone.' },
    { id: 'kinah', nome: 'Kinah', tipo: 'numero', dica: 'Marque só o número.' },
    { id: 'mapa', nome: 'Nome do mapa (opcional)', tipo: 'texto', dica: 'O texto acima do minimapa. Com ele a contagem começa sozinha quando você entra.' },
  ],
  opcoes: [
    { id: 'auto', nome: 'Começar sozinho ao entrar no Abismo', tipo: 'liga', padrao: true },
    { id: 'mapas', nome: 'Mapas que contam', tipo: 'texto', padrao: 'Reshanta\nAbyss', dica: 'Um por linha. Basta parte do nome.' },
  ],
  acoes: [{ id: 'alternar', nome: 'Começar / parar' }, { id: 'zerar', nome: 'Zerar' }],
  criar(ctx) {
    const m = { pa: new Medidor(), kinah: new Medidor() }; let ini = null, soma = 0, fora = 0, dentro = 0, auto = false, d = null;
    const seg = () => Math.round((soma + (ini ? Date.now() - ini : 0)) / 1000);
    const zerar = () => { m.pa.zerar(); m.kinah.zerar(); soma = 0; if (ini) ini = Date.now(); };
    const guardar = () => { if (seg() > 20) ctx.historico({ quando: new Date().toISOString(), segundos: seg(), pa: m.pa.ganho, kinah: m.kinah.ganho }); };
    const comecar = () => { zerar(); ini = Date.now(); };
    const parar = () => { soma += Date.now() - ini; ini = null; auto = false; guardar(); };
    const direto = k => !!d && d[k] != null;
    return {
      aoMotor(x) { d = x; if (ini) for (const k of ['pa', 'kinah']) m[k].exato(x[k]); },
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
        return { rodando: !!ini, segundos: s, itens: ['pa', 'kinah'].map(k => ({ id: k, nome: k === 'pa' ? 'Pontos de Abismo' : 'Kinah', ganho: m[k].ganho, atual: m[k].atual, hora: h(m[k].ganho), configurado: direto(k) || ctx.temRegiao(k), esperando: !!d && d.conectado && !direto(k) })), motor: ctx.motor() };
      },
    };
  },
  _teste: { Medidor },
};
