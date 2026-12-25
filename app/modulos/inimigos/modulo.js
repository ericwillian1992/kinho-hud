const { numero } = require('../../lib/numeros');
const CLASSES = { Gladiador: /glad/i, Templário: /templ/i, Assassino: /ass?as/i, Arqueiro: /arqu|rang|patru|cac/i, Feiticeiro: /feit|sorc|mago/i, Espiritualista: /espir|spirit|invoc/i, Clérigo: /cl[eé]r/i, Chanter: /chant|cant/i, Lutador: /lut|brawl/i };
function interpretar(txt) {
  const t = String(txt).replace(/\n/g, ' ');
  const p = t.match(/(?:P\s?C|C\s?P|Power)\W*(\d[\d.,]*)\s?([KkMm])?/i);
  if (!p) return null;
  // O Power aparece sempre com uma casa ("241.5K"). Se o ponto sumiu na leitura, ele volta.
  let n = p[1]; if (/k/i.test(p[2] || '') && /^\d{3,4}$/.test(n)) n = n.slice(0, -1) + '.' + n.slice(-1);
  const power = numero(n + (p[2] || ''));
  if (!power || power < 10000 || power > 1e6) return null;
  const classe = Object.keys(CLASSES).find(c => CLASSES[c].test(t.slice(0, p.index)));
  // O GS vem depois do Power. O "S" costuma ser lido como 5, entao valem os quatro ultimos digitos.
  const g = t.slice(p.index + p[0].length).match(/([1-9])[.,]?(\d{3})(?!\d)/);
  return { classe: classe || 'Inimigo', power, gs: g ? +(g[1] + g[2]) : null };
}
// Fica com o valor mais lido, para um digito errado isolado nao aparecer.
const maisLido = v => { const c = {}; let m = null; for (const x of v) if (x != null) { c[x] = (c[x] || 0) + 1; if (m === null || c[x] >= c[m]) m = x; } return m; };
// "Kale[LUM]" as vezes e lido "KalelLUM]": o colchete volta para o lugar.
const limparNome = t => { const m = String(t).match(/([\p{L}\d]{2,}?)\s?[\[lI|(]([A-Z]{3})[\])]/u) || String(t).match(/([\p{L}\d]{3,})()/u); return m ? m[1] + (m[2] ? `[${m[2]}]` : '') : ''; };
module.exports = {
  id: 'inimigos', nome: 'Inimigos', descricao: 'Classe, Power e GS do inimigo que você selecionou, em uma linha.',
  usaMotor: true, livre: true, inteiro: true, tamanho: [310, 42],
  regioes: [
    { id: 'alvo', nome: 'Classe, Power e GS do alvo', tipo: 'texto', dica: 'A linha "Gladiador PC 241.5K GS 3.293" que aparece ao selecionar alguém.' },
    { id: 'nome', nome: 'Nome do alvo (opcional)', tipo: 'texto', dica: 'O nome acima da barra de vida, no topo.' },
  ],
  opcoes: [
    { id: 'meupower', nome: 'Meu Power', tipo: 'numero', padrao: 219500, dica: 'Atualiza sozinho quando o seu Power muda ou quando você troca de mapa.' },
  ],
  acoes: [{ id: 'limpar', nome: 'Limpar lista' }],
  criar(ctx) {
    let lista = [], alvo = null, visto = 0, cand = '', nome = '', gss = [], meu = null, direto = false, ultimo = '', tela = '';
    const mostra = () => { const t = JSON.stringify(alvo && [alvo.classe, alvo.power, alvo.gs]); if (t !== tela) { tela = t; ctx.mudou?.(); } }; // aparece e some na hora
    const guardar = r => {
      const i = lista.findIndex(x => r.nome && x.nome ? x.nome === r.nome : x.power === r.power && (x.classe === r.classe || x.classe === 'Inimigo' || r.classe === 'Inimigo'));
      if (i >= 0 && r.classe === 'Inimigo') r.classe = lista[i].classe;
      const antigo = i >= 0 ? lista.splice(i, 1)[0] : {};
      lista.unshift({ ...antigo, ...r, nome: r.nome || antigo.nome || '', ultimo: Date.now() }); lista = lista.slice(0, 50);
    };
    return {
      aoMotor(d) {
        if (d.eu.power) meu = d.eu.power;
        direto = d.conectado || !!d.alvo; if (!direto) return;
        const a = d.alvo && d.alvo.lado !== 'ally' ? d.alvo : null;
        alvo = a; mostra(); if (!a) { ultimo = ''; return; }
        const ch = [a.nome, a.power, a.gs].join(); if (ch !== ultimo && a.power) { ultimo = ch; guardar({ nome: a.nome || '', classe: a.classe, power: a.power, gs: a.gs }); }
      },
      aoLer(id, txt) {
        if (direto) return; // o motor ja da o valor exato
        if (id === 'nome') { nome = limparNome(txt); return; }
        const r = interpretar(txt); if (!r) return;
        const ch = r.power; if (ch !== cand) { cand = ch; gss = [r.gs]; return; } // so vale lido duas vezes seguidas
        gss.push(r.gs); if (gss.length > 15) gss.shift(); r.gs = maisLido(gss);
        visto = Date.now(); alvo = { ...r, nome };
        guardar({ ...r, nome }); alvo.classe = lista[0].classe;
      },
      acao(a) { if (a === 'limpar') { lista = []; alvo = null; } },
      estado() {
        const o = ctx.opcoes(), eu = meu || +o.meupower;
        return { eu, alvo: direto || Date.now() - visto < 6000 ? alvo : null, lista: lista.slice(0, 12), configurado: direto || ctx.temRegiao('alvo'), motor: ctx.motor() };
      },
    };
  },
  _teste: { interpretar, maisLido, limparNome },
};
