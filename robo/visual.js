// 🎨 Visual do VARzeiro: telas 1080×1920 em HTML, fotografadas com o Chrome (Playwright).
// Estilo de telejornal: fundo azul-noite, marca vermelha, etiqueta colorida da editoria, manchete grande,
// foto ilustrativa com crédito e legenda da narração embaixo (acima da área que os botões do Reels/TikTok cobrem).
// Fonte: Archivo (Google Fonts, licença OFL), carregada na hora; sem internet, cai para Arial.
const fs = require('fs');
const os = require('os');
const path = require('path');

const LARGURA = 1080, ALTURA = 1920;
// VARzeiro: fundo de gramado à noite, marca verde e destaque amarelo (o nome 'vermelho' ficou do Giro 60: é a cor da marca)
const COR = { noite: '#0A2416', noite2: '#114029', vermelho: '#16A34A', amarelo: '#FACC15', branco: '#FFFFFF', cinza: '#B7D3C2' };
// cor da etiqueta de cada editoria (a que não estiver aqui usa o vermelho da marca)
const COR_EDITORIA = { 'brasileirao': '#16A34A', 'copas': '#2563EB', 'selecao': '#EAB308', 'mercado da bola': '#9333EA',
  'futebol internacional': '#0EA5E9', 'arbitragem': '#DC2626', 'futebol feminino': '#DB2777', 'resultados': '#F97316' };
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
const corEditoria = ed => COR_EDITORIA[norm(ed)] || COR.vermelho;
const arq = p => 'file://' + path.resolve(p);

// ------------------------------------------------------------------ CARTÕES de texto e números (07/12/2026)
// Editorias do config.yml → cartoes (no VARzeiro: arbitragem, ícone apito; no Giro 60: política e economia) não usam foto: foto de árbitro quase sempre é de
// alguém reconhecível ou de outro jogo, e era o que mais voltava do revisor. A tela vira um CARTÃO tipográfico:
// o número/dado principal (destaque) bem grande, a frase-chave (contexto), a manchete e um ícone simples. Sem foto,
// sem gastar cota de imagem. Ícones desenhados aqui mesmo (SVG), sem biblioteca nem arquivo.
const ICONES = {
  colunas: '<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="5" stroke-linejoin="round"><path d="M10 34 L50 12 L90 34 Z"/><path d="M18 40v38M34 40v38M50 40v38M66 40v38M82 40v38"/><path d="M8 86h84"/></svg>',
  grafico: '<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 88h78"/><path d="M22 88V62M42 88V48M62 88V56M82 88V30"/><path d="M18 46 L40 30 L58 38 L84 14"/><path d="M70 14h14v14"/></svg>',
  moeda: '<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="5"><circle cx="50" cy="50" r="38"/><text x="50" y="62" text-anchor="middle" font-size="32" font-weight="900" fill="currentColor" stroke="none" font-family="Archivo,Arial">R$</text></svg>',
  balanca: '<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M50 12v74M30 86h40M16 26h68"/><path d="M24 26 L12 54 h24 Z"/><path d="M76 26 L64 54 h24 Z"/></svg>',
  apito: '<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="5" stroke-linejoin="round"><circle cx="38" cy="58" r="24"/><path d="M50 36 h38 v16 h-24"/><circle cx="38" cy="58" r="6" fill="currentColor"/></svg>',
  cartoes: '<svg viewBox="0 0 100 100"><rect x="18" y="20" width="36" height="54" rx="5" fill="#FFD166" transform="rotate(-12 36 47)"/><rect x="46" y="26" width="36" height="54" rx="5" fill="#E63946" transform="rotate(10 64 53)"/></svg>',
};
// O ícone do cartão: pelo assunto, ou o padrão da editoria no config (puro, testável)
function iconeDoCartao(padrao, texto) {
  const t = norm(texto);
  if (/cartao (amarelo|vermelho)|cartoes|expuls/.test(t)) return 'cartoes';
  // ("juiz" fica de fora: no Varzeiro, juiz é o árbitro)
  if (/\b(stf|stj|tse|justica|julga\w*|tribunal|condena\w*)\b/.test(t)) return 'balanca';
  if (/r\$|\breais\b|salario|preco|imposto|tarifa|conta de luz/.test(t)) return 'moeda';
  if (/%|juros|inflacao|\bpib\b|selic|dolar|bolsa|\balta\b|queda|cresc/.test(t)) return 'grafico';
  return ICONES[padrao] ? padrao : 'grafico';
}
// A cena vira cartão? config.yml → cartoes: { editoria: ícone padrão } (ou lista de editorias). Devolve { icone } ou null.
function cartaoDaCena(cfg, cena) {
  if (!cena) return null;
  const mapa = Array.isArray((cfg || {}).cartoes) ? Object.fromEntries(cfg.cartoes.map(e => [e, 'grafico'])) : ((cfg || {}).cartoes || {});
  const ed = Object.keys(mapa).find(k => norm(k) === norm(cena.editoria));
  if (!ed) return null;
  return { icone: iconeDoCartao(mapa[ed], [cena.destaque, cena.contexto, cena.tela].join(' ')) };
}
// tamanho do número grande do cartão: quanto mais longo o texto, menor (nunca estoura a largura)
const tamCartao = d => { const n = String(d || '').length; return n <= 8 ? 190 : n <= 12 ? 150 : n <= 18 ? 112 : 88; };
const CSS_CARTAO = `
body.cartao{background:radial-gradient(circle at 50% 28%, var(--cor) 0%, rgba(0,0,0,0) 62%), linear-gradient(160deg, ${COR.noite2} 0%, ${COR.noite} 55%, #071428 100%)}
.icone{position:absolute;left:50%;top:330px;width:240px;height:240px;margin-left:-120px;color:#fff;z-index:1}
.icone svg{width:100%;height:100%;display:block}
body.cartao .destaque{left:60px;right:60px;top:610px;max-width:none;text-align:center;background:none;color:${COR.amarelo};box-shadow:none;
  padding:0;line-height:1;transform-origin:center center;text-shadow:0 10px 40px rgba(0,0,0,.45)}
.contexto{position:absolute;left:80px;right:80px;top:840px;height:130px;display:flex;align-items:flex-start;justify-content:center;
  text-align:center;font-size:48px;font-weight:700;line-height:1.15;color:${COR.cinza};z-index:2}
body.cartao .manchete{top:990px;height:320px}
`;

// Frase de baixo da tela final. Giro: "checados em 2 veículos"; placar: de onde vêm os resultados ("Fonte: ESPN").
const subFechamento = d => d.fonteFinal
  ? `Placares do futebol.<br>${esc(d.fonteFinal)}.`
  : `Notícias e resultados do futebol.<br>Checados em 2 veículos, todo dia ${esc(d.rotulo || 'às 12h30')}.`;
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, x => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[x]));
// Números e a palavra entre *asteriscos* ficam em amarelo (o "60" do nome do canal não é dado: fica como está)
const destacar = s => esc(s).replace(/\*([^*]+)\*/g, '<b class="am">$1</b>').replace(/\b(\d+(?:[.,]\d+)*(?:\s?%)?)/gi, '<b class="am">$1</b>');

// ------------------------------------------------------------------ peças comuns
function cabeca() {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
@import url('https://fonts.googleapis.com/css2?family=Archivo:wght@500;700;800;900&display=block');
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${LARGURA}px;height:${ALTURA}px;overflow:hidden}
body{font-family:Archivo,'Liberation Sans',Arial,sans-serif;color:${COR.branco};position:relative;
  background:linear-gradient(160deg, ${COR.noite2} 0%, ${COR.noite} 55%, #071428 100%)}
.am{color:${COR.amarelo}}
.faixa{position:absolute;left:0;right:0;top:0;height:8px;background:${COR.vermelho}}
.logo{position:absolute;display:flex;align-items:center;gap:0;font-weight:900;letter-spacing:1px}
.logo .g{background:${COR.vermelho};color:#fff;border-radius:14px 0 0 14px;padding:6px 18px 6px 22px}
.logo .n{background:#fff;color:${COR.vermelho};border-radius:0 14px 14px 0;padding:6px 18px}
.data{position:absolute;right:60px;top:78px;font-size:34px;font-weight:600;color:${COR.cinza};text-align:right}
.pontos{position:absolute;left:60px;top:190px;display:flex;gap:14px}
.pontos i{display:block;width:70px;height:10px;border-radius:5px;background:rgba(255,255,255,.18)}
.pontos i.feito{background:rgba(255,255,255,.55)}
.pontos i.agora{background:${COR.vermelho}}
.etiqueta{position:absolute;left:60px;top:240px;font-size:38px;font-weight:800;text-transform:uppercase;letter-spacing:2px;
  padding:10px 26px;border-radius:10px}
.manchete{position:absolute;left:60px;right:60px;top:320px;height:300px;display:flex;align-items:center}
.manchete div{font-size:92px;font-weight:900;line-height:1.04;letter-spacing:-1px}
.foto{position:absolute;left:60px;right:60px;top:650px;height:700px;border-radius:28px;overflow:hidden;background:${COR.noite2};
  box-shadow:0 24px 60px rgba(0,0,0,.45)}
.foto img{width:100%;height:100%;object-fit:cover;display:block}
.foto .credito{position:absolute;left:0;right:0;bottom:0;padding:14px 22px;font-size:26px;font-weight:500;color:#fff;
  background:linear-gradient(transparent, rgba(0,0,0,.7))}
.foto .credito{display:flex;justify-content:space-between;gap:20px}
.foto .credito b{font-weight:800;white-space:nowrap}
.destaque{position:absolute;left:34px;top:34px;max-width:880px;background:${COR.amarelo};color:${COR.noite};font-size:92px;font-weight:900;
  line-height:1;padding:16px 30px;border-radius:18px;box-shadow:0 14px 40px rgba(0,0,0,.45);letter-spacing:-1px}
.semfoto{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:230px;font-weight:900;opacity:.25}
.legenda{position:absolute;left:60px;right:60px;top:1385px;height:220px;display:flex;align-items:center;justify-content:center}
.legenda div{font-size:64px;font-weight:800;line-height:1.12;text-align:center;background:rgba(7,20,40,.82);
  border-left:10px solid ${COR.vermelho};padding:18px 30px;border-radius:12px}
</style></head><body><div class="faixa"></div>`;
}
const logo = (x, y, tamanho) => `<div class="logo" style="left:${x}px;top:${y}px;font-size:${tamanho}px"><span class="g">VAR</span><span class="n">zeiro</span></div>`;
// Diminui a fonte até o texto caber na caixa, DEPOIS de as fontes carregarem (senão mede com a fonte errada)
const AJUSTE = `<script>
const caber = () => document.querySelectorAll('[data-caber]').forEach(caixa => {
  const t = caixa.firstElementChild; let tam = parseFloat(getComputedStyle(t).fontSize);
  while ((t.scrollWidth > caixa.clientWidth || t.scrollHeight > caixa.clientHeight) && tam > 28) { tam -= 3; t.style.fontSize = tam + 'px'; }
});
const pronto = () => { caber(); document.body.dataset.pronto = '1'; };
window.addEventListener('load', () => {
  const espera = Promise.all(['900 80px Archivo', '800 60px Archivo', '600 30px Archivo'].map(f => document.fonts.load(f).catch(() => null)));
  Promise.race([espera.then(() => document.fonts.ready), new Promise(r => setTimeout(r, 8000))]).then(pronto, pronto);
});
</script></body></html>`;

// ------------------------------------------------------------------ telas
// tipo: 'gancho' | 'cena' | 'fechamento'
// dados: { tela, legenda, imagem (jpg), credito, editoria, indice (1, 2…), total, rotulo (ex.: "ter., 24/11 · manhã") }
function htmlTela(tipo, dados) {
  let h = cabeca();
  if (tipo === 'fechamento') {
    h += logo(190, 560, 150);
    h += `<div class="manchete" data-caber style="top:860px;height:260px;justify-content:center;text-align:center"><div style="font-size:96px">${destacar(dados.tela || 'Siga o *VARzeiro*')}</div></div>`;
    h += `<div style="position:absolute;left:80px;right:80px;top:1170px;text-align:center;font-size:44px;font-weight:600;color:${COR.cinza};line-height:1.3">` +
      subFechamento(dados) + '</div>';
    if (dados.legenda) h += `<div class="legenda" data-caber style="top:1420px"><div>${destacar(dados.legenda)}</div></div>`;
    return h + AJUSTE;
  }
  h += logo(60, 60, 64);
  h += `<div class="data">${esc(dados.rotulo || '')}</div>`;
  if (tipo === 'cena' && dados.total) {
    h += '<div class="pontos">' + Array.from({ length: dados.total }, (_, i) =>
      `<i class="${i + 1 < dados.indice ? 'feito' : i + 1 === dados.indice ? 'agora' : ''}"></i>`).join('') + '</div>';
  }
  const etiqueta = tipo === 'gancho' ? (dados.serie || '') : dados.editoria;
  if (etiqueta) h += `<div class="etiqueta" style="background:${tipo === 'gancho' ? COR.vermelho : corEditoria(dados.editoria)}">${esc(etiqueta)}</div>`;
  h += `<div class="manchete" data-caber><div>${destacar(dados.tela)}</div></div>`;
  // destaque: o dado mais forte da notícia (número ou até 3 palavras), grande, em amarelo, sobre a foto
  // fonte: os veículos que confirmaram a notícia (o diferencial do canal aparecendo na tela)
  // texto longo diminui (até 12 letras: 92 px; até 20: 70 px; mais que isso: 54 px) para nunca estourar a foto
  const tamDestaque = String(dados.destaque || '').length <= 12 ? '' : String(dados.destaque).length <= 20 ? ' style="font-size:70px"' : ' style="font-size:54px"';
  const destaque = dados.destaque ? `<div class="destaque"${tamDestaque}>${esc(dados.destaque)}</div>` : '';
  const fonte = dados.fonte ? `<b>Fonte: ${esc(dados.fonte)}</b>` : '';
  // cartão de texto e números (07/12/2026, do Giro 60): no lugar da foto, ícone + número grande + frase-chave, na cor da editoria
  if (dados.cartao) {
    h += `<div class="foto" style="background:${corEditoria(dados.editoria)};display:flex;flex-direction:column;align-items:center;justify-content:center;gap:28px;text-align:center;padding:40px">` +
      `<div style="color:#fff">${(ICONES[dados.cartao.icone] || ICONES.grafico).replace('<svg ', '<svg width="200" height="200" ')}</div>` +
      (dados.destaque ? `<div style="font-size:${Math.min(150, tamCartao(dados.destaque))}px;font-weight:900;line-height:1;color:${COR.amarelo}">${esc(dados.destaque)}</div>` : '') +
      (dados.contexto ? `<div style="font-size:44px;font-weight:700;line-height:1.15">${esc(dados.contexto)}</div>` : '') +
      (fonte ? '<div class="credito"><span></span>' + fonte + '</div>' : '') + '</div>';
    if (dados.legenda) h += `<div class="legenda" data-caber><div>${destacar(dados.legenda)}</div></div>`;
    return h + AJUSTE;
  }
  h += '<div class="foto">' + (dados.imagem
    ? `<img src="${arq(dados.imagem)}"><div class="credito"><span>Imagem ilustrativa${dados.credito ? ' · ' + esc(dados.credito) : ''}</span>${fonte}</div>`
    : `<div class="semfoto" style="color:${corEditoria(dados.editoria)}">${tipo === 'cena' ? dados.indice : 'VAR'}</div>${fonte ? '<div class="credito"><span></span>' + fonte + '</div>' : ''}`) + destaque + '</div>';
  if (dados.legenda) h += `<div class="legenda" data-caber><div>${destacar(dados.legenda)}</div></div>`;
  return h + AJUSTE;
}

// ------------------------------------------------------------------ telas ANIMADAS (28/11/2026)
// Mesma cara das telas paradas, mas cada cena é uma página com setT(t) (t em segundos desde o começo da cena):
// manchete entra palavra por palavra, foto entra e troca com transição e zoom lento, destaque "estoura" e o número conta,
// barra de progresso anda e a LEGENDA acende a palavra que está sendo falada. robo/animacao.js filma quadro a quadro.

// Palavras da manchete, com o destaque amarelo dos números e do *trecho entre asteriscos* (puro, testável)
function palavrasDaManchete(tela) {
  const saida = [];
  let dentro = false;
  for (const bruto of String(tela || '').split(/\s+/).filter(Boolean)) {
    let p = bruto;
    const abre = p.startsWith('*'), fecha = p.endsWith('*');
    p = p.replace(/^\*|\*$/g, '');
    if (abre) dentro = true;
    const am = dentro || (/\d/.test(p) && !/^60\b/.test(p));
    saida.push({ p, am });
    if (fecha) dentro = false;
  }
  return saida;
}

// Tela cheia (28/11/2026, pedido do Igor: "a foto no meio parece fraco"): imagem ocupando a tela toda com zoom lento,
// escurecida em cima (marca e editoria) e embaixo (manchete e legenda), que ficam por cima dela.
const CSS_CHEIA = `
.foto{left:0;right:0;top:0;height:${ALTURA}px;border-radius:0;box-shadow:none;z-index:0}
.sombra{position:absolute;left:0;right:0;z-index:1;pointer-events:none}
.sombra.cima{top:0;height:560px;background:linear-gradient(rgba(7,20,40,.88),rgba(7,20,40,0))}
.sombra.baixo{top:760px;bottom:0;background:linear-gradient(rgba(7,20,40,0),rgba(7,20,40,.78) 30%,rgba(7,20,40,.94))}
.logo,.data,.pontos,.etiqueta,.manchete,.legenda,.destaque,.fonte,.credito-ia{z-index:2}
.manchete{top:960px;height:340px;align-items:flex-end}
.manchete div{text-shadow:0 6px 30px rgba(0,0,0,.55)}
.destaque{position:absolute;left:60px;top:700px}
.fonte{position:absolute;left:60px;top:1318px;font-size:30px;font-weight:800;color:${COR.amarelo};opacity:0;letter-spacing:.5px}
.credito-ia{position:absolute;right:60px;top:130px;font-size:24px;font-weight:600;color:rgba(255,255,255,.8);text-align:right}
.data{z-index:2}
`;

const CSS_ANIM = `
.w{display:inline-block;will-change:transform,opacity;opacity:0}
.foto .fx{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0;will-change:transform,opacity}
.foto .credito{z-index:2}
.destaque{z-index:3;transform-origin:left top;opacity:0}
.pontos i{position:relative;overflow:hidden}
.pontos i.agora{background:rgba(255,255,255,.18)}
.pontos i b{position:absolute;left:0;top:0;bottom:0;width:0;background:${COR.vermelho}}
#legt{font-size:64px;font-weight:800;line-height:1.14;text-align:center;background:rgba(7,20,40,.86);
  border-left:10px solid ${COR.vermelho};padding:18px 30px;border-radius:12px}
#legt .lw{display:inline-block}
#legt .lw.f{opacity:.5}
#legt .lw.a{color:${COR.noite};background:${COR.amarelo};border-radius:10px;padding:0 .1em;margin:0 -.04em}
`;

// O roteiro da animação que roda dentro da página (as funções de robo/animacao.js são coladas aqui)
const SCRIPT_ANIM = (contagemFn) => `
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const easeOut=x=>1-Math.pow(1-clamp(x),3);
const easeBack=x=>{x=clamp(x);const c1=1.7,c3=c1+1;return 1+c3*Math.pow(x-1,3)+c1*Math.pow(x-1,2);};
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const escH=s=>String(s).replace(/[&<>"]/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[x]));
const contagem=${contagemFn};
function entra(el,t0,t,dy=40,dur=.35,dx=0){ if(!el)return; const p=easeOut((t-t0)/dur); el.style.opacity=p;
  el.style.transform='translate('+((1-p)*dx)+'px,'+((1-p)*dy)+'px)'; }
let legAtual=-1;
function legenda(t){
  const ls=C.legendas, box=$('#legt'); if(!box||!ls.length) return;
  let i=ls.findIndex(l=>t>=l.inicio&&t<l.fim); if(i<0) i=t<ls[0].inicio?0:ls.length-1;
  if(i!==legAtual){ legAtual=i;
    box.innerHTML=ls[i].palavras.map(w=>'<span class="lw">'+escH(w[0])+'</span>').join(' ');
    box.style.fontSize=''; let tam=parseFloat(getComputedStyle(box).fontSize); const cx=$('#leg');
    while((box.scrollWidth>cx.clientWidth||box.offsetHeight>cx.clientHeight)&&tam>30){tam-=3;box.style.fontSize=tam+'px';} }
  const ws=ls[i].palavras; $$('#legt .lw').forEach((el,k)=>{const w=ws[k]; el.className='lw'+(t>=w[1]&&t<w[2]?' a':(t<w[1]?' f':''));});
}
function fotos(t){
  const imgs=$$('.fx'); let atual=0;
  imgs.forEach((im,k)=>{ const f=C.fotos[k]; if(!f) return;
    const op=k===0?easeOut((t+.35)/.35):(t<f.inicio?0:easeOut((t-f.inicio)/.3)); im.style.opacity=op;
    const p=clamp((t-f.inicio)/Math.max(.5,f.fim-f.inicio+.3)); const s=k%2?1.13-.1*p:1.03+.1*p;
    im.style.transform='scale('+s.toFixed(4)+')'; if(t>=f.inicio) atual=k; });
  const cr=$('#cred'); if(cr&&C.fotos[atual]) cr.textContent=C.fotos[atual].ia?'Imagem gerada por IA':(C.fotos[atual].video?'Vídeo ilustrativo':'Imagem ilustrativa')+(C.fotos[atual].credito?' · '+C.fotos[atual].credito:'');
}
// vídeo de fundo: a cada quadro vai para o instante certo e espera a imagem chegar. Continua de onde parou na tela anterior
// (f.desde: a abertura e a notícia 1 dividem o clipe) e, se o clipe acabar, fica no último quadro (o zoom segue):
// até 10/12/2026 voltava ao começo em loop e a mesma cena aparecia repetida.
function videos(t){
  return Promise.all($$('video.fx').map(vd=>{ const k=$$('.fx').indexOf(vd), f=C.fotos[k]; if(!f||!vd.duration) return null;
    const alvo=Math.min((f.desde||0)+Math.max(0,t-f.inicio),Math.max(0,vd.duration-.1)); if(Math.abs(vd.currentTime-alvo)<.001) return null;
    return new Promise(ok=>{ const fim=()=>{vd.removeEventListener('seeked',fim);ok();}; vd.addEventListener('seeked',fim); setTimeout(fim,1500); vd.currentTime=alvo; }); }));
}
window.setT=function(t){
  if(C.tipo==='fechamento'){
    const lg=$('.logo'); if(lg){const p=easeBack(t/.5); lg.style.transform='scale('+(.7+.3*p)+')'; lg.style.opacity=clamp(t/.25);}
    $$('.w').forEach((w,i)=>entra(w,.25+i*.06,t,36)); entra($('#sub'),.6,t,30); legenda(t); return;
  }
  entra($('.etiqueta'),0,t,0,.3,-60);
  $$('.w').forEach((w,i)=>entra(w,.08+i*.045,t,36,.32));
  const ft=$('.foto'); if(ft){ft.style.opacity=easeOut((t+.15)/.3);}
  fotos(t);
  const dt=$('.destaque'); if(dt&&C.destaque){ const t0=C.tipo==='gancho'?.6:.45; const p=easeBack((t-t0)/.35);
    dt.style.opacity=clamp((t-t0)/.12); dt.style.transform='scale('+(.6+.4*p)+') rotate('+((1-clamp((t-t0)/.35))*-4)+'deg)';
    dt.textContent=contagem(C.destaque,(t-t0)/.9); }
  const fo=$('#fonte'); if(fo) fo.style.opacity=clamp((t-.6)/.3);
  const ic=$('.icone'); if(ic){ const p=easeBack((t-.1)/.4); ic.style.opacity=clamp((t-.1)/.2)*.92; ic.style.transform='scale('+(.5+.5*p)+')'; }
  entra($('#ctx'),.9,t,30);
  const bar=$('.pontos i.agora b'); if(bar) bar.style.width=(clamp(t/C.duracao)*100)+'%';
  legenda(t);
  return videos(t);
};
window.addEventListener('load',()=>{
  const pronto=()=>{ document.querySelectorAll('[data-caber]').forEach(caixa=>{ const t=caixa.firstElementChild;
      let tam=parseFloat(getComputedStyle(t).fontSize);
      while((t.scrollWidth>caixa.clientWidth||t.scrollHeight>caixa.clientHeight)&&tam>28){tam-=3;t.style.fontSize=tam+'px';} });
    const vids=$$('video.fx').map(vd=>vd.readyState>=2?null:new Promise(ok=>{vd.addEventListener('loadeddata',ok,{once:true});vd.addEventListener('error',ok,{once:true});setTimeout(ok,10000);}));
    Promise.all(vids).then(()=>window.setT(0)).then(()=>{ document.body.dataset.pronto='1'; }); };
  const espera=Promise.all(['900 80px Archivo','800 60px Archivo','600 30px Archivo'].map(f=>document.fonts.load(f).catch(()=>null)));
  Promise.race([espera.then(()=>document.fonts.ready),new Promise(r=>setTimeout(r,8000))]).then(pronto,pronto);
});`;

// cena: { tipo, duracao, legendas: [{ inicio, fim, palavras: [{ p, inicio, fim }] }], fotos: [{ arquivo, credito, inicio, fim }],
//         dados: { tela, editoria, destaque, fonte, indice, total, rotulo, serie } }
function htmlAnimado(cena) {
  const d = cena.dados || {}, tipo = cena.tipo;
  let h = cabeca().replace('</style>', CSS_ANIM + (cena.tipo === 'fechamento' ? '' : CSS_CHEIA) + '</style>');
  const manchete = palavrasDaManchete(d.tela || (tipo === 'fechamento' ? 'Siga o *VARzeiro*' : ''))
    .map(w => `<span class="w${w.am ? ' am' : ''}">${esc(w.p)}</span>`).join(' ');
  if (tipo === 'fechamento') {
    h += logo(190, 560, 150);
    h += `<div class="manchete" data-caber style="top:860px;height:260px;justify-content:center;text-align:center"><div style="font-size:96px">${manchete}</div></div>`;
    h += `<div id="sub" style="position:absolute;left:80px;right:80px;top:1170px;text-align:center;font-size:44px;font-weight:600;color:${COR.cinza};line-height:1.3;opacity:0">` +
      subFechamento(d) + '</div>';
  } else {
    h += logo(60, 60, 64);
    h += `<div class="data">${esc(d.rotulo || '')}</div>`;
    if (tipo === 'cena' && d.total) h += '<div class="pontos">' + Array.from({ length: d.total }, (_, i) =>
      i + 1 < d.indice ? '<i class="feito"></i>' : i + 1 === d.indice ? '<i class="agora"><b></b></i>' : '<i></i>').join('') + '</div>';
    const etiqueta = tipo === 'gancho' ? (d.serie || '') : d.editoria;
    if (etiqueta) h += `<div class="etiqueta" style="opacity:0;background:${tipo === 'gancho' ? COR.vermelho : corEditoria(d.editoria)}">${esc(etiqueta)}</div>`;
    h += `<div class="manchete" data-caber><div>${manchete}</div></div>`;
    if (d.cartao) {
      // CARTÃO (07/12/2026, do Giro 60): ícone, número grande, frase-chave e manchete, sem foto
      h = h.replace('</style>', CSS_CARTAO + '</style>').replace('<body>', `<body class="cartao" style="--cor:${corEditoria(d.editoria)}aa">`);
      h += `<div class="icone" style="opacity:0">${ICONES[d.cartao.icone] || ICONES.grafico}</div>` +
        (d.contexto ? `<div class="contexto" id="ctx" style="opacity:0">${esc(d.contexto)}</div>` : '') +
        (d.fonte ? `<div class="fonte" id="fonte">Fonte: ${esc(d.fonte)}</div>` : '') +
        (d.destaque ? `<div class="destaque" style="font-size:${tamCartao(d.destaque)}px">${esc(d.destaque)}</div>` : '');
    } else {
    const tamDestaque = String(d.destaque || '').length <= 12 ? '' : String(d.destaque).length <= 20 ? ' style="font-size:70px"' : ' style="font-size:54px"';
    const fotos = (cena.fotos || []).map(f => f.video
      ? `<video class="fx" src="${arq(f.arquivo)}" muted playsinline preload="auto"></video>`
      : `<img class="fx" src="${arq(f.arquivo)}">`).join('');
    h += `<div class="foto" style="opacity:0">` + (fotos ||
      `<div class="semfoto" style="color:${corEditoria(d.editoria)}">${tipo === 'cena' ? d.indice : 'VAR'}</div>`) + '</div>' +
      '<div class="sombra cima"></div><div class="sombra baixo"></div>' +
      `<div class="credito-ia" id="cred">${fotos ? 'Imagem ilustrativa' : ''}</div>` +
      (d.fonte ? `<div class="fonte" id="fonte">Fonte: ${esc(d.fonte)}</div>` : '') +
      (d.destaque ? `<div class="destaque"${tamDestaque}>${esc(d.destaque)}</div>` : '');
    }
  }
  h += `<div class="legenda" id="leg"${tipo === 'fechamento' ? ' style="top:1420px"' : ''}><div id="legt"></div></div>`;
  const dados = { tipo, duracao: cena.duracao, destaque: d.destaque || '',
    legendas: (cena.legendas || []).map(l => ({ inicio: l.inicio, fim: l.fim, palavras: l.palavras.map(w => [w.p, w.inicio, w.fim]) })),
    fotos: (cena.fotos || []).map(f => ({ inicio: f.inicio, fim: f.fim, desde: f.desde || 0, credito: f.credito || '', ia: !!f.ia, video: !!f.video })) };
  const { contagem } = require('./animacao');
  return h + '<script>window.C=' + JSON.stringify(dados).replace(/</g, '\\u003c') + ';' + SCRIPT_ANIM(contagem.toString()) + '</script></body></html>';
}

// ------------------------------------------------------------------ renderização
// O servidor do GitHub (ubuntu-latest) já vem com o Google Chrome; aqui só apontamos para ele.
const CHROME = process.env.CHROME_PATH || ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));
async function abrirNavegador() {
  const { chromium } = require('playwright-core');
  if (!CHROME) throw new Error('Chrome não encontrado no servidor (defina CHROME_PATH)');
  return chromium.launch({ executablePath: CHROME, args: ['--allow-file-access-from-files', '--disable-web-security'] });
}
// Gera um PNG de cada tela. telas = [{ html, destino }]
async function renderizar(telas) {
  const nav = await abrirNavegador();
  try {
    const pag = await nav.newPage({ viewport: { width: LARGURA, height: ALTURA } });
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'giro-html-'));
    for (const [i, t] of telas.entries()) {
      const html = path.join(pasta, 'tela' + i + '.html');
      fs.writeFileSync(html, t.html);
      await pag.goto('file://' + html);
      await pag.waitForFunction(() => document.body.dataset.pronto === '1', null, { timeout: 20000 });
      fs.mkdirSync(path.dirname(t.destino), { recursive: true });
      await pag.screenshot({ path: t.destino, type: 'png' });
    }
  } finally { await nav.close(); }
  return telas.map(t => t.destino);
}

// ------------------------------------------------------------------ CARTÃO DE PLACAR (07/12/2026, edições de placar)
// Isolado do resto do visual de propósito (para juntar fácil com as mudanças de imagem do Giro 60).
// Só TEXTO: nome do time, placar grande, competição. Nada de escudo, logo ou foto (marca registrada dos clubes).
// cena: { tipo: 'gancho'|'cena', duracao, legendas: [{ inicio, fim, palavras: [{ p, inicio, fim }] }],
//         dados: { rotulo, placar: { titulo, subtitulo, jogos: [{ mandante, visitante, gols_mandante, gols_visitante, penaltis }] } } }
// opcoes.parado = true: a tela fica pronta já no estado final (caminho das telas paradas, sem animação); legenda = dados.legenda.
const POR_PAGINA = 7;
// os jogos em páginas de até 7 (cada página fica uma fatia igual do tempo da cena) — puro, testável
function paginasDoPlacar(jogos, porPagina = POR_PAGINA) {
  const saida = [];
  for (let i = 0; i < (jogos || []).length; i += porPagina) saida.push(jogos.slice(i, i + porPagina));
  return saida.length ? saida : [[]];
}
const CSS_PLACAR = `
.pl-titulo{position:absolute;left:60px;right:60px;top:200px;font-size:76px;font-weight:900;line-height:1.05;color:${COR.branco};opacity:0}
.pl-sub{position:absolute;left:60px;right:60px;top:300px;font-size:38px;font-weight:600;color:${COR.cinza};opacity:0}
.pl-lista{position:absolute;left:50px;right:50px;top:390px;height:960px;display:flex;flex-direction:column;justify-content:center;gap:16px}
.pl-pag{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:center;gap:18px;opacity:0}
.pl-jogo{display:grid;grid-template-columns:1fr 250px 1fr;align-items:center;background:rgba(255,255,255,.07);border-radius:22px;
  padding:18px 22px;min-height:112px;opacity:0;will-change:transform,opacity;border-left:8px solid ${COR.vermelho}}
.pl-time{font-size:42px;font-weight:800;line-height:1.05;overflow:hidden}
.pl-time.m{text-align:right;padding-right:22px}
.pl-time.v{text-align:left;padding-left:22px}
.pl-time.venceu{color:${COR.branco}}
.pl-time.perdeu{color:${COR.cinza}}
.pl-placar{text-align:center;font-size:78px;font-weight:900;color:${COR.amarelo};letter-spacing:-1px;line-height:1}
.pl-placar small{display:block;font-size:26px;font-weight:700;color:${COR.cinza};letter-spacing:0;margin-top:6px}
.pl-grande .pl-jogo{min-height:260px;grid-template-columns:1fr 330px 1fr}
.pl-grande .pl-time{font-size:62px}
.pl-grande .pl-placar{font-size:130px}
.pl-fonte{position:absolute;left:60px;right:60px;top:1355px;font-size:28px;font-weight:700;color:${COR.cinza};text-align:right;opacity:.85}
#legt{font-size:60px;font-weight:800;line-height:1.14;text-align:center;background:rgba(7,20,40,.86);
  border-left:10px solid ${COR.vermelho};padding:18px 30px;border-radius:12px}
#legt .lw{display:inline-block}
#legt .lw.f{opacity:.5}
#legt .lw.a{color:${COR.noite};background:${COR.amarelo};border-radius:10px;padding:0 .1em;margin:0 -.04em}
`;
function linhaDoCartao(j) {
  const m = Number(j.gols_mandante), v = Number(j.gols_visitante);
  const pen = j.penaltis ? `<small>pên. ${esc(j.penaltis.mandante)} x ${esc(j.penaltis.visitante)}</small>` : '';
  const ganhou = j.penaltis ? (j.penaltis.mandante > j.penaltis.visitante ? 'm' : 'v') : (m > v ? 'm' : m < v ? 'v' : '');
  const cl = lado => ganhou ? (ganhou === lado ? ' venceu' : ' perdeu') : '';
  return `<div class="pl-jogo"><div class="pl-time m${cl('m')}">${esc(j.mandante)}</div>` +
    `<div class="pl-placar">${esc(m)} x ${esc(v)}${pen}</div><div class="pl-time v${cl('v')}">${esc(j.visitante)}</div></div>`;
}
function htmlPlacar(cena, opcoes = {}) {
  const d = cena.dados || {}, pl = d.placar || {};
  const paginas = paginasDoPlacar(pl.jogos || []);
  let h = cabeca().replace('</style>', CSS_PLACAR + '</style>');
  h += logo(60, 60, 64) + `<div class="data">${esc(d.rotulo || '')}</div>`;
  h += `<div class="pl-titulo">${esc(pl.titulo || '')}</div><div class="pl-sub">${esc(pl.subtitulo || '')}</div>`;
  h += `<div class="pl-lista${cena.tipo === 'gancho' ? ' pl-grande' : ''}">` +
    paginas.map(pg => '<div class="pl-pag">' + pg.map(linhaDoCartao).join('') + '</div>').join('') + '</div>';
  h += `<div class="pl-fonte">Fonte: ${esc(pl.fonte || 'ESPN')}</div>`;
  h += `<div class="legenda" id="leg"><div id="legt">${opcoes.parado ? destacar(d.legenda || '') : ''}</div></div>`;
  const dados = { duracao: cena.duracao || 1, parado: !!opcoes.parado, paginas: paginas.length,
    legendas: (cena.legendas || []).map(l => ({ inicio: l.inicio, fim: l.fim, palavras: l.palavras.map(w => [w.p, w.inicio, w.fim]) })) };
  return h + '<script>window.C=' + JSON.stringify(dados).replace(/</g, '\\u003c') + `;
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)), easeOut=x=>1-Math.pow(1-clamp(x),3);
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const escH=s=>String(s).replace(/[&<>"]/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[x]));
let legAtual=-1;
function legenda(t){ const ls=C.legendas, box=$('#legt'); if(!ls.length) return;
  let i=ls.findIndex(l=>t>=l.inicio&&t<l.fim); if(i<0) i=t<ls[0].inicio?0:ls.length-1;
  if(i!==legAtual){ legAtual=i; box.innerHTML=ls[i].palavras.map(w=>'<span class="lw">'+escH(w[0])+'</span>').join(' ');
    box.style.fontSize=''; let tam=parseFloat(getComputedStyle(box).fontSize); const cx=$('#leg');
    while((box.scrollWidth>cx.clientWidth||box.offsetHeight>cx.clientHeight)&&tam>30){tam-=3;box.style.fontSize=tam+'px';} }
  const ws=ls[i].palavras; $$('#legt .lw').forEach((el,k)=>{const w=ws[k]; el.className='lw'+(t>=w[1]&&t<w[2]?' a':(t<w[1]?' f':''));}); }
window.setT=function(t){
  if(C.parado) t=1e6;
  [$('.pl-titulo'),$('.pl-sub')].forEach((el,i)=>{ if(!el)return; const p=easeOut((t-i*.12)/.35); el.style.opacity=p; el.style.transform='translateX('+((1-p)*-60)+'px)'; });
  const fatia=C.duracao/C.paginas, pg=C.parado?0:Math.min(C.paginas-1,Math.floor(t/fatia));
  $$('.pl-pag').forEach((el,k)=>{ el.style.opacity=k===pg?1:0;
    const t0=C.parado?-9:k*fatia+.15; [...el.children].forEach((row,i)=>{ const p=easeOut((t-t0-i*.09)/.35);
      row.style.opacity=p; row.style.transform='translateX('+((1-p)*80)+'px)'; }); });
  if(!C.parado) legenda(t);
};
window.addEventListener('load',()=>{
  const caber=()=>$$('.pl-time').forEach(el=>{ let tam=parseFloat(getComputedStyle(el).fontSize);
    while((el.scrollWidth>el.clientWidth||el.scrollHeight>el.clientHeight*1.02)&&tam>24){tam-=2;el.style.fontSize=tam+'px';} });
  const pronto=()=>{ $$('.pl-pag').forEach(p=>p.style.opacity=1); caber(); window.setT(0); document.body.dataset.pronto='1'; };
  const espera=Promise.all(['900 80px Archivo','800 60px Archivo','600 30px Archivo'].map(f=>document.fonts.load(f).catch(()=>null)));
  Promise.race([espera.then(()=>document.fonts.ready),new Promise(r=>setTimeout(r,8000))]).then(pronto,pronto);
});</script></body></html>`;
}

module.exports = { LARGURA, ALTURA, COR, htmlTela, htmlAnimado, htmlPlacar, paginasDoPlacar, palavrasDaManchete, renderizar, abrirNavegador, destacar, corEditoria,
  cartaoDaCena, iconeDoCartao, ICONES, subFechamento };
