// 🧩 Modelos de cartão por tipo de notícia (15/12/2026, pedido do Igor: "já que não podemos usar imagens oficiais").
// Cada notícia vira uma tela desenhada com os DADOS dela (nome, de → para, número grande, tabela, lista), sem foto.
// Sem escudo, sem cor de clube, sem rosto: o nome do clube aparece só em texto.
//
// Quem escolhe o modelo é a IA do roteiro (campo "modelo"); quem GUARDA é o código, aqui:
//   - arrumar(): só modelos da lista, carimbo só os permitidos, e cada nome e número do cartão tem de aparecer nas
//     matérias DAQUELA notícia. O que não aparece sai do cartão; sem o essencial, a cena volta a ser de foto.
//   - completar(): tabela, sequência e próximo jogo vêm da ESPN (mesma API grátis do placar), não da IA.
const c = require('./comum');

// desenho = como a tela é montada (robo/visual.js → corpoDoModelo):
//   seta    = "de" → "para" (mercado, renovação, mudança); sinal "×" para comparação
//   numero  = número grande + frase + etiquetas pequenas (detalhes)
//   lista   = linhas (gols, convocados, confrontos, artilharia)
//   tabela  = fatia da classificação, com o time da notícia em destaque
//   bolinhas = V/E/D dos últimos jogos
//   jogo    = "A x B" grande + dia, hora e estádio
// essencial = campos sem os quais o cartão não faz sentido (faltou → cena de foto)
const MODELOS = {
  contratacao:  { nome: 'contratação', carimbos: ['ACERTADO', 'ANUNCIADO', 'CONTRATADO'], desenho: 'seta', icone: 'seta', essencial: ['nome', 'para'] },
  saida:        { nome: 'saída/venda', carimbos: ['VENDIDO', 'DE SAÍDA', 'DESPEDIDA'], desenho: 'seta', icone: 'seta', essencial: ['nome', 'de'] },
  emprestimo:   { nome: 'empréstimo', carimbos: ['EMPRESTADO'], desenho: 'seta', icone: 'seta', essencial: ['nome', 'para'] },
  renovacao:    { nome: 'renovação', carimbos: ['RENOVOU'], desenho: 'seta', icone: 'calendario', essencial: ['nome', 'para'] },
  tecnico_fora: { nome: 'técnico demitido/saiu', carimbos: ['FORA', 'DEMITIDO', 'SAIU'], desenho: 'numero', icone: 'grafico', essencial: ['nome'] },
  tecnico_novo: { nome: 'técnico novo', carimbos: ['NOVO TÉCNICO'], desenho: 'seta', icone: 'seta', essencial: ['nome', 'para'] },
  resultado:    { nome: 'resultado com detalhe', carimbos: ['FIM DE JOGO'], desenho: 'lista', icone: 'apito', essencial: ['destaque'] },
  classificacao: { nome: 'classificação', carimbos: ['TABELA'], desenho: 'tabela', icone: 'grafico', essencial: ['itens'] },
  disputa:      { nome: 'briga na ponta/na degola', carimbos: ['NA PONTA', 'NA DEGOLA', 'NA BRIGA'], desenho: 'tabela', icone: 'grafico', essencial: ['itens'] },
  titulo:       { nome: 'título/acesso/rebaixamento', carimbos: ['CAMPEÃO', 'SUBIU', 'CAIU', 'CLASSIFICADO', 'ELIMINADO'], desenho: 'numero', icone: 'estrela', essencial: ['nome'] },
  proximo_jogo: { nome: 'próximo jogo/agenda', carimbos: ['PRÓXIMO JOGO'], desenho: 'jogo', icone: 'calendario', essencial: ['de', 'para'] },
  chaveamento:  { nome: 'sorteio/chaveamento', carimbos: ['SORTEIO', 'CONFRONTOS'], desenho: 'lista', icone: 'grafico', essencial: ['itens'] },
  sequencia:    { nome: 'sequência', carimbos: ['SEQUÊNCIA'], desenho: 'bolinhas', icone: 'grafico', essencial: ['itens'] },
  artilharia:   { nome: 'artilharia', carimbos: ['ARTILHARIA'], desenho: 'lista', icone: 'estrela', essencial: ['itens'] },
  recorde:      { nome: 'recorde/marca', carimbos: ['RECORDE', 'MARCA'], desenho: 'numero', icone: 'estrela', essencial: ['destaque'] },
  comparacao:   { nome: 'comparação', carimbos: ['COMPARAÇÃO'], desenho: 'seta', sinal: '×', icone: 'grafico', essencial: ['de', 'para'] },
  jejum:        { nome: 'jejum/tabu', carimbos: ['JEJUM', 'TABU'], desenho: 'numero', icone: 'relogio', essencial: ['destaque'] },
  publico:      { nome: 'público/renda', carimbos: ['PÚBLICO', 'RENDA'], desenho: 'numero', icone: 'pessoas', essencial: ['destaque'] },
  lesao:        { nome: 'lesão/desfalque', carimbos: ['LESÃO', 'DESFALQUE'], desenho: 'numero', icone: 'cruz', essencial: ['nome'] },
  volta:        { nome: 'volta de lesão', carimbos: ['DE VOLTA'], desenho: 'numero', icone: 'cruz', essencial: ['nome'] },
  suspensao:    { nome: 'suspensão', carimbos: ['SUSPENSO'], desenho: 'numero', icone: 'cartoes', essencial: ['nome'] },
  convocacao:   { nome: 'convocação', carimbos: ['CONVOCADOS', 'CONVOCAÇÃO'], desenho: 'lista', icone: 'pessoas', essencial: ['itens'] },
  tribunal:     { nome: 'decisão de tribunal (STJD, Fifa)', carimbos: ['DECISÃO', 'PUNIÇÃO', 'ABSOLVIDO'], desenho: 'numero', icone: 'balanca', essencial: ['destaque'] },
  investigacao: { nome: 'investigação', carimbos: ['INVESTIGADO', 'ACUSADO', 'DENUNCIADO'], desenho: 'numero', icone: 'balanca', essencial: ['nome'] },
  dinheiro:     { nome: 'dinheiro do clube', carimbos: ['FINANÇAS', 'DÍVIDA', 'PREMIAÇÃO'], desenho: 'numero', icone: 'moeda', essencial: ['destaque'] },
  mudanca:      { nome: 'regra/calendário mudou', carimbos: ['MUDOU'], desenho: 'seta', icone: 'calendario', essencial: ['de', 'para'] },
  // 16/12/2026: negociação que a própria parte oficial confirma (CBF negocia amistosos, clube negocia renovação).
  // O carimbo diz que NÃO está fechado. "Sonda" e "interesse" continuam barrados na checagem.
  negociacao:   { nome: 'negociação confirmada (ainda não fechada)', carimbos: ['EM NEGOCIAÇÃO'], desenho: 'lista', icone: 'pessoas', essencial: ['itens'] },
  arbitragem:   { nome: 'arbitragem/VAR', carimbos: ['VAR', 'ARBITRAGEM'], desenho: 'numero', icone: 'apito', essencial: [] },
};
const CHAVES = Object.keys(MODELOS);

const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
const limpa = (s, max) => String(s == null ? '' : s).replace(/[*\n\r]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

// Texto das matérias de uma notícia (o mesmo que a trava do número da tela usa)
const textoDasFontes = noticia => ((noticia && noticia.fontes) || []).map(f => [f.titulo, f.trecho, f.completo].join(' ')).join(' ');

// Números escritos por extenso nas matérias (16/12/2026: "seis seleções" confirma o "6" do cartão; "lidera" e "segunda
// posição" confirmam "1º" e "2º"). O "um/uma" fica de fora: é artigo e confirmaria qualquer 1.
const POR_EXTENSO = { dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12,
  treze: 13, catorze: 14, quatorze: 14, quinze: 15, dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19, vinte: 20 };
const ORDINAIS = { lider: 1, lidera: 1, lideranca: 1, primeiro: 1, primeira: 1, segundo: 2, segunda: 2, vice: 2,
  terceiro: 3, terceira: 3, quarto: 4, quarta: 4, quinto: 5, quinta: 5, sexto: 6, sexta: 6, setimo: 7, setima: 7,
  oitavo: 8, oitava: 8, nono: 9, nona: 9, decimo: 10, decima: 10 };
// Prepara as matérias uma vez só: texto sem acento e os números que elas confirmam (puro)
function prepararFontes(fontesTexto) {
  const base = ' ' + norm(fontesTexto).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ') + ' ';
  const cardinais = new Set(require('./regras').numeros(fontesTexto));
  const ordinais = new Set(cardinais);
  for (const p of base.split(' ')) {
    if (POR_EXTENSO[p]) cardinais.add(POR_EXTENSO[p]);
    if (ORDINAIS[p]) ordinais.add(ORDINAIS[p]);
  }
  for (const v of cardinais) ordinais.add(v);
  return { base, cardinais, ordinais };
}

// Um pedaço do cartão (nome, item, detalhe) aparece nas matérias? (puro, testável)
// Cada NÚMERO tem de estar nas matérias (em algarismo ou por extenso), e cada NOME (palavra com maiúscula, 3+ letras) também.
// Posição ("1º", "2ª") vale também quando as matérias dizem "lidera", "segunda posição"…
// Palavras comuns com maiúscula no começo da frase ("Gol", "Contrato") passam se aparecem nas matérias em qualquer forma.
function apareceNasFontes(pedaco, fontesTexto, prep) {
  const r = require('./regras');
  const f = prep || prepararFontes(fontesTexto);
  const texto = String(pedaco);
  for (const m of texto.matchAll(/(\d+)\s*[ºª°]/g)) if (!f.ordinais.has(Number(m[1]))) return false;
  for (const v of r.numeros(texto.replace(/\d+\s*[ºª°]/g, ' '))) if (!f.cardinais.has(v)) return false;
  const base = f.base;
  for (const w of String(pedaco).match(/\p{Lu}[\p{L}'-]{2,}/gu) || []) {
    // "Atlético-MG" vira "atletico mg", igual ao texto das matérias (o hífen vira espaço dos dois lados)
    const p = norm(w).replace(/[^a-z0-9]+/g, ' ').trim();
    if (p && !base.includes(' ' + p)) return false;
  }
  return true;
}

// ================================================================== o carimbo não pode afirmar mais que a notícia
// 26/12/2026: saiu "RENOVOU" para o Ancelotti (a fala dizia só que ele "não pretende deixar" a Seleção), "ACERTADO" para o
// Richarlison (só havia "acordo verbal") e "CAMPEÃO" numa lista de classificados. Quem decide agora é a FALA da cena, que já
// foi conferida contra as matérias: carimbo que afirma um fato só fica se a fala disser esse fato.
// Carimbo que não está aqui é neutro (TABELA, DECISÃO, MARCA...) e passa sempre. Textos sem acento e em minúsculas.
const PROVAS = {
  'ACERTADO': /acert|anunci|assin|contrat|fech|reforc|\bnov[oa]\b/, 'ANUNCIADO': /anunci|apresentad|oficializ/, 'CONTRATADO': /contrat|assin|anunci|acert/,
  'VENDIDO': /vend/, 'DE SAIDA': /sai|deix|despe|rescind|vend|adeus/, 'DESPEDIDA': /desped|despe[dc]|adeus|ultim/, 'EMPRESTADO': /emprest/,
  'RENOVOU': /renov|ampli|estend|prorrog/, 'FORA': /demit|demiss|sai|deix|fora|desliga/, 'DEMITIDO': /demit|demiss/, 'SAIU': /saiu|saida|deix|demit|desliga|rescind/,
  'NOVO TECNICO': /nov[oa]|assum|anunci|acert|contrat|assin/, 'CAMPEAO': /campea|titulo|conquist|taca/, 'SUBIU': /sub|acesso|promov/, 'CAIU': /ca[iu]|rebaix|queda/,
  'CLASSIFICADO': /classific|avanc|vaga|garant/, 'ELIMINADO': /elimin|fora|ca[iu]/, 'RECORDE': /record|maior|marca|histor/, 'LESAO': /les|machuc|fratur|romp|cirurg|contus/,
  'DE VOLTA': /volt|retorn|recuper/, 'SUSPENSO': /suspen|punid|punic|gancho/, 'PUNICAO': /puni|suspen|multa/, 'ABSOLVIDO': /absolv|inocent/,
};
// ainda em conversa: não está fechado / intenção, não fato / palavras que confirmam mesmo com "após negociação" na frase
const NEGOCIANDO = /negoci|acordo verbal|encaminh|avanc\w* (por|para|n[ao]s?|em|com)|ultimos detalhes|propost|(perto|proxim[oa]|a um passo) de|em conversa/;
const INTENCAO = /pretend|\bquer(em)?\b|interess|sonda|\bpode(m|ria)?\b|\bdeve(m|ria)?\b|cogit|estud[ao]/;
const FECHADO = /anunciou|anunciad|oficializ|assinou|renovou|contratou|fechou|acertou|vendeu|vendid|demitiu|demitid|conquistou|confirmou/;
const NEGADO = /\b(nao|nem|nunca) (\w+ ){0,2}(renov|acert|contrat|assin|vend|demit|anunci|fech)/;
const MERCADO = ['contratacao', 'saida', 'emprestimo', 'renovacao', 'tecnico_novo'];

// Escolhe o carimbo que a fala sustenta (puro, testável). '' = nenhum serve: a cena volta a ser de foto.
function carimboHonesto(chave, pedido, texto) {
  const t = norm(texto), m = MODELOS[chave];
  const incerto = NEGADO.test(t) || ((NEGOCIANDO.test(t) || INTENCAO.test(t)) && !FECHADO.test(t));
  const ok = x => { const prova = PROVAS[norm(x).toUpperCase()]; return !prova || (prova.test(t) && !(incerto && MERCADO.concat('tecnico_fora', 'titulo').includes(chave))); };
  const primeiro = m.carimbos.find(x => norm(x) === norm(pedido)) || m.carimbos[0];
  const achado = [primeiro].concat(m.carimbos).find(ok);
  if (achado) return achado;
  return MERCADO.includes(chave) && NEGOCIANDO.test(t) && !NEGADO.test(t) ? 'EM NEGOCIAÇÃO' : '';
}

// Arruma o cartão que a IA propôs para uma cena (puro, testável). Mexe na cena: modelo, carimbo, nome, de, para,
// itens, detalhes. Devolve a lista do que foi cortado (vai para os alertas do Telegram, sem bloquear).
// cfg.modelos === false desliga tudo (volta ao vídeo só de fotos + cartões de editoria).
function arrumar(cena, noticia, cfg = {}) {
  const cortes = [];
  const chave = norm(cena.modelo).replace(/[^a-z_]/g, '');
  if (cfg.modelos === false || !MODELOS[chave]) { limparCampos(cena); cena.modelo = ''; return cortes; }
  const m = MODELOS[chave];
  cena.modelo = chave;
  // o carimbo sai do que a cena DIZ; sem fala (cena montada à mão), das matérias
  const pedido = limpa(cena.carimbo, 20).toUpperCase(), dito = String(cena.fala || '').trim() || textoDasFontes(noticia);
  const carimbo = dito ? carimboHonesto(chave, pedido, dito) : (m.carimbos.find(x => norm(x) === norm(pedido)) || m.carimbos[0]);
  if (!carimbo) {
    cortes.push('cartão de ' + m.nome + ': a fala não confirma o carimbo "' + (pedido || m.carimbos[0]) + '", a cena volta a ser de foto');
    limparCampos(cena); cena.modelo = '';
    return cortes;
  }
  if (carimbo !== pedido && m.carimbos.some(x => norm(x) === norm(pedido))) cortes.push('carimbo "' + pedido + '" (a fala não confirma; ficou "' + carimbo + '")');
  cena.carimbo = carimbo;
  cena.nome = limpa(cena.nome, 40);
  cena.de = limpa(cena.de, 34);
  cena.para = limpa(cena.para, 34);
  cena.liga = limpa(cena.liga, 40);
  cena.itens = (Array.isArray(cena.itens) ? cena.itens : []).map(x => limpa(x, 44)).filter(Boolean).slice(0, 8);
  cena.detalhes = (Array.isArray(cena.detalhes) ? cena.detalhes : []).map(x => limpa(x, 26)).filter(Boolean).slice(0, 4);
  // conferência contra as matérias da notícia (os dados da ESPN entram depois, em completar(), e não passam por aqui)
  const fontes = textoDasFontes(noticia);
  if (fontes.trim()) {
    const prep = prepararFontes(fontes);
    const ok = s => apareceNasFontes(s, fontes, prep);
    for (const campo of ['nome', 'de', 'para']) if (cena[campo] && !ok(cena[campo])) { cortes.push(campo + ' "' + cena[campo] + '"'); cena[campo] = ''; }
    cena.itens = cena.itens.filter(x => ok(x) || (cortes.push('item "' + x + '"'), false));
    cena.detalhes = cena.detalhes.filter(x => ok(x) || (cortes.push('detalhe "' + x + '"'), false));
  }
  // tabela, sequência e próximo jogo podem chegar sem itens: a ESPN completa depois (se tiver a liga e o time)
  const espnCompleta = ['tabela', 'bolinhas', 'jogo'].includes(m.desenho) && cena.nome && cena.liga;
  const falta = m.essencial.filter(campo => campo === 'itens' ? !cena.itens.length : campo === 'destaque' ? !cena.destaque : !cena[campo]);
  if (falta.length && !espnCompleta) {
    cortes.push('cartão de ' + m.nome + ' sem ' + falta.join(' e ') + ': a cena volta a ser de foto');
    limparCampos(cena); cena.modelo = '';
  }
  return cortes;
}
function limparCampos(cena) {
  for (const k of ['carimbo', 'nome', 'de', 'para', 'liga']) delete cena[k];
  delete cena.itens; delete cena.detalhes; delete cena.espn;
}

// O cartão que a tela desenha (puro): { modelo, desenho, icone, sinal, carimbo, nome, de, para, itens, detalhes, destaque_time }
function doCartao(cena) {
  const m = cena && MODELOS[cena.modelo];
  if (!m) return null;
  return { modelo: cena.modelo, desenho: m.desenho, icone: m.icone, sinal: m.sinal || '→', carimbo: cena.carimbo || m.carimbos[0],
    nome: cena.nome || '', de: cena.de || '', para: cena.para || '', itens: cena.itens || [], detalhes: cena.detalhes || [],
    espn: cena.espn || null };
}

// Lista de modelos para o pedido do roteiro (vai para a IA)
const LISTA_PARA_IA = CHAVES.map(k => k + ' (' + MODELOS[k].nome + ': ' + MODELOS[k].carimbos.join('/') + ')').join('; ');

// ================================================================== ESPN: tabela, sequência e próximo jogo
// Mesma API do placar (grátis, sem chave, não oficial). Testado em 15/12/2026:
//   tabela:     https://site.api.espn.com/apis/v2/sports/soccer/<liga>/standings
//   calendário: https://site.api.espn.com/apis/site/v2/sports/soccer/<liga>/teams/<id>/schedule
const ESPN_TABELA = l => 'https://site.api.espn.com/apis/v2/sports/soccer/' + l + '/standings?lang=pt&region=br';
const ESPN_CALENDARIO = (l, id) => 'https://site.api.espn.com/apis/site/v2/sports/soccer/' + l + '/teams/' + id + '/schedule?lang=pt&region=br';

// A liga do config (placar.ligas) que a IA citou, pelo nome ("Brasileirão") ou código ("bra.1") (puro)
function acharLiga(cfg, texto) {
  const t = norm(texto);
  if (!t) return null;
  return ((cfg.placar || {}).ligas || []).find(l => norm(l.nome) === t || norm(l.codigo) === t) ||
    ((cfg.placar || {}).ligas || []).find(l => t.includes(norm(l.nome)) || norm(l.nome).includes(t)) || null;
}
// Mesmo time? ("Flamengo" x "Flamengo", "Athletico-PR" x "Athletico Paranaense", "Atlético-MG" x "Atlético Mineiro")
function mesmoTime(a, b, nomes = {}) {
  const forma = s => norm(nomes[s] || s).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  const x = forma(a), y = forma(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const [cx, cy] = [x.split(' '), y.split(' ')];
  // a primeira palavra igual e o resto bate como começo ou sigla ("athletico pr" x "athletico paranaense"; "atletico mg" x
  // "atletico mineiro": sigla de até 3 letras com a mesma inicial)
  const bate = (p, q) => q.startsWith(p) || p.startsWith(q) || (p.length <= 3 && q[0] === p[0]) || (q.length <= 3 && p[0] === q[0]);
  return cx[0] === cy[0] && (cx.length === 1 || cy.length === 1 || cx.slice(1).every(p => cy.slice(1).some(q => bate(p, q))));
}
const nomeDoTime = (team, nomes = {}) => { const b = String((team && (team.displayName || team.shortDisplayName || team.name)) || '?').trim(); return nomes[b] || b; };

// Tabela da ESPN → [{ pos, time, id, pontos, jogos, saldo, sobe }] (puro, testável)
function lerTabela(json, nomes = {}) {
  const grupo = ((json && json.children) || [])[0] || json || {};
  const linhas = ((grupo.standings || {}).entries || []).map(e => {
    const st = Object.fromEntries((e.stats || []).map(s => [s.name, s.value != null ? s.value : s.displayValue]));
    return { pos: Number(st.rank) || 0, time: nomeDoTime(e.team, nomes), id: String((e.team || {}).id || ''),
      pontos: Number(st.points) || 0, jogos: Number(st.gamesPlayed) || 0, saldo: Number(st.pointDifferential) || 0, sobe: Number(st.rankChange) || 0 };
  });
  return linhas.sort((a, b) => a.pos - b.pos);
}
// A fatia da tabela em volta do time (5 linhas; na ponta ou na degola, as 5 de lá) (puro)
function fatiaDaTabela(tabela, time, nomes = {}, tam = 5) {
  const i = tabela.findIndex(l => mesmoTime(l.time, time, nomes));
  if (i < 0) return null;
  const ini = Math.max(0, Math.min(i - Math.floor(tam / 2), tabela.length - tam));
  return { linhas: tabela.slice(ini, ini + tam), destaque: tabela[i] };
}
// Calendário do time → { ultimos: [{ letra: V|E|D, placar, adversario }], proximo: { mandante, visitante, inicio, estadio } } (puro)
function lerCalendario(json, timeId, nomes = {}, agora = Date.now()) {
  const jogos = [];
  for (const e of (json && json.events) || []) {
    const comp = (e.competitions || [])[0] || {};
    const eu = (comp.competitors || []).find(x => String((x.team || {}).id) === String(timeId));
    const ele = (comp.competitors || []).find(x => x !== eu);
    if (!eu || !ele || !e.date) continue;
    const st = ((comp.status || e.status || {}).type) || {};
    const gol = x => x && x.score != null ? Number(typeof x.score === 'object' ? x.score.value : x.score) : null;
    const casa = (comp.competitors || []).find(x => x.homeAway === 'home') || eu;
    const fora = (comp.competitors || []).find(x => x.homeAway === 'away') || ele;
    jogos.push({ inicio: new Date(e.date).getTime(), feito: st.completed === true, nossos: gol(eu), deles: gol(ele),
      adversario: nomeDoTime(ele.team, nomes), mandante: nomeDoTime(casa.team, nomes), visitante: nomeDoTime(fora.team, nomes),
      estadio: limpa((comp.venue || {}).fullName, 40) });
  }
  jogos.sort((a, b) => a.inicio - b.inicio);
  const ultimos = jogos.filter(j => j.feito && j.nossos != null && j.deles != null).slice(-8)
    .map(j => ({ letra: j.nossos > j.deles ? 'V' : j.nossos < j.deles ? 'D' : 'E', placar: j.nossos + ' x ' + j.deles, adversario: j.adversario }));
  const prox = jogos.find(j => !j.feito && j.inicio > agora);
  return { ultimos, proximo: prox ? { mandante: prox.mandante, visitante: prox.visitante, inicio: new Date(prox.inicio).toISOString(), estadio: prox.estadio } : null };
}
// "qua., 17/12 · 21h30" (Brasília)
function quandoBR(iso) {
  const d = new Date(iso);
  const dia = new Intl.DateTimeFormat('pt-BR', { timeZone: c.FUSO, weekday: 'short', day: '2-digit', month: '2-digit' }).format(d);
  const hora = new Intl.DateTimeFormat('pt-BR', { timeZone: c.FUSO, hour: '2-digit', minute: '2-digit' }).format(d).replace(':', 'h');
  return dia + ' · ' + hora;
}

async function lerJson(url) {
  const resp = await c.buscar(url, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; robo-varzeiro/1.0)', 'accept-encoding': 'gzip' } }, 20000);
  if (!resp.ok) throw new Error('HTTP ' + resp.status);
  return resp.json();
}

// Completa com a ESPN os cartões de tabela, sequência e próximo jogo. ESPN fora do ar ou time não achado: fica o que
// veio das matérias (já conferido); se não sobrar nada, a cena volta a ser de foto. Devolve avisos (não bloqueiam).
// ler = função que busca o JSON (os testes passam uma falsa, sem internet).
async function completar(cfg, roteiro, ler = lerJson) {
  const avisos = [];
  const nomes = (cfg.placar || {}).nomes || {};
  const tabelas = new Map();
  for (const [i, cena] of ((roteiro && roteiro.cenas) || []).entries()) {
    const m = MODELOS[cena.modelo];
    if (!m || !['tabela', 'bolinhas', 'jogo'].includes(m.desenho)) continue;
    const liga = acharLiga(cfg, cena.liga);
    try {
      if (!liga || !cena.nome) throw new Error('sem liga ou time');
      if (!tabelas.has(liga.codigo)) tabelas.set(liga.codigo, lerTabela(await ler(ESPN_TABELA(liga.codigo)), nomes));
      const fatia = fatiaDaTabela(tabelas.get(liga.codigo), cena.nome, nomes);
      if (!fatia) throw new Error('time "' + cena.nome + '" não está na tabela da ' + liga.nome);
      if (m.desenho === 'tabela') {
        cena.espn = { tabela: fatia.linhas, time: fatia.destaque.time, liga: liga.nome };
        cena.itens = fatia.linhas.map(l => l.pos + 'º ' + l.time + ' ' + l.pontos + ' pts');
      } else {
        const cal = lerCalendario(await ler(ESPN_CALENDARIO(liga.codigo, fatia.destaque.id)), fatia.destaque.id, nomes);
        if (m.desenho === 'bolinhas') {
          if (cal.ultimos.length < 3) throw new Error('poucos jogos no calendário');
          cena.espn = { ultimos: cal.ultimos.slice(-6), time: fatia.destaque.time, liga: liga.nome };
          cena.itens = cena.espn.ultimos.map(j => j.letra);
        } else {
          if (!cal.proximo) throw new Error('sem jogo marcado no calendário');
          cena.espn = { proximo: cal.proximo, liga: liga.nome };
          cena.de = cal.proximo.mandante; cena.para = cal.proximo.visitante;
          cena.detalhes = [quandoBR(cal.proximo.inicio), cal.proximo.estadio].filter(Boolean);
        }
      }
    } catch (e) {
      delete cena.espn;
      const sobra = m.desenho === 'jogo' ? cena.de && cena.para : (cena.itens || []).length;
      avisos.push('notícia ' + (i + 1) + ': cartão de ' + m.nome + ' sem a ESPN (' + e.message.slice(0, 80) + ')' +
        (sobra ? ', fica com os dados das matérias' : ', a cena volta a ser de foto'));
      if (!sobra) { limparCampos(cena); cena.modelo = ''; }
    }
  }
  return avisos;
}

module.exports = { MODELOS, CHAVES, LISTA_PARA_IA, arrumar, carimboHonesto, doCartao, apareceNasFontes, prepararFontes, textoDasFontes, completar,
  acharLiga, mesmoTime, lerTabela, fatiaDaTabela, lerCalendario, quandoBR, ESPN_TABELA, ESPN_CALENDARIO };
