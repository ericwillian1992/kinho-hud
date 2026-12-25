module.exports = {
  id: 'golpes', nome: 'Números', descricao: 'Seus golpes subindo na tela, com a cor mostrando se pegaram de costas ou de frente. Aparece depois do golpe.', usaMotor: true, livre: true, tamanho: [300, 280], regioes: [],
  opcoes: [
    { id: 'marca', nome: 'Costas e frente', tipo: 'escolha', valores: [['rotulo', 'Cor e palavra'], ['cor', 'Só a cor'], ['nada', 'Não marcar']], padrao: 'rotulo' },
    { id: 'habilidade', nome: 'Mostrar o nome da habilidade', tipo: 'liga', padrao: false },
    { id: 'so', nome: 'Mostrar golpes em', tipo: 'escolha', valores: [['todos', 'Jogadores e monstros'], ['pvp', 'Só jogadores']], padrao: 'todos' },
    { id: 'minimo', nome: 'Esconder dano menor que', tipo: 'numero', padrao: 0 },
    { id: 'tempo', nome: 'Mostrar dano contínuo', tipo: 'liga', padrao: false, dica: 'O dano contínuo não tem lado.' },
  ],
  criar(ctx) {
    return {
      aoGolpes(l) {
        const o = ctx.opcoes();
        const r = l.filter(g => (o.so === 'todos' || g.jogador) && (o.tempo || !g.tempo) && (g.errou || g.dano >= o.minimo));
        if (r.length) ctx.enviar({ golpes: r.slice(-12), marca: o.marca, habilidade: o.habilidade });
      },
      estado: () => ({ ligado: true }),
    };
  },
};
