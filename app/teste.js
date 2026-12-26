const a = require('assert'), { numero, numeros } = require('./lib/numeros');
a.equal(numero('3,966'), 3966); a.equal(numero('3.966'), 3966); a.equal(numero('241.5K'), 241500); a.equal(numero('1.234.567'), 1234567); a.equal(numero('12.34'), null); a.equal(numero('abc'), null); a.equal(numero('1.2M'), 1200000);
const inim = require('./modulos/inimigos/modulo')._teste.interpretar;
a.deepEqual(inim('® Gladiador PC 241.5K GS 3.293'), { classe: 'Gladiador', power: 241500, gs: 3293 }); a.equal(inim('PC 2415'), null);
for (const x of ['_ 1% Gladiador PC2415K G53.293', '> Gladiador pc 241.5K cS 3.293', '& Gladiador PC241.5K 653.293', '4 Gladiador PC 241.5K Gs 3293 :']) a.deepEqual(inim(x), { classe: 'Gladiador', power: 241500, gs: 3293 }, x);
a.equal(inim('Gladiador PC 241.5K').gs, null); a.equal(require('./modulos/inimigos/modulo')._teste.maisLido([3293, 3203, 3293, null]), 3293); a.equal(inim('nada'), null);
const ln = require('./modulos/inimigos/modulo')._teste.limparNome; a.equal(ln('¢ KalelLUM]'), 'Kale[LUM]'); a.equal(ln('Kale[LUM]'), 'Kale[LUM]'); a.equal(ln('Darulca'), 'Darulca');
const { Medidor } = require('./modulos/contador/modulo')._teste, m = new Medidor(); [100, 100, 150, 150, 9150, 160, 160, 60, 60, 80, 80].forEach(v => m.ler(v)); a.equal(m.ganho, 80);
const { calcular, eventos } = require('./modulos/eventos/modulo')._teste, ev = i => eventos.find(e => e.id === i), t = (d, h, mi) => d * 1440 + h * 60 + mi;
a.equal(calcular(ev('cerco'), t(4, 20, 50), 1).falta, 600); a.equal(calcular(ev('cerco'), t(4, 21, 7), 2).ativo, 28 * 60); a.equal(calcular(ev('cerco'), t(6, 22, 0), 1).falta, (4 * 1440 + 23 * 60 + 1440 - 1440) * 60);
a.equal(calcular(ev('fenda'), t(6, 23, 30), 1).falta, 150 * 60); a.equal(calcular(ev('shugo'), t(0, 0, 0), 1).ativo, 600); a.equal(calcular(ev('arena'), t(1, 13, 0), 1).ativo, 3600); a.equal(calcular(ev('fenda'), t(0, 0, 10), 1).ativo, 0);
const m2 = new Medidor(); [3966, 3966, 13966, 13966, 3966, 3966, 4000, 4000].forEach(v => m2.ler(v)); a.equal(m2.ganho, 34);
const ctx = o => ({ opcoes: () => o, temRegiao: () => false, motor: () => ({ ok: true }), meuPower: () => 219500, historico() {}, avisar() {} });
const J = (nome, dano, eu) => ({ nome, dano, dps: dano / 10, power: 2e5, eu, classe: 'X' }), base = { eu: { power: 219500 }, luta: { tempo: 10000, jogadores: [J('A', 500), J('B', 400), J('Eu', 100, true)] }, alvo: { nome: 'Kale', classe: 'Gladiador', power: 241500, gs: 3293, lado: 'enemy' }, conectado: true, pa: 4000, kinah: 100 };
const P = (id, nome, dano, x = {}) => ({ id, nome, dano, power: 2e5, classe: 'X', ...x }), lu = (...j) => ({ ...base, luta: { tempo: 1, jogadores: j } }), oD = { linhas: 2, quem: 'pt', pausa: 15 };
const agora0 = Date.now; let rel = 1e6; Date.now = () => rel; const passa = (d, ms, ...j) => { rel += ms; d.aoMotor(lu(...j)); };
const D = require('./modulos/dps/modulo').criar(ctx(oD)), eu = v => P(1, '15724', v, { eu: true, pt: false, power: null }), ami = v => P(2, 'Amigo', v, { pt: true }), fora = v => P(3, 'Estranho', v, { pt: false });
passa(D, 500, fora(9e6)); a.equal(D.estado().lista.length, 0); // gente de fora nao abre a luta
rel += 59500; passa(D, 500, fora(98e6)); passa(D, 500, fora(99e6), eu(1000), ami(3000)); passa(D, 500, fora(99e6), eu(2000), ami(6000)); let de = D.estado();
a.deepEqual(de.lista.map(x => [x.nome, x.dano]), [['Amigo', 6000], ['Você', 2000]]); a.equal(de.total, 8000); a.equal(de.lista[1].power, 219500); a.ok(de.lista[1].dps >= 1900, 'tempo dos outros nao conta');
oD.quem = 'eu'; passa(D, 500, fora(99e6), eu(2500), ami(9000)); a.deepEqual(D.estado().lista.map(x => x.dano), [500]); 
oD.quem = 'pt'; passa(D, 500, eu(2500), ami(9000)); rel += 20000; passa(D, 500, eu(2600), ami(9000)); a.equal(D.estado().total, 100); // luta nova depois da pausa
passa(D, 500, eu(50), ami(10)); a.equal(D.estado().total, 100); // conta que diminui nao vira dano
oD.quem = 'todos'; passa(D, 500, eu(60), ami(10), fora(700)); a.equal(D.estado().total, 710); 
{ // cronometro: 90 s de golpes, lidos com atraso irregular, dao o DPS exato
  const L2 = new (require('./modulos/dps/modulo')._teste.Luta)(), v = () => true; let dano = 0, ini = 5e6, fim = ini, lido = ini + 130, pior = 0;
  for (let t = ini; t <= ini + 90000; t += 250) { dano += 31500; fim = t; while (lido < t + 250) { L2.ler([{ id: 1, eu: true, dano, ult: fim }], v, 0, lido, 15); if (lido - ini > 20000) pior = Math.max(pior, Math.abs(L2.j.eu.dano / L2.duracao() * 1000 / 126000 - 1)); lido += 170 + (lido % 90); } }
  a.equal(L2.duracao(), 90000); a.equal(L2.j.eu.dano, dano); a.ok(pior < .015, 'oscilou ' + pior); a.equal(L2.relogio(ini + 91000), 91000); a.equal(L2.relogio(ini + 99000), 90000);
}
{ const L3 = new (require('./modulos/dps/modulo')._teste.Luta)(); L3.ini = 1e6; L3.fim = 1e6 + 60000; const m = (mortes, ult = 1e6) => L3.mortes({ mortes, ult }); // mortes: so as desta luta
a.deepEqual(m([[1e6 - 5000, null], [1e6 + 5000, 1e6 + 9000], [1e6 + 30000, null]]), { mortes: 2, caido: true }); a.deepEqual(m([[1e6 + 5000, 1e6 + 9000]]), { mortes: 1, caido: false });
a.equal(m([[1e6 + 5000, null]], 1e6 + 9000).caido, true); a.equal(m([[1e6 + 5000, null]], 1e6 + 20000).caido, false); a.deepEqual(m(undefined), { mortes: 0, caido: false }); }
{ // a sala entra no lugar do DPS e sai no primeiro golpe
const T0 = 5e6; Date.now = () => T0; const v = require('./modulos/dps/modulo').criar({ opcoes: () => ({ quem: 'pt', sala: true, espera: 60, linhas: 8, pausa: 15 }), meuPower: () => null, motor: () => ({ ok: true }) });
const M = (nome, power, o = {}) => ({ nome, classe: 'Clérigo', servidor: 1001, gs: 3000, power, pronto: false, lider: false, eu: false, ...o }), jog = dano => [{ id: 1, nome: 'Kinho', classe: 'Arqueiro', dano, ult: Date.now(), eu: true, pt: true, mortes: [] }];
const x = (sala, dano = 0) => ({ sala, luta: { alvoId: 0, jogadores: dano ? jog(dano) : [] } }), S = { chave: 7, masmorra: 600001, membros: [M('Kinho', 224100, { lider: true, eu: true }), M('Kelsi', 198100, { pronto: true })], candidatos: [{ ...M('Nephisss', 195600), em: T0 }] };
v.aoMotor(x(S)); let e = v.estado().sala; a.equal(e.prontos, 2); a.equal(e.media, 211100); a.equal(e.candidatos[0].servidor, 'Siel');
Date.now = () => T0 + 61000; a.equal(v.estado().sala.candidatos.length, 0); v.aoMotor(x(S, 100)); a.equal(v.estado().sala, null); // golpe
Date.now = () => T0 + 80000; v.aoMotor(x(S, 100)); a.equal(v.estado().sala, null); // sala igual nao tira o resultado da luta
v.aoMotor(x({ ...S, candidatos: [{ ...M('Smzinha', 144900), em: T0 + 80000 }] }, 100)); a.equal(v.estado().sala.candidatos[0].nome, 'Smzinha'); v.aoMotor(x(null, 100)); a.equal(v.estado().sala, null); }
Date.now = agora0;
const I = require('./modulos/inimigos/modulo').criar(ctx({ meupower: 1, linhas: 4 })); I.aoMotor(base); I.aoMotor(base); I.aoMotor({ ...base, alvo: { ...base.alvo, nome: 'Amigo', lado: 'ally' } }); a.equal(I.estado().lista.length, 1); a.equal(I.estado().alvo, null); a.equal(I.estado().eu, 219500);
const Co = require('./modulos/contador/modulo').criar(ctx({ auto: true, mapas: '' })); Co.aoMotor(base); Co.acao('alternar'); Co.aoMotor(base); Co.aoMotor({ ...base, pa: 4105, kinah: 90 }); Co.aoMotor({ ...base, pa: 4105, kinah: 190 }); a.deepEqual(Co.estado().itens.map(x => x.ganho), [105, 100]);
const Cs = require('./modulos/costas/modulo').criar(ctx({ pausa: 15, linhas: 5, so: 'pvp' })), G = (nome, costas, x = {}) => ({ nome, dano: 100, costas, frente: !costas, jogador: true, ...x });
Cs.aoGolpes([G('Heart Gore', true), G('Heart Gore', false), G('Heart Gore', true), G('X', true, { jogador: false }), G('Dot', false, { tempo: true, frente: false })]); const ce = Cs.estado(); a.equal(ce.golpes, 3); a.equal(Math.round(ce.taxa * 100), 67); a.equal(ce.hab.length, 1); a.equal(ce.dano, 400); a.equal(Math.round(ce.parteDano * 100), 67);
const At = require('./lib/atualizar'); a.ok(At.maior('0.10.0', '0.9.9')); a.ok(!At.maior('0.5.0', '0.5.0')); for (const c of ['../x', 'a/../../x', '/x', 'C:/x', 'a\\b', 'node_modules/x', '']) a.ok(!At.seguro(c), c); a.ok(At.seguro('motor/dados/i18n/npcs/pt.json'));
{ const { Recargas } = require('./modulos/skills/recargas'); const R = new Recargas(), c = (em, s, x) => R.ler({ t: 'cast', em, s, ...x }), f = (g, t) => R.skill(g, t).fim;
R.ler({ t: 'reducao', v: 10 }); c(1000, 13070000); a.equal(f(13070000, 1000), 19000); c(3000, 13100047); a.equal(f(13070000, 3000), 18000); R.ler({ t: 'lista', em: 4000, l: [[13070000, 0]] }); a.equal(f(13070000, 4000), 0);
for (let i = 0; i < 5; i++) c(5000 + i * 500, 13350050, { cargas: 4 - i, volta: 4500 - i * 500 }); a.equal(f(13350000, 7000), 9500); a.equal(R.skill(13350000, 7000).max, 5);
R.ler({ t: 'buff', em: 0, novo: true, b: { i: 1, a: 130000021, dura: 6000, fim: 1e6 } }); R.ler({ t: 'buff', em: 500, novo: true, b: { i: 2, a: 130000021, dura: 6000, fim: 1e6 + 500 } }); a.deepEqual(R.buffAgora(130000021, 1000), { ini: 500, fim: 6500, pilhas: 2 }); R.ler({ t: 'tira', em: 1, l: [1, 2] }); a.equal(R.buffAgora(130000021, 1000).pilhas, 0);
const Mk = require('./modulos/skills/modulo'), op = { classe: '13', itens: [{ k: 's13350000', onde: 'barra' }, { k: 'b130000021', onde: 'solta' }, { k: 's11050000', onde: 'solta' }] }; a.deepEqual(Mk.janelas(op).map(x => x.id), ['skills:b130000021']); a.ok(!Mk.vazio(op)); Mk.fechar(op, 'skills:b130000021'); a.equal(Mk.janelas(op).length, 0); Mk.fechar(op, 'skills'); a.ok(Mk.vazio(op)); Mk.reabrir(op); a.equal(Mk.janelas(op).length, 1); a.ok(!Mk.vazio(op)); }
{ const { Saque } = require('./modulos/contador/modulo')._teste, S = new Saque(), b = (i, item, de, para, x) => ({ i, item, de, para, novo: false, lugar: 1, lista: false, ...x }), l = (...bolsa) => S.ler({ bolsa, cai: [], abates: 2 }, true);
l(b(1, 930100001, null, 50000)); l(b(1, 930100001, 50000, 51007)); l(b(1, 930100001, 51007, 40000)); l(b(1, 930100001, 40000, 41000)); l(b(2, 930100031, null, 700, { lista: true, novo: true })); a.equal(S.kinah, 2707); // gastar nao desconta
l(b(9, 110130007, null, 1, { novo: true })); l(b(9, 110130007, 1, 1, { novo: true })); l(b(10, 110130007, null, 1)); a.deepEqual(S.lista(S.d).map(x => [x.n, x.cor, x.tipo]), [[1, 3, 'arma']]); // mover equipamento nao e drop
S.ler({ bolsa: [b(3, 930100023, null, 905)], cai: [[930100023, 5, 'you']], abates: 0 }, true); l(b(3, 930100023, 905, 911)); a.deepEqual(S.lista(S.r).map(x => [x.nome, x.n]), [['Pedra de Aprimoramento', 11]]); l(b(4, 610610013, null, 3, { novo: true })); a.equal(S.d.size + S.r.size, 2); a.equal(S.o.get(610610013), 3); l(b(6, 531360003, null, 40)); l(b(6, 531360003, 40, 90)); const mn = S.lista(S.r).find(x => x.id === 531360003); a.deepEqual([mn.n, mn.mais], [51, true]); a.equal(S.abates, 24); }
console.log('Tudo certo');
