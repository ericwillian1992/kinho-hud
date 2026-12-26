// Como cada modulo aparece no jogo. Um modulo novo acrescenta uma funcao aqui.
const fmt = new Intl.NumberFormat('pt-BR'), esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const curto = v => (v = v == null ? null : Math.round(v)) == null ? '–' : v >= 1e9 ? (v / 1e9).toFixed(2).replace('.', ',') + ' B' : v >= 1e6 ? (v / 1e6).toFixed(2).replace('.', ',') + ' M' : v >= 1e4 ? (v / 1e3).toFixed(1).replace('.', ',') + 'k' : fmt.format(v);
const tempo = s => { s = Math.max(0, s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), q = n => String(n).padStart(2, '0'); return h >= 24 ? `${Math.floor(h / 24)}d ${h % 24}h` : h ? `${h}:${q(m)}:${q(s % 60)}` : `${q(m)}:${q(s % 60)}`; };
const marcar = t => `<div class="vazio">${t}</div>`;
// Arquivo do simbolo e cor de cada classe.
const CLASSE = { Gladiador: ['gladiador', '#5fc4e8'], Templário: ['templario', '#6f8fe8'], Assassino: ['assassino', '#6fce6a'], Arqueiro: ['arqueiro', '#3fbf86'], Feiticeiro: ['feiticeiro', '#8c5be8'], Espiritualista: ['espiritualista', '#d34fd0'], Clérigo: ['clerigo', '#e3c04f'], Chanter: ['chanter', '#f08a2c'], Lutador: ['lutador', '#d8344e'] };
const RARO = ['#a9b4c0', '#4fce6b', '#4f9dff', '#f0a93a', '#ff6a3d'];
const G = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const GLIFO = { arma: G('M20 3l-9.5 9.5 1.5 1.5L21.5 4.5V3zM8.5 11l4.5 4.5-1.5 1.5-1.6-1.6L6 19.3 4.7 18l3.900-3.900L7 12.5z'), escudo: G('M12 3l8 3v6c0 4.5-3.3 7.8-8 9.5C7.3 19.8 4 16.5 4 12V6z'), armadura: G('M8 3l4 2 4-2 5 4-2.5 4L17 10v10H7V10l-1.5 1L3 7z'), joia: G('M9 3h6l1.5 2.5L12 9 7.5 5.5zM12 9.5a6 6 0 110 12 6 6 0 010-12zm0 2.5a3.5 3.5 0 100 7 3.5 3.5 0 000-7z'), pedra: G('M7.5 3h9L21 9l-9 12L3 9zM8.5 9L12 17l3.5-8z'), material: G('M4 16l3-8 5-3 6 2 3 7-3 5H8z'), bau: G('M5 5h14l2 5v9H3v-9zM10 11v4h4v-4z'), outro: G('M12 3l2.7 5.8 6.3.8-4.600 4.3 1.200 6.200L12 17l-5.600 3.100 1.200-6.200L3 9.600l6.3-.8z'), moeda: G('M12 3a9 9 0 110 18 9 9 0 010-18zm0 4l-4 5 4 5 4-5z'), caveira: G('M12 3c5 0 8 3.200 8 7.5 0 2.5-1.200 4.3-3 5.5v4H7v-4c-1.8-1.200-3-3-3-5.5C4 6.200 7 3 12 3zM8.5 9.5a1.8 1.8 0 100 3.600 1.8 1.8 0 000-3.600zm7 0a1.8 1.8 0 100 3.600 1.8 1.8 0 000-3.600z') };
// A sala da masmorra, no lugar do DPS: quem esta nela e quem pediu para entrar.
const COROA = G('M3 8l4.500 3.500L12 5l4.500 6.500L21 8l-2 11H5z');
function telaSala(s) {
  const teto = Math.max(1, ...s.membros.map(x => x.power), ...s.candidatos.map(x => x.power)), k = v => v ? (v / 1000).toFixed(1).replace('.', ',') + 'K' : '–';
  const linha = (x, fim) => { const c = CLASSE[x.classe] || ['', '#93a1b3']; return `<div class="d s ${x.eu ? 'eu' : ''}" style="--c:${c[1]}"><i style="width:${(x.power / teto * 100).toFixed(1)}%"></i>${c[0] ? `<img src="classes/${c[0]}.png" alt="${esc(x.classe)}">` : '<span></span>'}<span class="nome">${x.lider ? COROA : ''}${esc(x.nome)}${x.servidor ? ` <small>${esc(x.servidor.slice(0, 3).toUpperCase())}</small>` : ''}</span><span class="n f">${x.gs ? fmt.format(x.gs) : '–'}</span><span class="n">${k(x.power)}</span>${fim}</div>`; };
  return { titulo: 'Grupo', info: `${s.prontos} de ${s.membros.length} prontos`, html: `<div class="soma"><span><b>${k(s.media)}</b></span><small>PC médio do grupo</small></div><div class="d s cab"><span></span><span>Jogador</span><span>GS</span><span>PC</span><span></span></div>` +
    s.membros.map(x => linha(x, x.lider ? '<span class="st">Líder</span>' : x.pronto ? '<span class="st g">Pronto</span>' : '<span class="st f">Aguardando</span>')).join('') +
    (s.candidatos.length ? `<div class="cand">Candidatos (${s.candidatos.length})</div>` + s.candidatos.map(x => linha(x, x.resta == null ? '<span class="st f">Na fila</span>' : `<span class="st ${x.resta > 5 ? 'o' : 'v'}">${x.resta} s</span>`)).join('') : s.membros.length < 5 ? '<div class="cand">Candidatos: nenhum pedido ainda</div>' : '') };
}
const TELAS = {
  eventos: e => ({ html: e.lista.slice(0, e.linhas).map(x => `<div class="l"><span>${esc(x.nome)}</span>${x.ativo ? `<span class="n g">aberto ${tempo(x.ativo)}</span>` : `<span class="n ${x.falta < 600 ? 'o' : ''}">${tempo(x.falta)}</span>`}</div>`).join('') }),
  contador: e => {
    const [pa, k] = e.itens, bl = (c, ic, hora, tot, x) => `<div style="--c:${c}"><b>${ic.startsWith('<') ? ic : GLIFO[ic]}${hora}</b><small>${tot} ${x}</small></div>`, h = (v, f) => v == null ? '–' : f(v) + '/h', nd = e.dourados.reduce((s, x) => s + x.n, 0);
    const fila = (nome, cor, l) => `<div class="fl"><span style="color:${cor}">${nome}</span><div>${l.slice(0, 14).map(x => `<span class="it" title="${esc(x.nome)}" style="--c:${RARO[x.cor]}">${x.img ? `<img src="${esc(x.img)}" alt="">` : GLIFO[x.tipo]}<b>${x.n > 9999 ? curto(x.n) : x.n}${x.mais ? '+' : ''}</b></span>`).join('') || '<small>nada ainda</small>'}</div></div>`;
    return { info: e.rodando ? tempo(e.segundos) : e.segundos ? tempo(e.segundos) + ', parado' : 'parado', html:
      `<div class="tres3">${bl('#f0a93a', 'arma', h(e.douradosHora, v => v.toFixed(1).replace('.', ',')), nd, nd === 1 ? 'dourado' : 'dourados')}${bl('#dfe6ee', 'caveira', h(e.abatesHora, curto), fmt.format(e.abates), 'abates')}${bl('#ff8a4a', e.kinahImg ? `<img src="${esc(e.kinahImg)}" alt="">` : 'moeda', h(k.hora, curto), '+' + curto(k.ganho), 'Kinah')}</div>` +
      (e.ultimo ? `<div class="ult">Último: <b style="color:${RARO[e.ultimo.cor]}">${esc(e.ultimo.nome)}</b> ×${fmt.format(e.ultimo.n)}</div>` : '') + fila('DOURADOS', '#f0a93a', e.dourados) + fila('REFINO', '#b39bff', e.refino) + (e.outros?.length ? fila('ITENS', '#a9b4c0', e.outros) : '') +
      `<div class="fl"><span style="color:var(--ciano)">PONTOS</span><div class="pt">${pa.configurado ? `Abismo <b class="g">+${fmt.format(pa.ganho)}</b>${pa.hora ? `<small>${curto(pa.hora)}/h</small>` : ''}` : '<small>esperando o jogo informar</small>'}</div></div>` };
  },
  // Uma linha so: classe, PC e GS. A lista de quem passou fica no painel do app.
  inimigos: (e, app) => {
    const linha = (x, k) => { const c = CLASSE[x.classe] || ['', '#e8edf3']; return `<div class="mira ${k || ''}" style="--c:${c[1]}">${c[0] ? `<img src="classes/${c[0]}.png" alt="">` : ''}<b class="cl">${esc(x.classe || 'Inimigo')}</b><span><small>PC</small> <b>${x.power ? (x.power / 1000).toFixed(1) + 'K' : '–'}</b></span>${x.gs ? `<span><small>GS</small> <b>${fmt.format(x.gs)}</b></span>` : ''}</div>`; };
    if (!app) return { html: e.alvo ? linha(e.alvo) : linha({ classe: 'Sem alvo' }, 'ausente') };
    return { html: (e.alvo ? linha(e.alvo) : marcar(e.configurado ? 'Nenhum inimigo selecionado' : esc(e.motor?.texto || 'Ligando'))) + (e.lista.length ? '<p class="f">Últimos</p>' : '') + e.lista.map(x => `<div class="l"><span>${esc(x.nome || x.classe)}${x.nome ? ` <span class="f">${esc(x.classe)}</span>` : ''}</span><span class="f">${x.gs ? 'GS ' + fmt.format(x.gs) : ''}</span><span class="n">${curto(x.power)}</span></div>`).join('') };
  },
  dps: e => {
    if (e.sala) return telaSala(e.sala);
    if (!e.lista.length) return { info: '', html: marcar(e.motor?.ok ? 'Esperando a luta' : esc(e.motor?.texto || 'Ligando')) };
    const v = e.chefe && e.chefe.vida / e.chefe.total * 100;
    return { info: tempo(e.tempo), html: (e.chefe ? `<div class="chefe"><b>${esc(e.chefe.nome || 'Chefe')}</b><div class="vida"><i style="width:${v.toFixed(1)}%"></i><span>${v.toFixed(1).replace('.', ',')}%</span></div><small>${curto(e.chefe.vida)} / ${curto(e.chefe.total)}</small></div>` : '') +
      `<div class="soma"><span><b>${fmt.format(Math.round(e.dps))}</b>/s</span><small>${e.lista.length > 1 ? 'DPS da PT' : 'Seu DPS'}</small><span class="dir"><small>Dano</small> <b>${fmt.format(Math.round(e.total))}</b></span></div>
      <div class="d cab"><span></span><span></span><span>Jogador</span><span class="mo" title="Mortes nesta luta">${GLIFO.caveira}</span><span></span><span>Dano</span><span>Agora</span><span>DPS</span><span>%</span></div>` +
      e.lista.map(x => { const c = CLASSE[x.classe] || ['', '#93a1b3']; return `<div class="d ${x.eu ? 'eu' : ''} ${x.caido ? 'caido' : ''}" style="--c:${c[1]}"><i style="width:${(x.parte / e.lista.reduce((m, y) => Math.max(m, y.parte), .001) * 100).toFixed(1)}%"></i><span class="f">${x.lugar}</span>${c[0] ? `<img src="classes/${c[0]}.png" alt="${esc(x.classe)}">` : '<span></span>'}<span class="nome">${esc(x.nome)}</span><span class="mo ${x.mortes ? 'v' : ''}">${x.mortes || 0}</span><span class="pw">${x.power ? fmt.format(x.power) : '–'}</span><span class="n">${curto(x.dano)}</span><span class="n f">${e.viva ? curto(x.agora) : '–'}</span><span class="n o">${curto(x.dps)}</span><span class="n f">${(x.parte * 100).toFixed(1).replace('.', ',')}</span></div>`; }).join('') };
  },
  costas: e => {
    if (e.taxa === undefined) return { html: marcar(e.motor?.ok ? 'Esperando seus golpes' : esc(e.motor?.texto || 'Ligando')) };
    const cor = t => t == null ? 'f' : t >= .6 ? 'g' : t >= .35 ? 'o' : 'v', pc = t => t == null ? '–' : Math.round(t * 100) + '%';
    return { info: `${e.golpes} golpes`, html: `<div class="alvo"><b class="${cor(e.taxa)}">${pc(e.taxa)}</b><span>pelas costas<br><span class="f">${pc(e.parteDano)} do dano</span></span></div><div class="seq" aria-hidden="true">${e.ultimos.map(x => `<i class="${x ? 'c1' : 'c0'}"></i>`).join('')}</div>` +
      e.hab.map(h => `<div class="l"><span>${esc(h.nome)}</span><span class="f">${h.costas} de ${h.costas + h.frente}</span><span class="n ${cor(h.taxa)}" style="min-width:44px">${pc(h.taxa)}</span></div>`).join('') };
  },
  golpes: () => ({ html: '<div class="num cost ex">2.174 <small>COSTAS</small></div><div class="num fren ex">457 <small>FRENTE</small></div>' }),
};
