const { Recargas, D, S } = require('./recargas');
const NOMES = { 11: 'Gladiador', 12: 'Templário', 13: 'Assassino', 14: 'Arqueiro', 15: 'Feiticeiro', 16: 'Espiritualista', 17: 'Clérigo', 18: 'Chanter', 19: 'Lutador' };
// Chave de cada item: s<grupo da skill> ou b<buff>.
function item(k) {
  const n = +k.slice(1);
  if (k[0] === 's') { const s = S.get(n); return s && { k, tipo: 'skill', nome: s.nome, icone: s.icone, classe: s.cls }; }
  for (const [cls, c] of Object.entries(D.classes)) { const b = c.buffs.find(x => x.ids[0] === n); if (b) return { k, tipo: 'buff', nome: b.nome, icone: b.icone, classe: cls, max: b.max }; }
}
const daClasse = o => (o.itens || []).map(x => { const i = item(x.k); return i && i.classe === String(o.classe) ? { ...i, onde: x.onde, fora: x.fora } : null; }).filter(Boolean);
const naBarra = o => daClasse(o).filter(x => x.onde === 'barra');
module.exports = {
  id: 'skills', nome: 'Skills', descricao: 'Recarga das suas skills e tempo dos seus buffs, onde você quiser na tela.', usaMotor: true, livre: true, regioes: [],
  tamanho: o => { const n = Math.max(1, naBarra(o).length), c = Math.min(n, Math.max(1, +o.colunas || 1)); return [Math.max(120, c * 50 + 18), 34 + Math.ceil(n / c) * 50 + 14]; },
  vazio: o => !!o.barraFora || !naBarra(o).length,
  fechar: (o, id) => { if (id === 'skills') o.barraFora = true; else { const x = o.itens.find(i => 'skills:' + i.k === id); if (x) x.fora = true; } },
  reabrir: o => { o.barraFora = false; for (const x of o.itens || []) delete x.fora; },
  inicio: (g, w) => [g.x + g.width * .5 - w / 2, g.y + g.height * .7],
  // Cada item "sozinho" ganha a propria janelinha.
  janelas: o => daClasse(o).filter(x => x.onde === 'solta' && !x.fora).slice(0, 12).map((x, i) => ({ id: 'skills:' + x.k, nome: x.nome, livre: true, inteiro: true, tamanho: x.tipo === 'buff' ? [250, 70] : [66, 66], inicio: g => [g.x + g.width * .36 + (x.tipo === 'buff' ? i % 3 * 260 : i * 72), g.y + g.height * (x.tipo === 'buff' ? .56 : .63)] })),
  opcoes: [
    { id: 'classe', nome: 'Sua classe', tipo: 'escolha', valores: Object.entries(NOMES), padrao: '13', dica: 'Muda sozinha quando você troca de personagem e bate em alguma coisa.' },
    { id: 'quando', nome: 'Mostrar a skill', tipo: 'escolha', valores: [['sempre', 'Sempre, apagada na recarga'], ['recarga', 'Só durante a recarga'], ['pronta', 'Só quando está pronta']], padrao: 'sempre' },
    { id: 'colunas', nome: 'Ícones por linha na barra', tipo: 'numero', padrao: 6, dica: 'Use 1 para uma coluna em pé.' },
    { id: 'nivel', nome: 'Mostrar o nível da skill', tipo: 'liga', padrao: true, dica: 'O jogo informa os níveis quando você entra ou troca de mapa.' },
    { id: 'itens', nome: 'Skills e buffs', tipo: 'skills', padrao: ['s13350000', 's13130000', 's13300000', 's13260000'].map(k => ({ k, onde: 'barra' })).concat({ k: 'b130000021', onde: 'solta' }) },
  ],
  acoes: [],
  catalogo: () => ({ classes: Object.fromEntries(Object.entries(D.classes).map(([c, v]) => [c, [...v.skills.filter(s => s.ver).map(s => ({ k: 's' + s.g, nome: s.nome, icone: s.icone, tipo: 'skill' })), ...v.buffs.map(b => ({ k: 'b' + b.ids[0], nome: b.nome, icone: b.icone, tipo: 'buff' }))]])), icones: require('../../dados/icones-skills.json') }),
  criar(ctx) {
    const o0 = ctx.opcoes(), fundo = () => ctx.ativo?.() === false, R = new Recargas(o0._mem && structuredClone(o0._mem), () => { if (fundo()) return; ctx.opcoes()._mem = R.m; ctx.salvar(); });
    let vista = null; const vestir = () => { if (vista && String(ctx.opcoes().classe) !== vista) { ctx.opcoes().classe = vista; ctx.salvar(); ctx.refazer?.(); } };
    return {
      // Trocou de personagem: a lista passa para a classe dele.
      aoMotor(x) { const e = x.luta.jogadores.find(j => j.eu), c = e && Object.keys(NOMES).find(k => NOMES[k] === e.classe); if (!c || c === vista) return; vista = c; if (!fundo()) vestir(); },
      aoUsar() { ctx.opcoes()._mem = R.m; vestir(); }, // os paineis passaram para este personagem
      aoRec(l) { for (const x of l) R.ler(x); ctx.mudou(); },
      estado() {
        const o = ctx.opcoes(), t = Date.now();
        return { quando: o.quando, nivel: o.nivel, colunas: Math.max(1, +o.colunas || 1), motor: ctx.motor(), itens: daClasse(o).map(x => ({ ...x, ...(x.tipo === 'skill' ? R.skill(+x.k.slice(1), t) : R.buffAgora(+x.k.slice(1), t)) })) };
      },
    };
  },
  _teste: { Recargas, daClasse },
};
