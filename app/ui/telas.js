// Como cada modulo aparece no jogo. Um modulo novo acrescenta uma funcao aqui.
const fmt = new Intl.NumberFormat('pt-BR'), esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const curto = v => v == null ? '–' : v >= 1e9 ? (v / 1e9).toFixed(2).replace('.', ',') + ' B' : v >= 1e6 ? (v / 1e6).toFixed(2).replace('.', ',') + ' M' : v >= 1e4 ? (v / 1e3).toFixed(1).replace('.', ',') + 'k' : fmt.format(v);
const tempo = s => { s = Math.max(0, s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), q = n => String(n).padStart(2, '0'); return h >= 24 ? `${Math.floor(h / 24)}d ${h % 24}h` : h ? `${h}:${q(m)}:${q(s % 60)}` : `${q(m)}:${q(s % 60)}`; };
const marcar = t => `<div class="vazio">${t}</div>`;
// Arquivo do simbolo e cor de cada classe.
const CLASSE = { Gladiador: ['gladiador', '#5fc4e8'], Templário: ['templario', '#6f8fe8'], Assassino: ['assassino', '#6fce6a'], Arqueiro: ['arqueiro', '#3fbf86'], Feiticeiro: ['feiticeiro', '#8c5be8'], Espiritualista: ['espiritualista', '#d34fd0'], Clérigo: ['clerigo', '#e3c04f'], Chanter: ['chanter', '#f08a2c'], Lutador: ['lutador', '#d8344e'] };
const TELAS = {
  eventos: e => ({ html: e.lista.slice(0, e.linhas).map(x => `<div class="l"><span>${esc(x.nome)}</span>${x.ativo ? `<span class="n g">aberto ${tempo(x.ativo)}</span>` : `<span class="n ${x.falta < 600 ? 'o' : ''}">${tempo(x.falta)}</span>`}</div>`).join('') }),
  contador: e => ({
    info: e.rodando ? tempo(e.segundos) : e.segundos ? tempo(e.segundos) + ', parado' : 'parado',
    html: e.itens.map(i => `<div class="l"><span>${i.nome}</span>${i.configurado ? `<span class="f">${i.hora ? curto(i.hora) + '/h' : ''}</span><span class="n big ${i.ganho ? 'g' : ''}">+${fmt.format(i.ganho)}</span>` : `<span class="f">${i.esperando ? 'aparece no próximo ganho' : 'esperando o jogo'}</span>`}</div>`).join('') + (e.rodando || e.segundos ? '' : marcar('Ctrl+Shift+F9 para começar')),
  }),
  inimigos: e => {
    const dif = p => { const d = p - e.eu; return `<span class="${d > 0 ? 'v' : 'g'}">${d > 0 ? '+' : '−'}${curto(Math.abs(d))}</span>`; };
    return { info: 'você ' + curto(e.eu), html: (!e.configurado ? marcar(esc(e.motor?.texto || 'Ligando')) : e.alvo ? `<div class="alvo"><b class="o">${curto(e.alvo.power)}</b><span>${e.alvo.nome ? esc(e.alvo.nome) + ', ' : ''}${esc(e.alvo.classe)}<br><span class="f">GS ${e.alvo.gs ? fmt.format(e.alvo.gs) : '–'}</span></span><span class="d">${e.alvo.power ? dif(e.alvo.power) : ''}</span></div>` : marcar('Nenhum inimigo selecionado')) +
      e.lista.map(x => `<div class="l"><span>${esc(x.nome || x.classe)}${x.nome ? ` <span class="f">${esc(x.classe)}</span>` : ''}</span><span class="f">${x.gs ? 'GS ' + fmt.format(x.gs) : ''}</span><span class="n">${curto(x.power)}</span></div>`).join('') };
  },
  dps: e => {
    if (!e.lista.length) return { info: '', html: marcar(e.motor?.ok ? 'Esperando a luta' : esc(e.motor?.texto || 'Ligando')) };
    const v = e.chefe && e.chefe.vida / e.chefe.total * 100;
    return { info: tempo(e.tempo), html: (e.chefe ? `<div class="chefe"><b>${esc(e.chefe.nome || 'Chefe')}</b><div class="vida"><i style="width:${v.toFixed(1)}%"></i><span>${v.toFixed(1).replace('.', ',')}%</span></div><small>${curto(e.chefe.vida)} / ${curto(e.chefe.total)}</small></div>` : '') +
      `<div class="soma"><span><b>${curto(e.dps)}</b>/s</span><small>${e.lista.length > 1 ? 'DPS da PT' : 'Seu DPS'}</small><span class="dir"><small>Dano</small> <b>${curto(e.total)}</b></span></div>
      <div class="d cab"><span></span><span></span><span>Jogador</span><span></span><span>Dano</span><span>Agora</span><span>DPS</span><span>%</span></div>` +
      e.lista.map(x => { const c = CLASSE[x.classe] || ['', '#93a1b3']; return `<div class="d ${x.eu ? 'eu' : ''}" style="--c:${c[1]}"><i style="width:${(x.parte / e.lista.reduce((m, y) => Math.max(m, y.parte), .001) * 100).toFixed(1)}%"></i><span class="f">${x.lugar}</span>${c[0] ? `<img src="classes/${c[0]}.png" alt="${esc(x.classe)}">` : '<span></span>'}<span class="nome">${esc(x.nome)}</span><span class="pw">${x.power ? fmt.format(x.power) : '–'}</span><span class="n">${curto(x.dano)}</span><span class="n f">${e.viva ? curto(x.agora) : '–'}</span><span class="n o">${curto(x.dps)}</span><span class="n f">${(x.parte * 100).toFixed(1).replace('.', ',')}</span></div>`; }).join('') };
  },
  costas: e => {
    if (e.taxa === undefined) return { html: marcar(e.motor?.ok ? 'Esperando seus golpes' : esc(e.motor?.texto || 'Ligando')) };
    const cor = t => t == null ? 'f' : t >= .6 ? 'g' : t >= .35 ? 'o' : 'v', pc = t => t == null ? '–' : Math.round(t * 100) + '%';
    return { info: `${e.golpes} golpes`, html: `<div class="alvo"><b class="${cor(e.taxa)}">${pc(e.taxa)}</b><span>pelas costas<br><span class="f">${pc(e.parteDano)} do dano</span></span></div><div class="seq" aria-hidden="true">${e.ultimos.map(x => `<i class="${x ? 'c1' : 'c0'}"></i>`).join('')}</div>` +
      e.hab.map(h => `<div class="l"><span>${esc(h.nome)}</span><span class="f">${h.costas} de ${h.costas + h.frente}</span><span class="n ${cor(h.taxa)}" style="min-width:44px">${pc(h.taxa)}</span></div>`).join('') };
  },
  golpes: () => ({ html: '<div class="num cost ex">2.174 <small>COSTAS</small></div><div class="num fren ex">457 <small>FRENTE</small></div>' }),
};
