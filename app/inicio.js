// Abre o app. Se uma atualizacao recem-instalada nao conseguir abrir, volta para a versao anterior.
const { app } = require('electron'), fs = require('fs'), path = require('path');
const pasta = path.join(app.getPath('userData'), 'atualizacao'), plano = path.join(pasta, 'plano.json');
function voltar() {
  const { desfazer, ler } = require('./lib/atualizar'), p = ler(plano); if (!p || !desfazer(pasta)) return false;
  fs.writeFileSync(path.join(pasta, 'falhou.json'), JSON.stringify({ motivo: `A versão ${p.para} não abriu direito, então voltei para a ${p.de}.` }));
  app.relaunch(); app.exit(0); return true;
}
let p = null; try { p = JSON.parse(fs.readFileSync(plano, 'utf8')); } catch {}
if (p && p.tentativas >= 2) voltar();
else {
  if (p) { p.tentativas++; fs.writeFileSync(plano, JSON.stringify(p));
    const caiu = e => { console.error(e); if (!fs.existsSync(plano) || !voltar()) console.error('erro depois do teste'); };
    process.on('uncaughtException', caiu); process.on('unhandledRejection', caiu);
  }
  try { require('./main'); } catch (e) { console.error(e); if (!p || !voltar()) { require('electron').dialog.showErrorBox('Kinho HUD', 'O app não abriu: ' + e.message); app.exit(1); } }
}
