// ⚽ Robô VARzeiro — EDIÇÕES DE PLACAR (07/12/2026, pedido do Igor)
//   "placar"     (8h): todos os resultados de ONTEM nas ligas do config.yml → placar.ligas
//   "fechamento" (23h50, só em noite com jogo): os jogos de HOJE que já terminaram (os que ainda rolam ficam para o placar)
// Fonte: API pública da ESPN (grátis, sem chave, NÃO oficial — pode mudar sem aviso). Formato que funciona (testado em 07/12/2026):
//   https://site.api.espn.com/apis/site/v2/sports/soccer/<liga>/scoreboard?dates=AAAAMMDD&lang=pt&region=br
//   · "dates" é UM dia só, no fuso dos EUA (Nova York): intervalo "AAAAMMDD-AAAAMMDD" volta vazio. Por isso o robô pede
//     o dia anterior, o dia e o seguinte e fica só com os jogos cujo horário, em Brasília, cai no dia certo.
//   · sem "dates" volta a rodada atual/última; "lang=pt&region=br" traz os nomes em português ("Atlético-MG", "Grêmio").
// Se a ESPN falhar: monta o placar pelas manchetes do Google News (cada resultado em 2 veículos), avisa "pode estar
// incompleto" e manda alerta ⚠️. Sem base nenhuma, não sai. Sem jogo no dia: não sai, em silêncio (só no log).
// O roteiro é escrito pelo CÓDIGO (não pela IA): placar errado não tem como entrar. O editor (revisor.js → revisarPlacar)
// confere de novo cada placar do vídeo contra os dados da ESPN antes de aprovar.
// Cartões de placar: só texto (nome do time, placar, competição). Nada de escudo, logo ou foto (marca registrada).
const path = require('path');
const c = require('./comum');
const r = require('./regras');
const ag = require('./agenda');

const ESPN = 'https://site.api.espn.com/apis/site/v2/sports/soccer/';
const LINK_ESPN = 'https://www.espn.com.br/futebol/resultados';
const ADIADO = /POSTPONED|CANCELED|CANCELLED|ABANDONED|SUSPENDED|DELAYED|FORFEIT/i;

// ------------------------------------------------------------------ datas (puras)
const isoDiaBR = d => { const p = c.partesBR(d); return p.ano + '-' + String(p.mes).padStart(2, '0') + '-' + String(p.dia).padStart(2, '0'); };
const dataCurta = dia => dia.slice(8, 10) + '/' + dia.slice(5, 7);   // "2026-12-06" → "06/12"
// De qual dia são os jogos: placar = véspera da publicação; fechamento = a noite da publicação (23h50, ou logo depois da meia-noite)
function diaAlvo(edicao) {
  const pub = Date.parse(edicao.publicar_em);
  return isoDiaBR(new Date(edicao.tipo === 'placar' ? pub - 86400000 : pub - 3 * 3600000));
}
// Dias pedidos à ESPN para cobrir um dia de Brasília (a ESPN agrupa no fuso dos EUA): véspera, o dia e o seguinte
function datasConsulta(dia) {
  const base = Date.UTC(+dia.slice(0, 4), +dia.slice(5, 7) - 1, +dia.slice(8, 10));
  return [-1, 0, 1].map(d => new Date(base + d * 86400000).toISOString().slice(0, 10).replace(/-/g, ''));
}
const urlPlacar = (codigo, data) => ESPN + codigo + '/scoreboard?dates=' + data + '&lang=pt&region=br';

// ------------------------------------------------------------------ leitura da resposta da ESPN (pura, testável)
// Nome do time: o nome oficial (config placar.nomes troca, ex.: "Athletico Paranaense" → "Athletico-PR").
// O canal é neutro: se um nome trouxer palavra proibida (apelido), usa a sigla oficial.
function nomeTime(team, opcoes = {}) {
  const bruto = String((team && (team.displayName || team.shortDisplayName || team.name)) || '?').replace(/\s+/g, ' ').trim();
  const nome = String((opcoes.nomes || {})[bruto] || bruto);
  const proibido = (opcoes.proibidas || []).some(p => (' ' + r.norm(nome) + ' ').includes(' ' + r.norm(p) + ' '));
  return proibido ? String(team.abbreviation || '?') : nome;
}
// Jogo já gravado numa pauta antiga: troca o nome pelo do config de hoje (o resumo da semana reaproveita esses jogos)
const comNomes = (jogo, nomes = {}) => Object.assign({}, jogo, { mandante: nomes[jogo.mandante] || jogo.mandante, visitante: nomes[jogo.visitante] || jogo.visitante });
// liga = { codigo, nome, times? } do config. Devolve os jogos da resposta, já no formato do robô.
function lerJogos(json, liga, opcoes = {}) {
  const saida = [];
  for (const e of (json && json.events) || []) {
    const comp = (e.competitions || [])[0] || {};
    const casa = (comp.competitors || []).find(x => x.homeAway === 'home');
    const fora = (comp.competitors || []).find(x => x.homeAway === 'away');
    const st = ((e.status || comp.status || {}).type) || {};
    if (!casa || !fora || !e.date) continue;
    const num = x => (x === undefined || x === null || x === '' || isNaN(Number(x))) ? null : Number(x);
    const pen = num(casa.shootoutScore) !== null && num(fora.shootoutScore) !== null ? { mandante: num(casa.shootoutScore), visitante: num(fora.shootoutScore) } : null;
    const jogo = { id: String(e.id), liga: liga.codigo, competicao: liga.nome || liga.codigo, inicio: new Date(e.date).toISOString(),
      dia: isoDiaBR(new Date(e.date)), estado: st.state || '', situacao: st.name || '', detalhe: st.detail || '',
      adiado: ADIADO.test(st.name || ''), final: st.completed === true && st.state === 'post' && !ADIADO.test(st.name || ''),
      mandante: nomeTime(casa.team, opcoes), visitante: nomeTime(fora.team, opcoes), gols_mandante: num(casa.score), gols_visitante: num(fora.score), penaltis: pen };
    // seleção: só os jogos dos times pedidos (ex.: amistosos → só o Brasil)
    if ((liga.times || []).length && !liga.times.some(t => [jogo.mandante, jogo.visitante].some(n => r.norm(n) === r.norm(t)))) continue;
    saida.push(jogo);
  }
  return saida;
}

// Fica com os jogos ENCERRADOS do dia (Brasília), sem repetir; conta os que ainda estão rolando (puro, testável)
function jogosDoDia(jogos, dia) {
  const vistos = new Set(), encerrados = [];
  let emAndamento = 0;
  for (const j of jogos) {
    if (j.dia !== dia || vistos.has(j.id)) continue;
    vistos.add(j.id);
    if (j.estado === 'in') emAndamento++;
    if (j.final && j.gols_mandante !== null && j.gols_visitante !== null) encerrados.push(j);
  }
  return { jogos: encerrados, emAndamento };
}

// Um bloco por competição, na ordem do config; no máximo maxJogos no vídeo (cabe em ~90 s).
// Liga que não cabe inteira fica de fora (a primeira sempre entra, cortada se precisar). Devolve { blocos, cortados }.
function montarBlocos(jogos, ligas, maxJogos = 24) {
  const ordem = ligas.map(l => l.codigo);
  const porLiga = new Map();
  for (const j of jogos.slice().sort((a, b) => a.inicio.localeCompare(b.inicio))) {
    if (!porLiga.has(j.liga)) porLiga.set(j.liga, []);
    porLiga.get(j.liga).push(j);
  }
  const blocos = [], cortados = [];
  let total = 0;
  for (const cod of [...porLiga.keys()].sort((a, b) => (ordem.indexOf(a) + 1 || 999) - (ordem.indexOf(b) + 1 || 999))) {
    const lista = porLiga.get(cod);
    if (total + lista.length <= maxJogos) { blocos.push({ liga: cod, competicao: lista[0].competicao, jogos: lista }); total += lista.length; }
    else if (!total) { blocos.push({ liga: cod, competicao: lista[0].competicao, jogos: lista.slice(0, maxJogos) }); cortados.push(...lista.slice(maxJogos)); total = maxJogos; }
    else cortados.push(...lista);
  }
  return { blocos, cortados };
}

// ------------------------------------------------------------------ roteiro escrito pelo código (puro, testável)
const EXTENSO = ['zero', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze',
  'catorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove', 'vinte'];
const extenso = n => EXTENSO[n] || String(n);
// Na fala, sem algarismo (a voz lê "Schalke zero quatro"): tira os números soltos do nome ("Schalke 04" → "Schalke")
const nomeFalado = nome => String(nome).split(/\s+/).filter(w => !/^\d+$/.test(w)).join(' ') || String(nome);
// "No Brasileirão", "Na Copa do Brasil", "Nas Eliminatórias" (config: "fala" troca)
function artigo(bloco, ligas = []) {
  const l = ligas.find(x => x.codigo === bloco.liga) || {};
  if (l.fala) return String(l.fala);
  const n = bloco.competicao;
  if (/^(eliminat)/i.test(n)) return 'Nas ' + n;
  if (/^(copa|libertadores|sul-americana|s[ée]rie|premier|champions|laliga|liga|europa|conference)/i.test(n)) return 'Na ' + n;
  return 'No ' + n;
}
const vencedorPen = j => j.penaltis ? (j.penaltis.mandante > j.penaltis.visitante ? j.mandante : j.visitante) : null;
const penFalado = j => j.penaltis ? 'nos pênaltis, ' + nomeFalado(vencedorPen(j)) + ' venceu por ' +
  extenso(Math.max(j.penaltis.mandante, j.penaltis.visitante)) + ' a ' + extenso(Math.min(j.penaltis.mandante, j.penaltis.visitante)) : '';
// "Flamengo dois, Palmeiras um" (o mandante sempre primeiro, como no cartão)
const placarFalado = j => nomeFalado(j.mandante) + ' ' + extenso(j.gols_mandante) + ', ' + nomeFalado(j.visitante) + ' ' + extenso(j.gols_visitante) +
  (j.penaltis ? '; ' + penFalado(j) : '');
const falaDoBloco = (bloco, ligas) => artigo(bloco, ligas) + ': ' + bloco.jogos.map(placarFalado).join('. ') + '.';

// Abertura: 1 fato só, o jogo mais movimentado da 1ª competição (até 9 palavras)
function jogoDestaque(blocos) {
  const lista = (blocos[0] || {}).jogos || [];
  return lista.reduce((m, j) => (!m || j.gols_mandante + j.gols_visitante > m.gols_mandante + m.gols_visitante ? j : m), null);
}
function falaGancho(j) {
  const m = nomeFalado(j.mandante), v = nomeFalado(j.visitante);
  if (j.penaltis) { const w = vencedorPen(j); return nomeFalado(w) + ' vence ' + (w === j.mandante ? v : m) + ' nos pênaltis.'; }
  if (j.gols_mandante === j.gols_visitante) return j.gols_mandante === 0 ? m + ' e ' + v + ' ficam no zero a zero.'
    : m + ' e ' + v + ' empatam em ' + extenso(j.gols_mandante) + ' a ' + extenso(j.gols_visitante) + '.';
  const casaVence = j.gols_mandante > j.gols_visitante;
  return (casaVence ? m : v) + ' vence ' + (casaVence ? v : m) + ' por ' + extenso(Math.max(j.gols_mandante, j.gols_visitante)) +
    ' a ' + extenso(Math.min(j.gols_mandante, j.gols_visitante)) + '.';
}

// blocos → roteiro no mesmo formato do giro (gancho, cenas, fechamento, título…). Cada cena leva "placar" (o cartão).
function montarRoteiro(tipo, blocos, dia, opcoes = {}) {
  const serie = r.serieDaEdicao(tipo);
  const ligas = opcoes.ligas || [];
  const destaque = jogoDestaque(blocos);
  const aviso = opcoes.incompleto ? 'Hoje a lista pode estar incompleta. ' : '';
  const cenas = blocos.map((b, i) => ({
    noticia: i + 1, editoria: 'resultados', tela: b.competicao, destaque: '', imagens: [], imagem_prompt: 'scoreboard', imagem_ia: '',
    fala: (i === 0 ? aviso : '') + falaDoBloco(b, ligas),
    placar: { competicao: b.competicao, liga: b.liga, dia, jogos: b.jogos.map(j => Object.assign({}, j)) },
  }));
  const nomes = blocos.map(b => b.competicao);
  const quando = tipo === 'placar' ? 'Placar de ontem' : 'Fechamento da noite';
  return r.nomeDoCanal({
    gancho_fala: destaque ? falaGancho(destaque) : serie.nome + '.', gancho_tela: (destaque ? destaque.mandante + ' ' + destaque.gols_mandante + ' x ' + destaque.gols_visitante + ' ' + destaque.visitante : serie.nome) + (opcoes.incompleto ? ' (pode estar incompleto)' : ''),
    gancho_jogo: destaque ? destaque.id : null,
    cenas, fechamento_fala: serie.fala, fechamento_tela: serie.tela, serie: serie.nome,
    titulo: quando + ' (' + dataCurta(dia) + '): ' + nomes.slice(0, 3).join(', ') + (nomes.length > 3 ? ' e mais' : '') + ' | VARzeiro',
    descricao: 'Os resultados de ' + dataCurta(dia) + (tipo === 'fechamento' ? ' (jogos já encerrados; os outros vêm no placar de amanhã cedo)' : '') +
      ', competição por competição. Fonte: ESPN.' + (opcoes.incompleto ? ' A lista pode estar incompleta.' : ''),
    pergunta: 'Qual resultado mais te surpreendeu? 👇',
    hashtags: ['futebol', 'placar'].concat(nomes.slice(0, 2).map(n => n.replace(/[^\p{L}\p{N}]/gu, ''))),
  });
}

// Cada competição vira uma "notícia" checada (fonte: ESPN, ou as manchetes no plano B), para o resto do robô
// (Telegram, revisor, legenda com as fontes) funcionar igual ao giro (puro, testável)
function noticiasDoPlacar(blocos, dia, fontesNoticias = null) {
  return blocos.map((b, i) => {
    const fontes = fontesNoticias ? fontesNoticias.filter(f => b.jogos.some(j => (j.fontes || []).includes(f.n)))
      : [{ n: 1, dominio: 'espn.com.br', url: LINK_ESPN, titulo: 'Resultados de ' + b.competicao + ' — ESPN', data: dia,
        trecho: b.jogos.map(r.linhaPlacar).join('; '), completo: '' }];
    const ns = fontes.map(f => f.n);
    return { n: i + 1, manchete: b.competicao + ': resultados de ' + dataCurta(dia), veiculo: fontesNoticias ? 'Google News' : 'ESPN', link: fontes[0] ? fontes[0].url : LINK_ESPN,
      assunto: b.competicao + ' — resultados de ' + dataCurta(dia), editoria: 'resultados', nota: 10, violencia: false, fontes,
      checagem: { fato_central: b.competicao + ' (' + dataCurta(dia) + '): ' + b.jogos.map(r.linhaPlacar).join('; '), ressalvas: '', lados: '',
        data_do_fato: dia, veredito: 'PASSA', motivo: '',
        afirmacoes: b.jogos.map(j => ({ texto: r.linhaPlacar(j), status: 'CONFIRMADO', fontes: fontesNoticias ? (j.fontes || ns) : [1] })) } };
  });
}

// ------------------------------------------------------------------ conferência dos placares (pura): quem guarda é o código
// Compara cada placar do roteiro (cartão e fala) com os dados oficiais. Devolve a lista de problemas
// ("notícia N: ..." para o editor saber qual competição cortar). Lista vazia = tudo bate.
function conferirPlacares(roteiro, oficiais, ligas = []) {
  const porId = new Map((oficiais || []).map(j => [j.id, j]));
  const problemas = [], vistos = new Set();
  const mesmo = (a, b) => a.mandante === b.mandante && a.visitante === b.visitante && a.gols_mandante === b.gols_mandante &&
    a.gols_visitante === b.gols_visitante && JSON.stringify(a.penaltis || null) === JSON.stringify(b.penaltis || null);
  for (const cena of (roteiro && roteiro.cenas) || []) {
    if (!cena.placar) { problemas.push('notícia ' + cena.noticia + ': cena sem cartão de placar'); continue; }
    for (const j of cena.placar.jogos || []) {
      const of = porId.get(j.id);
      vistos.add(j.id);
      if (!of) { problemas.push('notícia ' + cena.noticia + ': o jogo ' + r.linhaPlacar(j) + ' não está nos dados da ESPN'); continue; }
      if (!mesmo(j, of)) problemas.push('notícia ' + cena.noticia + ': o cartão diz ' + r.linhaPlacar(j) + ', a ESPN diz ' + r.linhaPlacar(of));
      if (!String(cena.fala || '').includes(placarFalado(of))) problemas.push('notícia ' + cena.noticia + ': a fala não diz o placar certo de ' + r.linhaPlacar(of));
    }
  }
  for (const j of oficiais || []) if (!vistos.has(j.id)) problemas.push('o jogo ' + r.linhaPlacar(j) + ' ficou fora do vídeo');
  if (roteiro && roteiro.gancho_jogo) {
    const g = porId.get(roteiro.gancho_jogo);
    if (!g || roteiro.gancho_fala !== falaGancho(g)) problemas.push('abertura: o placar da abertura não bate com a ESPN');
  }
  return problemas;
}

// ------------------------------------------------------------------ placares de ontem DENTRO do giro (27/12/2026, pedido do Igor)
// Uma cena só, no fim das notícias: o cartão mostra até 7 jogos (uma página) e a voz lê os 3 primeiros; "os outros estão na tela".
// Escrita pelo código, com os dados da ESPN: a IA não encosta. Fica em pauta.placar_ontem = { dia, fonte, jogos }.
const NA_TELA = 7, NA_VOZ = 3;
function cenaDeOntem(jogos, dia, ligas = [], n = 1) {
  const { blocos } = montarBlocos(jogos, ligas, NA_TELA);
  if (!blocos.length) return null;
  const todos = [].concat(...blocos.map(b => b.jogos));
  // na voz: os mais movimentados da competição mais importante primeiro; na tela, a ordem do cartão
  const gols = j => j.gols_mandante + j.gols_visitante;
  const lidos = [];
  for (const b of blocos) lidos.push(...b.jogos.slice().sort((x, y) => gols(y) - gols(x)).slice(0, Math.max(0, NA_VOZ - lidos.length)));
  const partes = blocos.map(b => Object.assign({}, b, { jogos: b.jogos.filter(j => lidos.includes(j)) })).filter(b => b.jogos.length);
  const resto = todos.length - lidos.length;
  return { noticia: n, editoria: 'resultados', tela: 'Placares de ontem', destaque: '', imagens: [], imagem_prompt: 'scoreboard', imagem_ia: '',
    fala: 'E ontem teve bola rolando. ' + partes.map(b => falaDoBloco(b, ligas)).join(' ') + (resto > 1 ? ' Os outros placares estão na tela.' : resto ? ' O outro placar está na tela.' : ''),
    placar: { competicao: blocos.length === 1 ? blocos[0].competicao : 'Placares de ontem', liga: blocos[0].liga, dia, jogos: todos.map(j => Object.assign({}, j)) } };
}
// Põe (ou refaz) a cena no fim do roteiro. Pode chamar de novo depois de um ajuste: nunca duplica (puro, testável).
function porPlacares(pauta, cfg = {}) {
  const po = pauta.placar_ontem;
  if (!po || !(po.jogos || []).length) return pauta;
  const k = pauta.roteiro;
  k.cenas = (k.cenas || []).filter(x => !x.placar);
  const maior = Math.max(0, ...k.cenas.map(x => Number(x.noticia) || 0), ...(pauta.noticias || []).map(x => Number(x.n) || 0));
  const cena = cenaDeOntem(po.jogos, po.dia, (cfg.placar || {}).ligas || [], maior + 1);
  if (cena) k.cenas.push(cena);
  // o vídeo pode passar um pouco do limite do giro: a cena tem uns 15 s
  if (Number.isFinite(cfg.duracao_max_seg)) pauta.limites = Object.assign({}, pauta.limites, { duracao_max_seg: cfg.duracao_max_seg + 20 });
  pauta.duracao_estimada = r.estimarDuracao(k);
  return pauta;
}
// Busca os jogos de ontem para o giro. ESPN fora do ar ou dia sem jogo: o giro sai sem a cena (nunca segura as notícias).
async function ontemParaOGiro(cfg, edicao) {
  const dia = isoDiaBR(new Date(Date.parse(edicao.publicar_em) - 86400000));
  const res = await buscarJogos(cfg, dia);
  if (res.falhas.length) c.log('placares de ontem: a ESPN falhou em ' + res.falhas.join(', '));
  return res.jogos.length ? { dia, fonte: 'espn', jogos: res.jogos } : null;
}

// ------------------------------------------------------------------ internet: ESPN
async function lerLiga(codigo, data) {
  let ultimo;
  for (let t = 1; t <= 2; t++) {
    try {
      const resp = await c.buscar(urlPlacar(codigo, data), { headers: { 'user-agent': 'Mozilla/5.0 (compatible; robo-varzeiro/1.0)', 'accept-encoding': 'gzip' } }, 20000);
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      return await resp.json();
    } catch (e) { ultimo = e; await c.dormir(1500 * t); }
  }
  throw ultimo;
}
// Todos os jogos do dia (Brasília) nas ligas do config. Liga com erro vai para "falhas" (as outras seguem).
async function buscarJogos(cfg, dia) {
  const pc = cfg.placar || {};
  const opcoes = { nomes: pc.nomes || {}, proibidas: cfg.palavras_proibidas || [] };
  const todos = [], falhas = [];
  for (const liga of pc.ligas || []) {
    try {
      for (const data of datasConsulta(dia)) { todos.push(...lerJogos(await lerLiga(liga.codigo, data), liga, opcoes)); await c.dormir(300); }
    } catch (e) { falhas.push(liga.nome + ' (' + e.message.slice(0, 60) + ')'); }
  }
  return Object.assign(jogosDoDia(todos, dia), { falhas });
}

// ------------------------------------------------------------------ plano B: placar pelas manchetes (ESPN fora do ar)
// A IA só LÊ as manchetes e separa os placares; quem confirma é o código: cada resultado tem que estar em manchetes
// de 2 veículos independentes (os dois times e o placar na manchete). O que não passa, fica de fora.
function confirmarPelasManchetes(candidatos, manchetes) {
  const tem = (titulo, nome) => r.norm(titulo).includes(r.norm(nomeFalado(nome)).split(' ')[0]);
  const temPlacar = (titulo, a, b) => new RegExp('\\b' + a + '\\s*(x|a)\\s*' + b + '\\b|\\b' + b + '\\s*(x|a)\\s*' + a + '\\b').test(r.norm(titulo));
  const saida = [];
  for (const [i, x] of (candidatos || []).entries()) {
    const gm = Number(x.gols_mandante), gv = Number(x.gols_visitante);
    if (!x.mandante || !x.visitante || !Number.isInteger(gm) || !Number.isInteger(gv)) continue;
    const bate = manchetes.filter(m => tem(m.titulo, x.mandante) && tem(m.titulo, x.visitante) && temPlacar(m.titulo, gm, gv));
    if (new Set(bate.map(m => r.grupoSite(m.dominio))).size < 2) continue;
    const competicao = String(x.competicao || 'Futebol').slice(0, 40);
    saida.push({ id: 'n' + (i + 1), liga: 'noticias:' + r.norm(competicao), competicao, inicio: '', dia: '',
      estado: 'post', final: true, mandante: String(x.mandante).slice(0, 40), visitante: String(x.visitante).slice(0, 40),
      gols_mandante: gm, gols_visitante: gv, penaltis: null, fontes: bate.map(m => m.n) });
  }
  return saida;
}
async function placarDasNoticias(cfg, dia) {
  const s = require('./servicos');
  const dt = dataCurta(dia);
  const manchetes = [];
  for (const q of ['futebol placar ' + dt, 'vence futebol', 'empata futebol', 'Brasileirão resultado', 'Copa do Brasil OR Libertadores resultado']) {
    for (const m of await s.buscarManchetes(q)) if (!manchetes.some(x => x.url === m.url)) manchetes.push(m);
    await c.dormir(1500);
  }
  manchetes.forEach((m, i) => { m.n = i + 1; });
  if (!manchetes.length) return { jogos: [], fontes: [] };
  const schema = { type: 'OBJECT', properties: { jogos: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
    competicao: { type: 'STRING' }, mandante: { type: 'STRING' }, visitante: { type: 'STRING' },
    gols_mandante: { type: 'INTEGER' }, gols_visitante: { type: 'INTEGER' } },
  required: ['competicao', 'mandante', 'visitante', 'gols_mandante', 'gols_visitante'] } } }, required: ['jogos'] };
  const pedido = 'DIA DOS JOGOS: ' + dt + '\nListe só os jogos de futebol ENCERRADOS nesse dia cujo placar final aparece nas manchetes. ' +
    'Não invente nem complete placar. Nome oficial do time, sem apelido.\n\nMANCHETES:\n' + manchetes.map(m => '[' + m.n + '] (' + m.dominio + ') ' + m.titulo).join('\n');
  const resp = await s.gemini(cfg, 'Você extrai placares de futebol de manchetes de jornal, sem inventar nada.', pedido, schema, 0, 'Placar pelas manchetes');
  const jogos = confirmarPelasManchetes(resp.jogos, manchetes).map(j => Object.assign(j, { dia }));
  return { jogos, fontes: manchetes.filter(m => jogos.some(j => j.fontes.includes(m.n))) };
}

// ------------------------------------------------------------------ principal: monta a edição de placar
async function principal(cfg, edicao, agora = new Date()) {
  const pautas = require('./pautas');
  const pc = cfg.placar || {};
  const ligas = pc.ligas || [];
  const conf = ag.edicoes(cfg).find(e => e.nome === edicao.nome) || {};
  const dia = diaAlvo(edicao);
  c.log('edição ' + edicao.nome + ' (' + edicao.tipo + '): jogos de ' + dia);

  // 1. resultados da ESPN (fechamento: se há jogo nos acréscimos, espera um pouco por ele)
  let res = await buscarJogos(cfg, dia);
  const espera = edicao.tipo === 'fechamento' ? (Number.isFinite(pc.espera_fechamento_min) ? pc.espera_fechamento_min : 15) : 0;
  for (let esperou = 0; res.emAndamento && esperou + 3 <= espera; esperou += 3) {
    c.log(res.emAndamento + ' jogo(s) ainda rolando: esperando 3 min (' + (esperou + 3) + ' de ' + espera + ')');
    await c.dormir(3 * 60000);
    res = await buscarJogos(cfg, dia);
  }
  if (res.emAndamento) c.log(res.emAndamento + ' jogo(s) ainda rolando: ficam para o placar de amanhã cedo');
  let fonte = 'espn', incompleto = false, fontesNoticias = null;
  if (res.falhas.length) {
    incompleto = true;
    const todas = res.falhas.length >= ligas.length;
    await c.avisarErro('placar — ESPN', new Error((todas ? 'a ESPN não respondeu em nenhuma liga' : 'a ESPN falhou em: ' + res.falhas.join(', ')) +
      '.\nO vídeo de ' + edicao.nome + ' sai com o aviso "pode estar incompleto"' + (todas ? ', montado pelas manchetes (se houver base)' : '') + '.'));
    if (todas) {
      const b = await placarDasNoticias(cfg, dia).catch(e => { c.log('plano B (manchetes) falhou: ' + e.message); return { jogos: [], fontes: [] }; });
      res = { jogos: b.jogos, emAndamento: 0, falhas: res.falhas };
      fonte = 'noticias'; fontesNoticias = b.fontes;
    }
  }
  if (!res.jogos.length) {
    c.log('nenhum jogo encerrado em ' + dia + (fonte === 'noticias' ? ' (nem nas manchetes)' : '') + ': a edição ' + edicao.nome + ' não sai hoje');
    return null;
  }

  // 2. blocos por competição e roteiro escrito pelo código
  const { blocos, cortados } = montarBlocos(res.jogos, ligas, pc.max_jogos || 24);
  if (cortados.length) c.log(cortados.length + ' jogo(s) ficaram fora (limite de ' + (pc.max_jogos || 24) + '): ' + [...new Set(cortados.map(j => j.competicao))].join(', '));
  const roteiro = montarRoteiro(edicao.tipo, blocos, dia, { incompleto, ligas });
  const noticias = noticiasDoPlacar(blocos, dia, fontesNoticias);
  const id = c.novoId(pautas.proximoNumero(agora), agora);
  const limites = {};
  for (const k of ['duracao_min_seg', 'duracao_max_seg']) if (Number.isFinite(conf[k])) limites[k] = conf[k];
  const hoje = agora.toISOString();
  const pauta = {
    id, criada_em: hoje, status: 'aguardando', categoria: 'placar', edicao,
    vence_em: new Date(agora.getTime() + (conf.validade_horas || cfg.validade_horas || 10) * 3600000).toISOString(),
    tema: (edicao.tipo === 'placar' ? 'Placar de ontem' : 'Fechamento da noite') + ': ' + blocos.map(b => b.competicao).join(' · '),
    placar: { dia, fonte, incompleto, falhas: res.falhas, jogos: [].concat(...blocos.map(b => b.jogos)), cortados: cortados.map(j => j.id), em_andamento: res.emAndamento },
    limites, noticias, noticias_fora: [], roteiro, duracao_estimada: r.estimarDuracao(roteiro),
    alertas: [], historico: [{ ts: hoje, acao: 'criada (' + edicao.tipo + ', ' + fonte + ')' }],
  };
  c.salvarJson(path.join(c.ARQ.pautas, id + '.json'), pauta);

  // 3. editor (o mesmo agente revisor): confere cada placar contra a ESPN e decide
  const rv = require('./revisor');
  const modoRev = rv.modo(cfg);
  let decisao = null;
  if (modoRev !== 'desligado') {
    try { decisao = await rv.revisarPlacar(cfg, pauta); }
    catch (e) { c.log('revisor quebrou: ' + e.message); decisao = { acao: modoRev === 'sozinho' ? 'descartar' : 'chamar', motivos: ['o revisor não terminou: ' + e.message.slice(0, 100)] }; }
    c.salvarJson(path.join(c.ARQ.pautas, id + '.json'), pauta);
  } else pauta.alertas = r.travas(pauta.roteiro, pauta.noticias, cfgDoPlacar(cfg, pauta)).concat(conferirPlacares(pauta.roteiro, pauta.placar.jogos, ligas));
  if (modoRev === 'sozinho' && decisao && decisao.acao === 'descartar') {
    pauta.status = 'descartada';
    pauta.historico.push({ ts: new Date().toISOString(), acao: 'descartada pelo editor' });
    c.salvarJson(path.join(c.ARQ.pautas, id + '.json'), pauta);
    await c.telegram('🗑 ' + id + ' (' + pauta.tema + ') — ' + rv.textoDecisao(decisao, modoRev) + '\nOs placares vêm de dados: o robô não monta outro.');
    return pauta;
  }
  await pautas.entregar(cfg, pauta, decisao, modoRev);
  return pauta;
}

// config com os limites da edição (duração) e mínimo de 1 competição (dia de 1 jogo só é normal)
const cfgDoPlacar = (cfg, pauta) => Object.assign({}, cfg, { noticias_minimo: 1 }, pauta.limites || {});

module.exports = { comNomes, ESPN, urlPlacar, isoDiaBR, diaAlvo, datasConsulta, nomeTime, lerJogos, jogosDoDia, montarBlocos, extenso, nomeFalado, artigo,
  placarFalado, falaDoBloco, falaGancho, jogoDestaque, montarRoteiro, noticiasDoPlacar, conferirPlacares, confirmarPelasManchetes, cenaDeOntem, porPlacares, ontemParaOGiro,
  buscarJogos, placarDasNoticias, principal, cfgDoPlacar };
