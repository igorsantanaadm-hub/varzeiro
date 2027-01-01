// 📰 O que é só do VARZEIRO no vídeo longo em tela cheia: cores, regras das cenas e o cartão da direita (número, fato e fontes) e o placar.
const r = require('../regras'), { COR, corEditoria } = require('../visual');
const EST = { escuro: COR.noite, ouro: COR.amarelo, lacre: COR.vermelho, agua: '#2563EB', claro: COR.cinza, fonte_titulo: 'Archivo' };

// Fora: peça que dá opinião (carimbo bom/ruim), inventa fala (balão) ou proporção (multidão, barras, termômetro); rosto com
// expressão; bicho que vira ofensa quando fica no lugar de uma pessoa.
const PROIBIR = { especiais: ['selo', 'balao', 'multidao', 'barras', 'termometro'],
  figuras: /(^|-)(name-badge|t-shirt|running-shirt|grinning|smiling|slightly-smiling|laughing|clown|goblin|ogre|devil|imp|alien|robot|poo|ghost|zombie|vampire|thumbs|money-mouth|angry|pouting|frowning|crying|nauseated|vomiting|sneezing|hugging|winking|tongue|zany|star-struck|partying|cowboy|disguised|nerd|monocle|see-no|hear-no|speak-no|monkey|gorilla|orangutan|banana|rat|pig|snake|donkey|supervillain|rooster|eagle|lion|fox|wolf|parrot|bird|shark|whale|fish|dog|cat|horse|bear|tiger|bull|crown|drunk|kiss|lipstick)(-|$)/ };
const REGRAS = `- É um canal de FUTEBOL: notícias da semana, com leveza, sem torcer e sem debochar de clube, torcida, jogador ou árbitro.
- NUNCA escudo, uniforme, cor ou mascote de clube, nem bicho no lugar de um time ou de uma pessoa (nada de porco, urubu, galo, leão, raposa, macaco... para clube).
- Jogador, técnico e dirigente não aparecem com rosto: use a bola (soccer-ball), a chuteira (running-shoe), a rede (goal-net), o cronômetro (stopwatch), a prancheta (clipboard), o estádio (stadium) ou busts-in-silhouette.
- Taça só quando a fala fala de título (trophy, sempre genérica). Contratação: documento, mala, avião, aperto de mão. Dinheiro só quando a fala fala dele. Arbitragem: cronômetro, televisão, prancheta; sem dizer quem tem razão.
- Lesão, briga, racismo, morte: tom sério, sem festa, sem confete, sem animal.
- contador e calendario só com o número dito na fala. grafico só se a fala diz que algo subiu ou caiu.
- Cenários: dia, noite, cidade e por_do_sol servem de estádio e gramado; sala para reunião; quadro para tática e regra. Nada de fundo_mar ou espaco.`;

// os 2 veículos principais de cada notícia (o diferencial do canal: a checagem aparecendo)
function fonte(n, cfg) {
  if (!n || !n.checagem) return '';
  return [...new Set(r.fontesParaMostrar(n.checagem, n.fontes, cfg.veiculos_extras || []).map(f => r.nomeVeiculo(f.dominio)))].slice(0, 2).join(' · ');
}
const limpo = s => String(s || '').replace(/\*/g, '').trim();
// "oito milhões" → "8 milhões": no cartão, número é algarismo (puro, testável)
const algarismos = s => { const m = String(s).match(/^(.+?) (mil|milh(?:ão|ões)|bilh(?:ão|ões))\b(.*)$/i); if (!m || /\d/.test(m[1])) return s;
  const { norm, extenso } = require('./palco-receita'), dito = m[1].split(/\s+/).map(norm).filter(p => p !== 'e').join('').replace(/^duas$/, 'dois').replace('catorze', 'quatorze');
  for (let n = 1; n < 1000; n++) if (extenso(n) === dito) return n + ' ' + m[2] + m[3]; return s; };
function ficha(tipo, cena, reg, cfg) {
  const caps = new Set(reg.roteiro.cenas.map(x => x.noticia)).size;
  if (tipo === 'gancho') return { etiqueta: 'Resumo da semana', numero: String(caps), texto: 'assuntos do futebol', fonte: 'Semana de ' + (reg.semana || '') };
  if (tipo === 'fechamento') return { etiqueta: 'Todo domingo', texto: 'O futebol da semana em um vídeo só', fonte: 'Desenhos ilustrativos' };
  if (cena.placar) return { etiqueta: 'Resultados', cor: corEditoria('resultados'), texto: cena.placar.competicao || limpo(cena.tela), fonte: 'Fonte: ' + (cena.placar.fonte || 'ESPN') };
  const n = (reg.noticias || []).find(x => x.n === cena.noticia), v = fonte(n, cfg);
  return { etiqueta: cena.editoria || 'Notícia', cor: corEditoria(cena.editoria), numero: algarismos(limpo(cena.destaque)), texto: limpo(cena.contexto), fonte: v ? 'Fontes: ' + v : '' };
}
// nome do capítulo na tela: o do roteiro; se ele foi cortado no meio (limite de 40 letras), a manchete da cena
const tituloDoCapitulo = cena => { const t = limpo(cena.capitulo); return t && t.length < 39 ? t : limpo(cena.tela) || t; };
// placar: escrito pelo código com o resultado da ESPN que o editor já conferiu; a IA não desenha esta cena
function quadro(cena) {
  if (!cena.placar) return null;
  return { tipo: 'placar', cenario: 'noite', jogos: cena.placar.jogos.map(j => ({ mandante: j.mandante, visitante: j.visitante, gm: j.gols_mandante, gv: j.gols_visitante,
    nota: j.penaltis ? 'pênaltis: ' + j.penaltis.mandante + ' x ' + j.penaltis.visitante : '' })) };
}
module.exports = { EST, PROIBIR, REGRAS, ficha, algarismos, quadro, tituloDoCapitulo };
