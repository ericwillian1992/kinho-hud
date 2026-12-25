const { eventos, fuso } = require('../../dados/eventos.json');
const DIA = 1440;
// Minuto da semana no fuso do servidor (domingo 00:00 = 0), com segundos.
function agoraServidor(ms = Date.now()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: fuso, weekday: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms)).map(x => [x.type, x.value]));
  return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday) * DIA + +p.hour * 60 + +p.minute + +p.second / 60;
}
const min = h => { const [a, b] = h.split(':').map(Number); return a * 60 + b; };
function inicios(e, grupo) {
  const dias = e.dias && e.dias.length ? e.dias : [0, 1, 2, 3, 4, 5, 6], extra = e.grupo ? (grupo - 1) * 5 : 0;
  const base = e.minuto !== undefined ? Array.from({ length: 24 }, (_, h) => [h * 60 + e.minuto, e.dura])
    : e.blocos ? e.blocos.map(b => [min(b.hora), b.dura]) : e.horas.map(h => [min(h) + extra, e.dura]);
  return dias.flatMap(d => base.map(([m, dura]) => [d * DIA + m, dura]));
}
function calcular(e, t, grupo) {
  const S = 7 * DIA; let prox = Infinity, ativo = 0;
  for (const [i, dura] of inicios(e, grupo)) {
    const passou = ((t - i) % S + S) % S;
    if (passou < dura) ativo = Math.max(ativo, dura - passou);
    prox = Math.min(prox, S - passou);
  }
  return { falta: Math.round(prox * 60), ativo: Math.round(ativo * 60) };
}
module.exports = {
  id: 'eventos', nome: 'Eventos', descricao: 'Contagem regressiva no horário do servidor da América do Sul.',
  tamanho: [330, 300], regioes: [],
  opcoes: [
    { id: 'grupo', nome: 'Grupo do Cerco', tipo: 'escolha', valores: [1, 2, 3], padrao: 1, dica: 'Os grupos 2 e 3 começam 5 e 10 minutos depois.' },
    { id: 'antes', nome: 'Avisar quantos minutos antes', tipo: 'numero', padrao: 5 },
    { id: 'linhas', nome: 'Eventos visíveis no jogo', tipo: 'numero', padrao: 5 },
    { id: 'avisos', nome: 'Avisar sobre', tipo: 'varios', valores: eventos.map(e => [e.id, e.nome]), padrao: eventos.filter(e => e.aviso).map(e => e.id) },
    { id: 'ocultos', nome: 'Esconder da lista', tipo: 'varios', valores: eventos.map(e => [e.id, e.nome]), padrao: [] },
    { id: 'proprios', nome: 'Meus eventos', tipo: 'texto', padrao: '', dica: 'Um por linha: nome; dias; hora; minutos. Ex.: Raid da legião; seg qua; 20:30; 90' },
  ],
  criar(ctx) {
    const avisados = new Set(), NOMES = { dom: 0, seg: 1, ter: 2, qua: 3, qui: 4, sex: 5, sab: 6 };
    const proprios = txt => String(txt || '').split('\n').map((l, i) => {
      const [nome, dias, hora, dura] = l.split(';').map(s => (s || '').trim());
      if (!nome || !/^([01]?\d|2[0-3]):[0-5]\d$/.test(hora || '')) return null;
      const d = dias.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[\s,]+/).map(x => NOMES[x.slice(0, 3)]).filter(x => x !== undefined);
      return { id: 'meu' + i, nome, dias: d, horas: [hora], dura: +dura || 30, meu: true };
    }).filter(Boolean);
    return {
      estado() {
        const o = ctx.opcoes(), t = agoraServidor();
        const l = [...eventos.filter(e => !o.ocultos.includes(e.id)), ...proprios(o.proprios)].map(e => {
          const c = calcular(e, t, +o.grupo);
          const chave = e.id + Math.round((Date.now() / 1000 + c.falta) / 60);
          if ((e.meu || o.avisos.includes(e.id)) && c.falta <= o.antes * 60 && c.falta > 0 && !avisados.has(chave)) {
            avisados.add(chave); avisados.add(e.id + Math.round((Date.now() / 1000 + c.falta) / 60 + 1)); avisados.add(e.id + Math.round((Date.now() / 1000 + c.falta) / 60 - 1));
            ctx.avisar(e.nome, `Começa em ${Math.max(1, Math.round(c.falta / 60))} min`);
          }
          return { id: e.id, nome: e.nome, ingles: e.ingles, nota: e.nota, ...c };
        }).sort((a, b) => (b.ativo > 0) - (a.ativo > 0) || a.falta - b.falta);
        return { lista: l, linhas: +o.linhas };
      },
    };
  },
  _teste: { calcular, eventos },
};
