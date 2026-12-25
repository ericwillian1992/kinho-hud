// Desenha skills e buffs. Guarda os elementos e so mexe no que muda, para os numeros correrem lisos.
class Skills {
  constructor(raiz, icones, solta) { this.r = raiz; this.ic = icones; this.solta = solta; this.el = new Map(); this.e = null; this.fantasma = false; }
  estado(e) {
    this.e = e; const L = e.itens.filter(x => this.solta ? x.k === this.solta : x.onde === 'barra'), ids = new Set(L.map(x => x.k));
    for (const [k, d] of this.el) if (!ids.has(k)) { d.remove(); this.el.delete(k); }
    this.r.style.setProperty('--col', e.colunas); this.L = L;
    L.forEach((x, i) => {
      let d = this.el.get(x.k);
      if (!d) {
        d = document.createElement('div'); d.className = this.solta && x.tipo === 'buff' ? 'cartao' : 'sk ' + x.tipo;
        d.innerHTML = '<div class="ic"><img alt=""><i class="som"></i><b class="ca"></b><b class="se"></b><b class="nv"></b><i class="tb"></i></div>' + (d.className === 'cartao' ? '<div class="tx"><span class="no"></span><span class="pi"></span></div><b class="gr"></b><div class="ba"><i></i></div>' : '');
        d.querySelector('img').src = this.ic[x.icone] || ''; d.title = x.nome; const no = d.querySelector('.no'); if (no) no.textContent = x.nome; this.el.set(x.k, d);
      }
      if (this.r.children[i] !== d) this.r.insertBefore(d, this.r.children[i] || null);
    });
    this.passo();
  }
  passo() {
    if (!this.e) return; const t = Date.now(), seg = ms => { const s = ms / 1000; return s >= 60 ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : s >= 3 ? String(Math.ceil(s)) : s.toFixed(1).replace('.', ','); };
    const poe = (d, c, v) => { const n = d.querySelector(c); if (n && n.textContent !== v) n.textContent = v; };
    for (const x of this.L) {
      const d = this.el.get(x.k); let resta = 0, parte = 0, tem = null, ver;
      if (x.tipo === 'buff') {
        resta = Math.max(0, x.fim - t); parte = resta / Math.max(1, x.fim - x.ini); ver = resta > 0; d.style.setProperty('--p', ver ? parte : 0);
        const n = ver ? x.pilhas : 0;
        if (d.className.startsWith('cartao')) { poe(d, '.gr', ver ? seg(resta) + 's' : ''); const p = d.querySelector('.pi'), h = x.max > 1 ? Array.from({ length: x.max }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('') : ''; if (p.dataset.h !== h) { p.dataset.h = h; p.innerHTML = h; } }
        else { poe(d, '.se', ver ? seg(resta) : ''); poe(d, '.ca', n > 1 ? String(n) : ''); }
      } else {
        let fim = x.fim, ini = x.ini;
        if (x.max) { const faltam = x.trava > t ? x.max : Math.min(x.max, Math.ceil(Math.max(0, x.cheia - t) / x.cada)); tem = x.max - faltam; fim = !faltam ? 0 : x.trava > t ? x.trava : x.cheia - (faltam - 1) * x.cada; ini = fim - x.cada; }
        resta = Math.max(0, fim - t); parte = resta ? Math.min(1, resta / Math.max(1, fim - ini)) : 0; const pronta = tem === null ? !resta : tem > 0;
        ver = this.e.quando === 'recarga' ? resta > 0 : this.e.quando === 'pronta' ? pronta : true;
        if (d.dataset.pr === '0' && pronta) { d.classList.remove('voltou'); void d.offsetWidth; d.classList.add('voltou'); }
        d.dataset.pr = pronta ? '1' : '0'; d.classList.toggle('fora', !pronta); d.style.setProperty('--p', parte);
        poe(d, '.se', resta ? seg(resta) : ''); poe(d, '.ca', tem === null ? '' : String(tem)); poe(d, '.nv', this.e.nivel && x.nivel ? 'Lv. ' + x.nivel : '');
      }
      d.classList.toggle('some', !ver && !this.fantasma); d.classList.toggle('fant', !ver && this.fantasma);
    }
  }
}
