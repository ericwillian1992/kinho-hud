// Liga e acompanha o kinho-motor.exe, que le DPS, Power, alvo, Pontos de Abismo e Kinah do trafego do jogo.
const { spawn } = require('child_process'), path = require('path'), fs = require('fs'), rl = require('readline');
const EXE = path.join(__dirname, '..', 'motor', 'kinho-motor.exe');
const KO = { '검성': 'Gladiador', '수호성': 'Templário', '궁성': 'Arqueiro', '살성': 'Assassino', '마도성': 'Feiticeiro', '치유성': 'Clérigo', '정령성': 'Espiritualista', '호법성': 'Chanter', '권성': 'Lutador' };
const EN = { gladiator: 'Gladiador', templar: 'Templário', ranger: 'Arqueiro', assassin: 'Assassino', sorcerer: 'Feiticeiro', cleric: 'Clérigo', elementalist: 'Espiritualista', spiritmaster: 'Espiritualista', chanter: 'Chanter', fighter: 'Lutador', brawler: 'Lutador' };
const classe = c => KO[c] || EN[String(c || '').toLowerCase()] || c || '';
module.exports = function criarMotor({ modo, pid = null, aoLer, aoGolpes, aoMouse = () => {}, aoRec = () => {}, aoSaque = () => {} }) {
  let diag = null, p, parado = false, dados = null, visto = 0, erro = '', quedas = 0; const falhas = [];
  const cmd = process.env.KH_MOTOR ? JSON.parse(process.env.KH_MOTOR) : [EXE];
  function ligar() {
    if (parado) return;
    if (!process.env.KH_MOTOR && (process.platform !== 'win32' || !fs.existsSync(EXE))) { erro = 'O arquivo do motor não foi encontrado. Extraia o zip inteiro de novo; se o antivírus bloqueou, libere a pasta do Kinho HUD.'; return; }
    p = spawn(cmd[0], [...cmd.slice(1), '--dados', process.env.KH_MOTOR ? 'dados' : path.join(path.dirname(EXE), 'dados'), '--modo', modo(), ...(pid ? ['--pid', String(pid)] : [])], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'], cwd: path.dirname(EXE) });
    const este = p; let fala = ''; p.stdin.on('error', () => {}); p.stderr?.on('data', b => { fala = (fala + b).slice(-600); });
    rl.createInterface({ input: p.stdout }).on('line', l => {
      if (este !== p) return;
      let x; try { x = JSON.parse(l); } catch { return; }
      if ('mouse' in x) { aoMouse(x.mouse); return; }
      if (x.diag) { diag = x.diag; return; }
      if (x.rec) { visto = Date.now(); aoRec(x.rec); return; }
      if (x.saque) { visto = Date.now(); aoSaque(x.saque); return; }
      if (x.golpes) { visto = Date.now(); aoGolpes(x.golpes); return; }
      dados = x;
      dados.luta.jogadores.forEach(j => { j.classe = classe(j.classe); }); for (const x of [...(dados.sala?.membros || []), ...(dados.sala?.candidatos || [])]) x.classe = classe(x.classe); if (dados.alvo) dados.alvo.classe = classe(dados.alvo.classe) || 'Inimigo';
      visto = Date.now(); erro = ''; if (dados.conectado) quedas = 0; aoLer(dados);
    });
    let fim = false; const caiu = m => { if (fim || este !== p) return; fim = true; falhas.push([new Date().toISOString().slice(11, 19), m, fala.trim()]); if (falhas.length > 5) falhas.shift(); dados = null; aoMouse(true); erro = 'O motor parou. ' + m; quedas++; if (!parado) setTimeout(ligar, Math.min(30000, 2000 * quedas)); };
    p.on('error', e => caiu(e.code === 'EACCES' || e.code === 'EPERM' ? 'O Windows ou o antivírus bloqueou o kinho-motor.exe.' : e.message)); p.on('exit', () => caiu('Tentando de novo.'));
  }
  // Se a leitura parar sem o programa fechar, ele e reiniciado. Conta voltas, e nao horas, para o PC suspenso nao contar.
  let quieto = 0, marca = 0; setInterval(() => {
    if (parado || !p || !dados) { quieto = 0; return; } if (visto !== marca) { marca = visto; quieto = 0; return; }
    if (++quieto < 5) return; quieto = 0; falhas.push([new Date().toISOString().slice(11, 19), 'A leitura travou e foi reiniciada.', '']); if (falhas.length > 5) falhas.shift(); matar(); dados = null; ligar();
  }, 1000).unref?.();
  const matar = () => { const v = p; p = null; try { v?.stdin.end(); v?.kill(); } catch {} };
  return {
    diag: () => ({ ...(diag || {}), erro, falhas, janela: dados?.janela, minimizado: dados?.minimizado, npcap: dados?.npcap, capturando: dados?.capturando, jogo: dados?.jogo, conectado: dados?.conectado, temNome: !!dados?.eu?.nome }),
    ligar, fechar: () => { parado = true; matar(); }, reiniciar: () => { matar(); dados = null; ligar(); },
    situacao() {
      if (erro) return { ok: false, texto: erro };
      if (!dados || Date.now() - visto > 8000) return { ok: false, texto: 'Ligando o motor.' };
      if (!dados.npcap) return { ok: false, npcap: true, texto: 'Falta instalar o Npcap, o programa gratuito que deixa o app ler os dados do jogo.' };
      if (!dados.jogo && !dados.conectado) return { ok: false, texto: diag?.processo ? 'O AION 2 está aberto, mas ainda não achei a janela dele.' : 'Esperando o AION 2 abrir.' };
      if (diag?.telaCheia) return { ok: false, texto: 'O jogo está em tela cheia, e por isso os painéis ficam atrás dele. No jogo, mude o modo de tela para janela sem borda.' };
      if (!dados.conectado) return { ok: false, texto: 'Jogo encontrado. Troque de mapa ou entre em uma luta para conectar.' };
      return { ok: true, texto: 'Conectado ao jogo.' };
    },
  };
};
module.exports.classe = classe;
