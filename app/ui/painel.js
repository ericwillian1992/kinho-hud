let I, sel = localStorage.sel || 'dps'; const $ = i => document.getElementById(i), C = $('conteudo');
const el = (t, p = {}, ...f) => { const e = Object.assign(document.createElement(t), p); e.append(...f); return e; };
hud.info().then(i => { I = i; montar(); novaVersao(i.atualizacao); });
hud.ouvir('atualizacao', novaVersao);
hud.ouvir('historico', h => { I.historico = h; if (sel === 'contador' || sel === 'costas') montar(); });
hud.ouvir('estado', p => { if (!I) return; I.pacote = p; let mexeu = false; for (const k in p.ligado) if (I.cfg.mod[k] && I.cfg.mod[k].ligado !== p.ligado[k]) { I.cfg.mod[k].ligado = p.ligado[k]; mexeu = true; } if (mexeu) montar(); // desligado pelo X, no jogo
  const o = I.cfg.mod.inimigos?.opcoes; if (o && p.meuPower && o.meupower !== p.meuPower) { o.meupower = p.meuPower; if (sel === 'inimigos') montar(); } vivo(); });
function novaVersao(s) {
  const tem = ['disponivel', 'baixando', 'trocando'].includes(s.fase), N = $('nova'); N.hidden = !tem;
  if (tem) N.replaceChildren(el('div', {}, el('b', {}, `Versão ${s.nova} disponível`), el('ul', {}, ...(s.novidades || []).map(x => el('li', {}, x))), s.texto ? el('small', {}, s.texto + (s.fase === 'baixando' ? ` ${Math.round(s.feito * 100)}%` : '')) : ''),
    el('button', { className: 'btn', disabled: s.fase !== 'disponivel', onclick: () => hud.enviar('atualizar') }, s.fase === 'disponivel' ? 'Atualizar' : s.fase === 'baixando' ? 'Baixando' : 'Reabrindo'));
  $('versao').replaceChildren('Versão ' + s.versao + ' ', tem ? '' : el('button', { className: 'elo', disabled: s.fase === 'procurando', onclick: () => hud.enviar('procurar') }, 'Procurar atualização'), !tem && s.texto ? el('span', {}, s.texto) : '');
}
function menu() {
  $('menu').replaceChildren(...[...I.mods, { id: 'obs', nome: 'OBS' }, { id: 'geral', nome: 'Ajustes gerais' }].map(m => el('button', { className: m.id === sel ? 'sel' : '', onclick: () => { sel = localStorage.sel = m.id; montar(); } }, m.nome, m.id === 'geral' || m.id === 'obs' ? '' : el('span', { className: 'ponto' + (I.cfg.mod[m.id].ligado ? ' on' : ''), title: I.cfg.mod[m.id].ligado ? 'Ligado' : 'Desligado' }))));
}
function campo(o, v, muda) {
  const dica = o.dica ? el('small', {}, o.dica) : '';
  if (o.tipo === 'varios') { const s = new Set(v); return el('div', { className: 'campo' }, o.nome, dica, el('div', { className: 'varios' }, ...o.valores.map(([k, n]) => el('label', {}, el('input', { type: 'checkbox', checked: s.has(k), onchange: e => { e.target.checked ? s.add(k) : s.delete(k); muda([...s]); } }), n)))); }
  if (o.tipo === 'skills') {
    const box = el('div', { className: 'campo' }, 'Escolha onde cada uma aparece', el('small', {}, 'Barra: ficam juntas, na ordem em que você escolher. Solta: tem o próprio lugar, e você arrasta para onde quiser.'), el('div', { className: 'escolher' }));
    hud.catalogo(sel).then(c => {
      const cls = I.cfg.mod[sel].opcoes.classe, L = c.classes[cls] || [];
      box.lastChild.replaceChildren(...['skill', 'buff'].flatMap(t => [el('h4', {}, t === 'skill' ? 'Skills' : 'Buffs'), ...L.filter(x => x.tipo === t).map(x => {
        const s = el('div', { className: 'tres', role: 'group', ariaLabel: x.nome }), pinta = () => { const a = v.find(y => y.k === x.k)?.onde || ''; s.replaceChildren(...[['', 'Não'], ['barra', 'Barra'], ['solta', 'Solta']].map(([k, n]) => el('button', { className: k === a ? 'on' : '', ariaPressed: k === a, onclick: () => { v = v.filter(y => y.k !== x.k); if (k) v.push({ k: x.k, onde: k }); muda(v); pinta(); } }, n))); };
        pinta(); return el('div', { className: 'esc' }, el('img', { src: c.icones[x.icone] || '', alt: '' }), el('span', {}, x.nome), s);
      })]));
    });
    return box;
  }
  if (o.tipo === 'texto') return el('label', { className: 'campo' }, o.nome, dica, el('textarea', { value: v, spellcheck: false, oninput: e => muda(e.target.value) }));
  const e = o.tipo === 'escolha' ? el('select', { onchange: x => muda(x.target.value) }, ...o.valores.map(k => Array.isArray(k) ? el('option', { value: k[0], selected: k[0] == v }, k[1]) : el('option', { selected: k == v }, String(k))))
    : o.tipo === 'liga' ? el('input', { type: 'checkbox', checked: v, onchange: x => muda(x.target.checked) })
    : o.tipo === 'faixa' ? el('input', { type: 'range', min: o.min, max: o.max, step: o.passo || 5, value: v, onchange: x => muda(+x.target.value) })
    : o.tipo === 'curto' ? el('input', { type: 'text', value: v, oninput: x => muda(x.target.value) })
    : el('input', { type: 'number', value: v, step: 'any', min: 0, onchange: x => { if (x.target.value !== '') muda(+x.target.value); } });
  return el('label', { className: 'campo lado' }, el('span', {}, o.nome, dica), e);
}
function montar() {
  menu(); C.replaceChildren();
  if (sel === 'geral') return geral();
  if (sel === 'obs') return telaObs();
  const m = I.mods.find(x => x.id === sel) || I.mods[0], c = I.cfg.mod[m.id]; sel = m.id;
  C.append(el('div', { className: 'topo' }, el('h2', {}, m.nome), el('button', { className: 'btn' + (c.ligado ? '' : ' p'), onclick: () => { c.ligado = !c.ligado; hud.enviar('ligar', m.id, c.ligado); montar(); } }, c.ligado ? 'Desligar' : 'Ligar')), el('p', { className: 'desc' }, m.descricao));
if (m.usaMotor) C.append(el('div', { id: 'motor', className: 'motor' }, el('span', { id: 'motorT' }), el('button', { id: 'motorB', className: 'btn p', hidden: true, onclick: () => hud.enviar('npcap') }, 'Baixar o Npcap')));
  C.append(el('div', { className: 'previa' }, el('div', { className: 'moldura' }, el('header', {}, el('b', {}, m.nome), el('span', { id: 'pi' })), el('section', { id: 'pv' }))));
  C.append(campo({ nome: 'Tamanho deste painel', tipo: 'faixa', min: 50, max: 250, dica: 'Ou puxe o canto dele no jogo.' }, c.tam, v => { c.tam = v; hud.enviar('tamanho', m.id, v); }), el('div', { className: 'fx' }, campo({ nome: 'Fixar este painel', tipo: 'liga', dica: m.id === 'skills' ? 'A barra e as skills soltas passam a ignorar o mouse. Para fixar só uma, use o cadeado dela no jogo.' : 'Ele passa a ignorar o mouse no jogo: não acende, não arrasta e o clique vai para o jogo.' }, I.pacote.naTela.find(x => x.id === m.id)?.preso, v => hud.enviar('fixar', m.id, v))), el('p', {}, el('button', { className: 'btn', onclick: () => { hud.enviar('posicoes', m.id); c.tam = 100; montar(); } }, 'Voltar este painel ao lugar e tamanho iniciais')));
  if (m.acoes.length) C.append(el('p', {}, ...m.acoes.flatMap(a => [el('button', { className: 'btn', onclick: () => hud.enviar('acao', m.id, a.id) }, a.nome), ' '])));
  if (m.regioes.length) C.append(el('h3', {}, 'Leitura pela tela (reserva)'), el('p', { className: 'desc' }, 'O app já pega estes valores direto do jogo. Marque as áreas só se ele não conseguir conectar.'), ...m.regioes.map(r => { const t = c.regioes[r.id]; return el('div', { className: 'item' }, el('div', {}, r.nome, el('small', {}, r.dica), t ? el('div', { className: 'lido', id: 'lido-' + r.id }) : ''), t ? el('button', { className: 'btn', onclick: () => { delete c.regioes[r.id]; hud.enviar('apagar-regiao', m.id, r.id); montar(); } }, 'Remover') : '', el('button', { className: 'btn', onclick: () => hud.enviar('calibrar', m.id, r.id) }, t ? 'Refazer' : 'Marcar área')); }));
  if (m.opcoes.length) C.append(el('h3', {}, 'Opções'), ...m.opcoes.map(o => campo(o, c.opcoes[o.id], v => { c.opcoes[o.id] = v; hud.enviar('opcao', m.id, o.id, v); if (o.id === 'classe') montar(); })));
  if (m.id === 'contador') { const h = I.historico.filter(x => x.modulo === 'contador').slice(0, 15); C.append(el('h3', {}, 'Idas anteriores')); if (!h.length) C.append(el('p', { className: 'desc' }, 'As próximas idas ao Abismo aparecem aqui quando você parar a contagem.')); else { const t = el('table'); t.innerHTML = '<tr><th>Quando</th><th class="n">Tempo</th><th class="n">Pontos</th><th class="n">Kinah</th><th class="n">Abates</th><th>Dourados</th></tr>' + h.map(x => `<tr><td>${new Date(x.quando).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</td><td class="n">${tempo(x.segundos)}</td><td class="n">${fmt.format(x.pa)}</td><td class="n">${fmt.format(x.kinah)}</td><td class="n">${x.abates == null ? '–' : fmt.format(x.abates)}</td><td>${(x.dourados || []).map(d => esc(d.nome) + (d.n > 1 ? ' ×' + d.n : '')).join(', ') || '–'}</td></tr>`).join(''); C.append(t); } }
  if (m.id === 'costas') { const h = I.historico.filter(x => x.modulo === 'costas').slice(0, 20); C.append(el('h3', {}, 'Lutas anteriores')); if (!h.length) C.append(el('p', { className: 'desc' }, 'As próximas lutas com 5 golpes ou mais aparecem aqui.')); else { const t = el('table'); t.innerHTML = '<tr><th>Quando</th><th>Contra</th><th class="n">Golpes</th><th class="n">Dano</th><th class="n">Costas</th></tr>' + h.map(x => `<tr><td>${new Date(x.quando).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</td><td>${x.pvp ? 'Jogador' : 'Monstro'}</td><td class="n">${x.golpes}</td><td class="n">${curto(x.dano)}</td><td class="n">${Math.round(x.costas * 100)}%</td></tr>`).join(''); C.append(t); } }
  if (m.id === 'eventos') C.append(el('p', { className: 'desc' }, 'Horários da comunidade (shugo.gg), consultados em 24/12/2026. A NCSOFT não publicou os horários do Global, então confira o primeiro de cada um no jogo.'));
  PS = null; vivo();
}
let PS = null, IC = null; hud.catalogo('skills').then(c => { IC = c?.icones; }); setInterval(() => PS?.passo(), 100);
// Um link por painel. Na lista, a fonte ja aberta no OBS aparece marcada.
function telaObs() {
  const g = (k, o) => campo(o, I.cfg[k], v => { I.cfg[k] = v; hud.enviar('geral', k, v); if (k === 'obs') montar(); }), L = el('div', { id: 'obsL' });
  C.append(el('h2', {}, 'Painéis no OBS'), el('p', { className: 'desc' }, 'Cada painel tem o seu link. No OBS, adicione uma fonte Navegador, cole o link e use a largura e a altura indicadas. Só entra na live o que você adicionar, mesmo que esteja desligado no jogo.'),
    g('obs', { nome: 'Links ligados', tipo: 'liga', dica: 'Funcionam só neste PC, com o Kinho HUD aberto.' }), L);
  if (I.cfg.obs) C.append(g('obsFundo', { nome: 'Fundo dos painéis no OBS', tipo: 'faixa', min: 0, max: 100 }),
    el('h3', {}, 'Para colocar no lugar'), el('p', { className: 'desc' }, 'Alguns painéis ficam invisíveis enquanto não há o que mostrar. O botão marca as bordas de todos no OBS por 30 segundos.'), el('p', {}, el('button', { className: 'btn', onclick: () => hud.enviar('obs-marcar') }, 'Mostrar bordas no OBS')),
    el('h3', {}, 'Se um painel aparecer duas vezes'), el('p', { className: 'desc' }, 'Isso acontece quando o OBS grava a tela inteira. Ligue "Esconder os painéis nas gravações" nos Ajustes gerais ou use Captura de jogo.'));
  hud.obs().then(listaObs);
}
function listaObs(s) {
  const L = $('obsL'); if (!L) return; if (!I.cfg.obs) { L.replaceChildren(); return; }
  L.replaceChildren(s.erro ? el('p', { className: 'nota' }, s.erro) : '', ...s.links.map(x => el('div', { className: 'item' }, el('div', {}, x.nome, s.abertos.includes(x.id) ? el('span', { className: 'noObs' }, 'aberto no OBS') : '', el('small', {}, `Largura ${Math.round(x.tamanho[0] * 1.5)}, altura ${Math.round(x.tamanho[1] * 1.5)}`), el('code', {}, x.link)),
    el('button', { className: 'btn', onclick: e => { hud.enviar('obs-copiar', x.id); e.target.textContent = 'Copiado'; setTimeout(() => { e.target.textContent = 'Copiar link'; }, 1500); } }, 'Copiar link'))),
    s.links.some(x => x.id.startsWith('skills')) ? '' : el('p', { className: 'desc' }, 'As skills aparecem aqui depois que você escolher alguma na aba Skills.'));
}
hud.ouvir('obs', listaObs);
function geral() {
  const g = (k, o) => campo(o, k === 'tela' ? I.telaAtual : I.cfg[k], v => { I.cfg[k] = v; if (k === 'tela') I.telaAtual = v; hud.enviar('geral', k, v); });
  C.append(el('h2', {}, 'Ajustes gerais'), el('div', { id: 'aionsL' }), el('p', { className: 'desc' }, 'Use o jogo em modo janela sem borda. Os painéis acompanham a janela dele. Em tela cheia exclusiva eles podem ficar atrás do jogo.'),
    g('tela', { nome: 'Tela para a leitura reserva', tipo: 'escolha', valores: I.telas.map(t => [t.id, t.nome]), dica: 'Se trocar de tela ou resolução, marque as áreas de novo.' }),
    g('opacidade', { nome: 'Fundo dos painéis', tipo: 'faixa', min: 20, max: 100 }), g('escala', { nome: 'Tamanho de todos os painéis', tipo: 'faixa', min: 80, max: 160, passo: 10 }),
    g('intervalo', { nome: 'Ler a tela a cada (segundos)', tipo: 'numero', dica: 'Aumente para 2 ou 3 se o jogo perder quadros.' }),
    g('fixo', { nome: 'Fixar todos os painéis', tipo: 'liga', dica: 'Todos passam a ignorar o mouse. Para escolher um por um, use o cadeado no botão K do jogo ou a aba de cada painel. Atalho: Ctrl+Shift+L.' }),
    g('menuJogo', { nome: 'Botão do Kinho HUD dentro do jogo', tipo: 'liga', dica: 'Clique nele para ligar e desligar os painéis sem sair do jogo.' }),
    g('ocultarGravacao', { nome: 'Esconder os painéis nas gravações', tipo: 'liga', dica: 'Você continua vendo, mas o gravador não.' }),
    el('p', {}, el('button', { className: 'btn', onclick: () => { hud.enviar('posicoes'); Object.values(I.cfg.mod).forEach(c => { c.tam = 100; }); } }, 'Voltar todos ao lugar e tamanho iniciais')),
    el('h3', {}, 'Não está funcionando?'), el('p', { className: 'desc' }, 'Com o jogo aberto, clique abaixo e cole o texto no chat. Ele diz se o app achou o jogo, a tela e a conexão.'), el('p', {}, el('button', { className: 'btn', onclick: async e => { await hud.diagnostico(); e.target.textContent = 'Copiado. Agora é só colar.'; } }, 'Copiar diagnóstico')));
}
// Com um AION so, nada a escolher.
function listaAions() {
  const L = $('aionsL'); if (!L) return; const A = I.pacote.aions || [], v = JSON.stringify(A); if (L.dataset.v === v) return; L.dataset.v = v;
  L.replaceChildren(...(A.length < 2 ? [] : [el('h3', {}, 'Qual AION os painéis acompanham'), el('p', { className: 'desc' }, 'Cada personagem é lido separado, então você pode trocar quando quiser sem perder nada. Dentro do jogo, use o botão K ou Ctrl+Shift+A, que escolhe o AION que está na sua frente.'),
    ...A.map(a => el('div', { className: 'item' }, el('div', {}, a.titulo + (a.nome ? ': ' + a.nome : ''), el('small', {}, `${a.onde}${a.nome ? '' : '. O nome aparece quando você trocar de mapa'}`)), a.usando ? el('span', { className: 'noObs' }, 'Em uso') : el('button', { className: 'btn', onclick: () => hud.enviar('usar-aion', a.pid) }, 'Usar este')))]));
}
function vivo() {
  listaAions();
  const p = I.pacote, fx = C.querySelector('.fx input'); if (fx) fx.checked = !!p.naTela.find(x => x.id === sel)?.preso; // fixado pelo cadeado, no jogo
  $('erro').hidden = !p.estadoCaptura; $('erro').textContent = p.estadoCaptura; const m = p.mods.find(x => x.id === sel); if (!m) return;
  if ($('motor') && p.motor) { $('motorT').textContent = p.motor.texto; $('motor').classList.toggle('ok', p.motor.ok); $('motorB').hidden = !p.motor.npcap; }
  if (sel === 'skills' && I.cfg.mod.skills.ligado && m.estado.itens) { if (!IC) return; if (!PS) { $('pv').replaceChildren(); $('pv').className = 'barra'; PS = new Skills($('pv'), IC); PS.fantasma = true; } PS.estado({ ...m.estado, itens: m.estado.itens.map(x => ({ ...x, onde: 'barra' })) }); return; }
  if (I.cfg.mod[sel].ligado && Object.keys(m.estado).length && !m.estado.erro) { const r = TELAS[sel]?.(m.estado, true); if (r) { $('pv').innerHTML = r.html; $('pi').textContent = r.info || ''; } } else $('pv').innerHTML = marcar(m.estado.erro ? esc(m.estado.erro) : 'Desligado');
  for (const e of document.querySelectorAll('.lido')) { const t = p.lido[sel + '.' + e.id.slice(5)]; e.textContent = t === undefined ? 'Área marcada, esperando a primeira leitura' : t ? 'Lendo: ' + t : 'Nada visível nessa área agora'; }
}
// ao voltar da marcacao, atualiza o que foi salvo
addEventListener('focus', () => hud.info().then(i => { const mudou = JSON.stringify(i.cfg.mod) !== JSON.stringify(I?.cfg.mod); I = i; if (mudou) montar(); }));
document.addEventListener('visibilitychange', () => { if (!document.hidden) hud.info().then(i => { I = i; montar(); }); });
