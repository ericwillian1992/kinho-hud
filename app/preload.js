const { contextBridge, ipcRenderer: i } = require('electron');
contextBridge.exposeInMainWorld('hud', {
  info: () => i.invoke('info'), catalogo: id => i.invoke('catalogo', id), obs: () => i.invoke('obs'), diagnostico: () => i.invoke('diagnostico'), testar: (p, t) => i.invoke('testar', p, t),
  enviar: (canal, ...a) => { if (['opcao', 'ligar', 'geral', 'acao', 'calibrar', 'apagar-regiao', 'posicoes', 'regiao', 'recortes', 'foto', 'captura-erro', 'captura-ok', 'npcap', 'obs-marcar', 'obs-copiar', 'altura', 'menu', 'fechar', 'fixar', 'usar-aion', 'abrir-app', 'pega', 'solta', 'tamanho', 'procurar', 'atualizar'].includes(canal)) i.send(canal, ...a); },
  ouvir: (canal, f) => { if (['estado', 'evento', 'historico', 'aviso', 'cortar', 'foto', 'calibrar', 'quadro', 'atualizacao', 'obs'].includes(canal)) i.on(canal, (_, ...a) => f(...a)); },
});
