// 🧠 Robô VARzeiro — POST DE TÁTICA (27/12/2026, pedido do Igor): 19h, em pixel art. Quatro tipos se revezam:
//   em_alta   = como joga um líder de campeonato (tabela, escalação, formação e camisas da ESPN)
//   historico = como jogava um time histórico (tatica_temas.yml)
//   duelo     = dois históricos, um problema de cada lado e a resposta do outro. Nunca placar, nota nem quem venceria.
//   tecnico   = o mesmo técnico em 4 ou 5 anos, um desenho por ano (31/12/2026); só dados da ESPN, sem pesquisa. Fecha com "comenta o ano"
// Quem faz o quê: o CÓDIGO escolhe o tema, as cenas e os desenhos (confronto/). A IA só lê as matérias (cada fato precisa de 2 veículos
// ou 1 fonte oficial, a mesma regra do giro) e escreve as falas. Cena sem fato confirmado não existe.
const fs = require('fs'), path = require('path');
const yaml = require('js-yaml');
const c = require('./comum'), r = require('./regras'), s = require('./servicos'), P = require('./prompts');
const { MOVIMENTOS, BASES, PAPEIS, montarBloco, camisaDe } = require('../confronto/movimentos');
const { RESPOSTAS, montarDuelo } = require('../confronto/respostas');
const LT = require('../confronto/linha-do-tempo');
const FICHAS = require('../confronto/times.json');

const TIPOS = ['em_alta', 'historico', 'duelo', 'tecnico'];
const NOMES = { em_alta: 'Time em alta', historico: 'Como jogava', duelo: 'Duelo tático', tecnico: 'Mesmo técnico' };
const ARQ = { temas: path.join(c.RAIZ, 'tatica_temas.yml'), fatos: path.join(c.RAIZ, 'dados', 'tatica_fatos.json'), votos: path.join(c.RAIZ, 'dados', 'tatica_votos.jsonl') };
const MIN_ANOS = 4, MIN_JOGADAS = 2, MAX_JOGADAS = 4, TENTATIVAS = 3, DIA = 86400000, NEUTRO = [2, 'curto', '#2A1B16'];
const ESPN = 'https://site.api.espn.com/apis/site/v2/sports/soccer/', TABELA = 'https://site.api.espn.com/apis/v2/sports/soccer/';
const lerTemas = () => yaml.load(fs.readFileSync(ARQ.temas, 'utf8'));
const ehTatica = p => p.categoria === 'tatica';

// ------------------------------------------------------------------ a fila (puro, testável)
const validas = pautas => pautas.filter(p => ehTatica(p) && p.status !== 'descartada' && p.tatica).sort((a, b) => String(a.criada_em).localeCompare(String(b.criada_em)));
function proximoTipo(pautas) {
  const ultima = validas(pautas).pop();
  return ultima ? TIPOS[(TIPOS.indexOf(ultima.tatica.tipo) + 1) % TIPOS.length] : TIPOS[0];
}
// A última votação deste tipo: { opcoes: [chave], voto: chave ou '' }
function votacao(pautas, votos, tipo) {
  const p = validas(pautas).filter(x => x.tatica.tipo === tipo).pop();
  if (!p) return { opcoes: [], voto: '' };
  const v = votos.filter(x => x.id === p.id).pop();
  return { opcoes: (p.tatica.opcoes || []).map(o => o.chave), voto: v ? v.chave : '' };
}
// Ordem dos temas: o votado, as outras opções da votação, depois a lista. Usado há menos de X dias fica de fora.
function ordenarTemas(todos, pautas, votos, tipo, dias, agora = new Date()) {
  const { opcoes, voto } = votacao(pautas, votos, tipo);
  const recentes = new Set(validas(pautas).filter(p => new Date(agora) - Date.parse(p.criada_em) < dias * DIA).map(p => p.tatica.chave));
  const peso = k => (k === voto ? 0 : opcoes.includes(k) ? 1 + opcoes.indexOf(k) : 10);
  return todos.map((t, i) => ({ t, i })).filter(x => !recentes.has(x.t.chave)).sort((a, b) => peso(a.t.chave) - peso(b.t.chave) || a.i - b.i).map(x => x.t);
}
// "/voto B" → guarda o mais votado da última votação ainda aberta. Devolve { aviso, registro }.
function registrarVoto(texto, pautas, agora = new Date()) {
  const m = String(texto || '').trim().match(/^([abc])(?:\s+(V\d{6}-\d+))?$/i);
  const abertas = validas(pautas).filter(p => (p.tatica.opcoes || []).length && Object.values(p.redes || {}).some(Boolean) );
  const lista = abertas.filter((p, i) => !abertas.slice(i + 1).some(q => q.tatica.tipo === p.tatica.tipo)).slice(-3).reverse();
  if (!lista.length) return { aviso: 'Ainda não há votação de tática no ar.' };
  const comoUsar = 'Mande a letra e o vídeo, por exemplo "/voto B ' + lista[0].id + '".\n' + lista.map(p => p.id + ' (' + NOMES[p.tatica.tipo] + '): ' + p.tatica.opcoes.map(o => o.letra + ' = ' + o.nome).join(' · ')).join('\n');
  if (!m) return { aviso: comoUsar };
  const p = m[2] ? lista.find(x => x.id.toUpperCase() === m[2].toUpperCase()) : lista[0];
  const o = p && p.tatica.opcoes.find(x => x.letra === m[1].toUpperCase());
  if (!o) return { aviso: 'Não achei essa votação. ' + comoUsar };
  return { registro: { data: new Date(agora).toISOString(), id: p.id, letra: o.letra, chave: o.chave }, aviso: '🗳 Anotado: ' + o.nome + ' venceu a votação de ' + p.id + ' e vai ser o próximo vídeo "' + NOMES[p.tatica.tipo] + '".' };
}

// ------------------------------------------------------------------ times (puro)
// nome curto de quem joga: ESPN manda "Vinícius Júnior" e às vezes o sobrenome vazio
function nomeCurto(a, brasileiro) {
  const todo = String(a.displayName || a.fullName || '').trim(), pal = todo.split(/\s+/);
  const ap = Object.entries(lerTemas().apelidos || {}).find(([n]) => r.norm(n) === r.norm(todo));
  if (ap) return ap[1];
  if (brasileiro && pal.length === 2 && todo.length <= 15) return todo;   // aqui se fala "Bruno Henrique", não "Henrique"
  if (pal.length < 2) return todo;
  if (/^(j[uú]nior|jr\.?|neto|filho|sobrinho)$/i.test(pal[pal.length - 1])) return pal.length > 2 ? pal[pal.length - 2] : pal[0];
  const i = pal.findIndex((x, k) => k > 0 && /^(van|von|de|da|do|dos|di|del|der|den|el|al|ter|mac)$/i.test(x));
  return i > 0 ? pal.slice(i).join(' ') : pal[pal.length - 1];
}
const hex = x => '#' + String(x || '').replace('#', '').toUpperCase();
const claro = h => { const n = parseInt(hex(h).slice(1), 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 140; };
const longe = (a, b) => { const v = h => { const n = parseInt(hex(h).slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }; const [x, y] = [v(a), v(b)]; return Math.abs(x[0] - y[0]) + Math.abs(x[1] - y[1]) + Math.abs(x[2] - y[2]) > 150; };
// cor do uniforme pela ESPN (a do jogo; sem ela, a do clube)
function uniformeEspn(rost) {
  const u = rost.uniform || {}, cor = /^[0-9a-f]{6}$/i.test(u.color || '') ? u.color : rost.team.color || 'FFFFFF';
  const outra = [u.alternateColor, rost.team.alternateColor, rost.team.color, claro(cor) ? '1B2A4A' : 'FFFFFF'].find(x => /^[0-9a-f]{6}$/i.test(x || '') && longe(x, cor));
  return { camisa: hex(cor), detalhe: hex(outra), calcao: hex(outra), meia: hex(cor), numero: hex(longe(cor, outra) && claro(cor) !== claro(outra) ? outra : claro(cor) ? '17120F' : 'FFFFFF') };
}
// clube atual: a camisa titular escrita no tatica_temas.yml (a ESPN só dá 2 cores, sem listra, e às vezes a do jogo é a reserva)
const uniformeDoClube = team => { const u = Object.entries(lerTemas().uniformes || {}).find(([n]) => [team.displayName, team.shortDisplayName, team.name].some(x => x && r.norm(x) === r.norm(n))); return u ? u[1] : null; };
// cor dos nomes e linhas no quadro escuro: clara o bastante para ler
const corNoQuadro = u => [u.camisa, u.detalhe, u.listra, u.faixa].filter(Boolean).find(x => claro(x)) || clarear(u.camisa);
const clarear = h => { const n = parseInt(hex(h).slice(1), 16), m = v => Math.round(v + (255 - v) * 0.5).toString(16).padStart(2, '0'); return '#' + (m(n >> 16) + m((n >> 8) & 255) + m(n & 255)).toUpperCase(); };
// o visual de cada boneco só existe para os times que já têm ficha; os outros usam um boneco padrão, igual para todos
const VISUAIS = Object.fromEntries(Object.values(FICHAS).flatMap(t => Object.values(t.jogadores).map(j => [r.norm(j.nome), j.visual])));
function lerTime(rost, extra = {}) {
  const tit = (rost.roster || []).filter(x => x.starter), lugares = {}, jogadores = {};
  if (!BASES[rost.formation] || tit.length !== 11) return null;
  for (const x of tit) { const n = Number(x.jersey), l = Number(x.formationPlace); if (!n || !(l >= 1 && l <= 11) || lugares[l] || jogadores[n]) return null; lugares[l] = n; jogadores[n] = { nome: nomeCurto(x.athlete, extra.brasileiro), inteiro: x.athlete.displayName }; }
  const conhecidos = Object.values(jogadores).map(j => VISUAIS[r.norm(j.nome)]), usa = conhecidos.filter(Boolean).length >= 9;
  Object.values(jogadores).forEach((j, i) => { j.visual = (usa && conhecidos[i]) || NEUTRO; });
  const uniforme = extra.uniforme || uniformeDoClube(rost.team) || uniformeEspn(rost);
  return { nome: extra.nome || rost.team.displayName, cor: corNoQuadro(uniforme), uniforme, formacao: rost.formation, formacao_da_espn: true, lugares, goleiro: lugares[1], jogadores };
}
function timeDaLista(h) {   // escalação escrita no tatica_temas.yml ou ficha pronta
  if (h.ficha) { const f = FICHAS[h.ficha]; return { ...f, nome: h.nome, lugares: h.camisas ? Object.fromEntries(h.camisas.map((n, i) => [i + 1, n])) : f.lugares, goleiro: h.camisas ? h.camisas[0] : f.goleiro }; }
  return { nome: h.nome, cor: corNoQuadro(h.uniforme), uniforme: h.uniforme, formacao: h.formacao, semNumero: true, goleiro: 1,
    lugares: Object.fromEntries(h.lugares.map((_, i) => [i + 1, i + 1])), jogadores: Object.fromEntries(h.lugares.map((n, i) => [i + 1, { nome: n, visual: NEUTRO }])) };
}

// ------------------------------------------------------------------ internet: ESPN
async function espn(url) {
  let ultimo;
  for (let t = 1; t <= 2; t++) try {
    const resp = await c.buscar(url + (url.includes('?') ? '&' : '?') + 'lang=pt&region=br', { headers: { 'user-agent': 'Mozilla/5.0 (compatible; robo-varzeiro/1.0)', 'accept-encoding': 'gzip' } }, 25000);
    if (!resp.ok) throw new Error('HTTP ' + resp.status);
    return await resp.json();
  } catch (e) { ultimo = e; await c.dormir(1500 * t); }
  throw new Error('ESPN: ' + ultimo.message);
}
const escalacao = async (liga, evento, teste) => ((await espn(ESPN + liga + '/summary?event=' + evento)).rosters || []).find(teste);
async function carregarHistorico(h) {
  if (!h.jogo) return timeDaLista(h);
  const ev = ((await espn(ESPN + h.jogo.liga + '/scoreboard?dates=' + h.jogo.data)).events || []);
  for (const e of ev) { const x = await escalacao(h.jogo.liga, e.id, y => y.team.abbreviation === h.jogo.time); const t = x && lerTime(x, { ...h, brasileiro: /^(bra|conmebol)/.test(h.jogo.liga) }); if (t) return t; }
  throw new Error('a ESPN não trouxe a escalação de ' + h.nome);
}
// Os líderes de cada liga, do melhor aproveitamento para o pior (puro)
function lideres(tabelas, agora = new Date()) {
  return tabelas.flatMap(({ liga, tabela }) => ((((tabela.children || [])[0] || {}).standings || {}).entries || []).map(e => {
    const v = Object.fromEntries((e.stats || []).map(x => [x.name, x.value]));
    return { chave: 'espn' + e.team.id, id: e.team.id, nome: e.team.shortDisplayName || e.team.displayName, time: e.team, liga, jogos: v.gamesPlayed, vitorias: v.wins, empates: v.ties, derrotas: v.losses, gols: v.pointsFor, pos: v.rank, media: v.points / (v.gamesPlayed || 1) };
  }).filter(x => x.pos <= 2 && x.jogos >= 8)).sort((a, b) => a.pos - b.pos || b.media - a.media);
}
// Os 6 últimos jogos: a formação mais usada e a última escalação nela
const jogosDe = async x => { const d = await espn(ESPN + x.liga.codigo + '/teams/' + x.id + '/schedule'); if (d.team && x.time) for (const k of ['color', 'alternateColor']) if (!x.time[k] && d.team[k]) x.time[k] = d.team[k];   // a tabela vem sem as cores
  return (d.events || [])
    .filter(e => (((e.competitions || [])[0] || {}).status || {}).type && e.competitions[0].status.type.completed).sort((a, b) => Date.parse(b.date) - Date.parse(a.date)).slice(0, 6); };
// campeonato parado não entra nem na votação: não daria para fazer o vídeo depois
const jogando = async (x, agora) => { const j = await jogosDe(x).catch(() => []); return !!j.length && new Date(agora) - Date.parse(j[0].date) < 21 * DIA; };
async function carregarEmAlta(x, agora = new Date()) {
  const jogos = await jogosDe(x);
  if (!jogos.length || new Date(agora) - Date.parse(jogos[0].date) > 35 * DIA) throw new Error(x.nome + ' está sem jogar há mais de 35 dias');
  const times = [];
  for (const j of jogos) { const e = await escalacao(x.liga.codigo, j.id, y => String(y.team.id) === String(x.id)).catch(() => null); if (e && e.formation) times.push(e); await c.dormir(300); }
  const conta = {}; times.forEach(t => { conta[t.formation] = (conta[t.formation] || 0) + 1; });
  const mais = Object.keys(conta).sort((a, b) => conta[b] - conta[a])[0];
  const t = times.filter(y => y.formation === mais).map(y => lerTime(y, { nome: x.nome, brasileiro: x.liga.codigo === 'bra.1' })).find(Boolean);
  if (!t) throw new Error('sem escalação completa de ' + x.nome + ' (' + (mais || 'sem formação') + ')');
  return Object.assign(t, { vezes: conta[mais], de: times.length });
}

// ------------------------------------------------------------------ fatos: pesquisa e checagem
const JOGADAS = Object.keys(MOVIMENTOS).filter(m => m !== 'formacao');
const TEM_LADO = m => MOVIMENTOS[m].faz.length > 0;
const destacados = (time, m, lado) => (MOVIMENTOS[m].faz(lado).olha || []).map(p => time.jogadores[camisaDe(time, p)].nome);
const mesmoNome = (a, b) => { const x = r.norm(a).split(' '), y = r.norm(b).split(' '); return !!a && !!b && (x.every(p => y.includes(p)) || y.every(p => x.includes(p))); };
// Jogadas em que um jogador faz o papel sozinho: o fato tem que falar DELE (senão o desenho mostraria o jogador errado)
const DE_UM = ['ponta_por_dentro', 'lateral_por_dentro', 'lateral_sobe', 'meia_chega_na_area', 'centroavante_recua', 'centroavante_circula', 'ponta_ataca_espaco', 'ponta_abre_lateral', 'volante_na_saida', 'meia_persegue'];
// Fatos confirmados → jogadas que dá para desenhar (puro, testável)
// quem FAZ a jogada (o que se mexe): é ele que a matéria precisa citar, não basta aparecer em destaque
const FAZ = { ponta_por_dentro: 'ponta', ponta_ataca_espaco: 'ponta', lateral_por_dentro: 'lateral', lateral_sobe: 'lateral', meia_chega_na_area: 'meia', meia_persegue: 'meia' };
const quemFaz = (time, m, lado) => time.jogadores[camisaDe(time, FAZ[m] ? FAZ[m] + '_' + lado : /^volante/.test(m) ? 'volante' : 'centroavante')].nome;
// Com dois homens à frente da zaga, a ESPN não diz qual deles recua. A matéria diz: os dois trocam de lugar no quadro
// (Flamengo 2019: a voz falava do Arão e quem recuava era o Gerson). Devolve um time novo ou o mesmo.
function acertarVolante(time, afirmacoes) {
  const a = (afirmacoes || []).find(x => x.movimento === 'volante_na_saida' && x.status !== 'NÃO ENCONTRADO' && (x.jogadores || []).length), base = BASES[time.formacao], v = PAPEIS[time.formacao].volante;
  if (!a || a.jogadores.some(n => mesmoNome(n, time.jogadores[time.lugares[v]].nome))) return time;
  const l = Object.keys(base).map(Number).find(x => x !== v && Math.abs(base[x][1] - base[v][1]) <= 2 && base[x][0] > 30 && base[x][0] < 70 && a.jogadores.some(n => mesmoNome(n, time.jogadores[time.lugares[x]].nome)));
  return l ? { ...time, lugares: { ...time.lugares, [v]: time.lugares[l], [l]: time.lugares[v] } } : time;
}
function jogadasDosFatos(time, afirmacoes) {
  const saida = [];
  for (const a of afirmacoes || []) {
    const m = a.movimento;
    if (a.status !== 'CONFIRMADO' || !JOGADAS.includes(m) || saida.some(x => x.movimento === m)) continue;
    let lado = a.lado === 'dir' ? 'dir' : 'esq';
    if (DE_UM.includes(m)) {
      const lados = TEM_LADO(m) ? [lado, lado === 'dir' ? 'esq' : 'dir'] : [lado];
      const certo = lados.find(l => (a.jogadores || []).some(n => (m === 'ponta_abre_lateral' ? destacados(time, m, l) : [quemFaz(time, m, l)]).some(d => mesmoNome(n, d))));
      if (!certo) continue;
      lado = certo;
    }
    saida.push({ movimento: m, lado, fato: a.texto });
  }
  return saida;
}
const esquema = props => ({ type: 'OBJECT', properties: props, required: Object.keys(props) });
const TXT = { type: 'STRING' }, lista = items => ({ type: 'ARRAY', items });
// loja, enciclopédia aberta ou escrita por IA, rede social e jogo de videogame não são matéria
const NAO_VALE = /lazada|shopee|amazon|aliexpress|mercadoli|ebay|grokipedia|wikipedia|fandom|reddit|quora|pinterest|facebook|instagram|tiktok|youtube|fmscout|footballmanager|rotowire|sofifa|futbin|(^|\.)ea\.com/i;
async function buscarFatos(cfg, alvo, time, emAlta, agora = new Date()) {
  // análise tática boa sai pouco em português: aqui vale matéria em qualquer língua (a regra dos 2 veículos é a mesma)
  const conf = Object.assign({}, cfg, { atemporal: true, qualquer_idioma: true, max_texto: 9000 }), extras = (cfg.veiculos_extras || []).concat(lerTemas().veiculos || []);
  // a matéria tem que falar do time (nome em português, em inglês ou o nome inteiro da ESPN) e de pelo menos 2 titulares
  const chaves = [alvo.nome, alvo.en, (alvo.time || {}).displayName].filter(Boolean).map(x => r.norm(x).split(' ')[0]).concat(/^Holanda/.test(alvo.nome) ? ['dutch', 'netherlands'] : []);
  const boa = f => { if (NAO_VALE.test(f.dominio)) return false; const t = r.norm(f.titulo + ' ' + (f.completo || f.trecho)); return chaves.some(k => t.includes(k)) && Object.values(time.jogadores).filter(j => t.includes(r.norm(j.nome))).length >= 2; };
  const nomes = Object.values(time.jogadores).map(j => j.nome), papel = p => time.jogadores[camisaDe(time, p)].nome, ano = c.partesBR(new Date(agora)).ano;
  const temporada = (c.partesBR(new Date(agora)).mes >= 7 ? ano : ano - 1), t2 = temporada + '-' + String(temporada + 1).slice(2);
  const perguntas = emAlta ? ['como joga o ' + alvo.nome + ' análise tática esquema temporada ' + t2, alvo.nome + ' tactical analysis ' + t2 + ' ' + papel('centroavante') + ' ' + papel('volante') + ' full-backs pressing']
    : [(alvo.en || alvo.nome) + ' tactical analysis how they played ' + papel('centroavante') + ' ' + papel('volante') + ' full-backs pressing', 'como jogava ' + alvo.busca + ' esquema tático análise', ].slice(0, 2);
  const urls = new Set(), fontes = [];
  const buscar = async (q, max = 8) => { let n = 0; for (const f of await s.pesquisar(q, conf)) if (n < max && !urls.has(f.url) && boa(f)) { urls.add(f.url); fontes.push(f); n++; } };
  for (const q of perguntas) await buscar(q);
  const conhecido = f => r.ehOficial(f.dominio) || r.ehReconhecido(f.dominio, extras);
  let boas = fontes.sort((a, b) => conhecido(b) - conhecido(a)).slice(0, 10).map((f, i) => Object.assign(f, { n: i + 1 }));
  if (boas.length < 2) return { afirmacoes: [], fontes: boas };
  const schema = esquema({ afirmacoes: lista(esquema({ texto: TXT, movimento: { type: 'STRING', enum: JOGADAS.concat('nenhum') }, lado: { type: 'STRING', enum: ['dir', 'esq', 'nenhum'] },
    jogadores: lista(TXT), status: { type: 'STRING', enum: r.STATUS }, fontes: lista({ type: 'INTEGER' }) })) });
  const pedido = () => 'HOJE: ' + c.dataBR() + '\nTIME: ' + alvo.nome + (emAlta ? ' (temporada atual)' : ' (' + alvo.busca + ')') + '\nTITULARES: ' + nomes.join(', ') +
    '\n\nJOGADAS QUE SABEMOS DESENHAR:\n' + JOGADAS.map(m => '- ' + m + ': ' + MOVIMENTOS[m].diz).join('\n') + '\n\nMATÉRIAS:\n' + boas.map(f => '[' + f.n + '] ' + f.dominio + (f.data ? ' (' + f.data + ')' : '') + ' — ' + f.titulo + '\n' + (f.completo || f.trecho)).join('\n\n');
  const checar = async () => r.aplicarRegras(Object.assign({ veredito: '' }, await s.gemini(capricho(conf), P.TATICA_CHECAGEM, pedido(), schema, 0.1, 'Checagem da tática')), boas, extras, 1, cfg.fontes_unicas_confiaveis || []);
  let k = await checar();
  // faltou fonte? busca dirigida para até 2 fatos de fonte única que sabemos desenhar, e checa tudo de novo
  if (jogadasDosFatos(acertarVolante(time, k.afirmacoes), k.afirmacoes).length < 3) {
    const sos = k.afirmacoes.filter(a => a.status === 'FONTE ÚNICA' && jogadasDosFatos(time, [{ ...a, status: 'CONFIRMADO' }]).length).slice(0, 2), antes = fontes.length;
    for (const a of sos) await buscar(alvo.nome + ': ' + a.texto, 4);
    if (fontes.length > antes) { c.log('  busca dirigida: +' + (fontes.length - antes) + ' matérias'); boas = boas.concat(fontes.filter(f => !f.n)).map((f, i) => Object.assign(f, { n: i + 1 })); k = await checar(); }
  }
  await conferirDesenhos(conf, acertarVolante(time, k.afirmacoes), k.afirmacoes);
  return { afirmacoes: k.afirmacoes, ajustes: k.ajustes, fontes: boas };
}
// Modelo mais caprichado para ler muita matéria e para escrever; se a cota dele acabar, o de sempre assume
const capricho = cfg => (cfg.modelo_reserva ? Object.assign({}, cfg, { modelo: cfg.modelo_reserva, modelo_reserva: cfg.modelo }) : cfg);
// 2ª leitura: o desenho mostra mesmo o que o fato diz? (no 1º teste, "aperta em bloco" virou o desenho de recuar) Sem resposta = não desenha.
async function conferirDesenhos(cfg, time, afirmacoes) {
  const itens = afirmacoes.filter(a => a.status === 'CONFIRMADO' && a.movimento !== 'nenhum' && jogadasDosFatos(time, [a]).length);
  if (!itens.length) return;
  const v = await s.gemini(cfg, P.TATICA_DESENHO, itens.map((a, i) => { const j = jogadasDosFatos(time, [a])[0]; return (i + 1) + '. FATO: ' + a.texto + '\n   DESENHO: ' + MOVIMENTOS[a.movimento].diz + ' (em destaque: ' + (destacados(time, j.movimento, j.lado).join(', ') || 'o time todo') + ')'; }).join('\n'),
    esquema({ itens: lista(esquema({ n: { type: 'INTEGER' }, combina: { type: 'BOOLEAN' } })) }), 0, 'Conferência dos desenhos');
  itens.forEach((a, i) => { const x = (v.itens || []).find(y => Number(y.n) === i + 1); if (!x || x.combina !== true) { c.log('  desenho não combina: [' + a.movimento + '] ' + a.texto); a.movimento = 'nenhum'; } });
}
// Time histórico não muda: os fatos confirmados ficam guardados e não gastam busca de novo
async function fatosDoTime(cfg, alvo, time, emAlta) {
  const guardados = c.lerJson(ARQ.fatos, {}), g = !emAlta && guardados[alvo.chave];
  if (g && jogadasDosFatos(acertarVolante(time, g.afirmacoes), g.afirmacoes).length >= MIN_JOGADAS) { c.log('  fatos de ' + alvo.nome + ': já confirmados em ' + g.em); return g; }
  const novo = await buscarFatos(cfg, alvo, time, emAlta);
  const ok = novo.afirmacoes.filter(a => a.status === 'CONFIRMADO'), jog = jogadasDosFatos(acertarVolante(time, ok), ok);
  c.log('  fatos de ' + alvo.nome + ': ' + novo.fontes.length + ' matérias, ' + novo.afirmacoes.length + ' afirmações, ' + ok.length + ' confirmadas, ' + jog.length + ' dá para desenhar (' + jog.map(j => j.movimento).join(', ') + ')');
  for (const a of novo.afirmacoes) c.log('    ' + a.status + ' [' + a.movimento + '] ' + a.texto + ' (' + (a.veiculos || []).join(', ') + ')');
  const pronto = { em: c.dataBR(), afirmacoes: ok, fontes: novo.fontes.map(({ n, titulo, url, dominio, data, trecho }) => ({ n, titulo, url, dominio, data, trecho: String(trecho || '').slice(0, 300) })) };
  if (!emAlta && jog.length >= MIN_JOGADAS) { guardados[alvo.chave] = pronto; c.salvarJson(ARQ.fatos, guardados); }
  return pronto;
}

// ------------------------------------------------------------------ cenas: escolhidas e desenhadas pelo código (puro, testável)
// Cada cena leva: bloco (desenho), n do time, "mostra" (o que a IA precisa dizer) e "fato" (o que ela pode afirmar)
function cenasDeUmTime(time, jogadas, numeros) {
  const lista = [{ bloco: { tipo: 'capa', capa: capaDoTime(time, jogadas) }, papel: 'capa', mostra: 'capa: pergunta curta que dá vontade de ver, com o nome do time' }];
  if (numeros) lista.push({ papel: 'numeros', bloco: { tipo: 'numeros', dono: 'A', itens: numeros.itens }, fato: numeros.fato, mostra: 'os números da campanha (vitórias, derrotas e gols), por extenso' });
  if (time.formacao_da_espn) lista.push({ papel: 'formacao', bloco: montarBloco(time, { movimento: 'formacao', destaca: ['centroavante'] }), fato: 'Formação ' + time.formacao + (time.vezes ? ' em ' + time.vezes + ' dos últimos ' + time.de + ' jogos' : ''), mostra: 'a formação do time, com o ' + time.jogadores[camisaDe(time, 'centroavante')].nome + ' na frente' });
  // a jogada que mostra o ponto fraco fecha o vídeo
  const ordem = jogadas.slice(0, MAX_JOGADAS).sort((a, b) => (a.movimento === 'linha_alta') - (b.movimento === 'linha_alta'));
  let antes = null;
  for (const j of ordem) {
    const continua = j.movimento === 'ponta_ataca_espaco' && antes && /^centroavante/.test(antes.mov);
    const bloco = montarBloco(time, { movimento: j.movimento, lado: j.lado, continua }, antes && antes.estado);
    lista.push({ papel: 'jogada', movimento: j.movimento, bloco, fato: j.fato, mostra: MOVIMENTOS[j.movimento].diz + quem(time, bloco) }); antes = { estado: bloco.estado, mov: j.movimento };
  }
  return lista;
}
const quem = (time, b) => ' · em destaque: ' + (b.olha || []).filter(x => x[0] === 'A' || true).map(x => (time.jogadores[x.slice(1)] || {}).nome).filter(Boolean).join(', ');
const capaDoTime = (time, jogadas) => { const n = camisaDe(time, 'centroavante'), outros = jogadas.flatMap(j => (MOVIMENTOS[j.movimento].faz(j.lado).olha || []).map(p => camisaDe(time, p))).concat(camisaDe(time, 'ponta_esq')); return [['A', n], ['A', outros.find(x => x !== n)]]; };
const paraDuelo = jogadas => jogadas.filter(j => RESPOSTAS[j.movimento]);
function cenasDoDuelo(A, B, jogA, jogB) {
  const a = paraDuelo(jogA)[0], b = paraDuelo(jogB).find(x => x.movimento !== a.movimento) || paraDuelo(jogB)[0], times = { A, B };
  const lista = [{ papel: 'capa', bloco: { tipo: 'capa', versus: 1, capa: [['A', camisaDe(A, 'centroavante')], ['B', camisaDe(B, 'centroavante')]] }, mostra: 'capa: pergunta curta sobre o duelo (quem marca quem, quem resolve o quê), com os dois times' }];
  for (const [dono, j] of [['A', a], ['B', b]]) {
    const d = montarDuelo(times, dono, j.movimento, j.lado), rival = dono === 'A' ? 'B' : 'A', R = RESPOSTAS[j.movimento];
    const nomes = (l, bl) => ' · em destaque: ' + bl.olha.filter(x => x[0] === l).map(x => times[l].jogadores[x.slice(1)].nome).join(', ');
    lista.push({ papel: 'jogada', lado: dono, movimento: j.movimento, bloco: d.ataque, rival: times[rival].nome, fato: times[dono].nome + ': ' + j.fato, mostra: times[dono].nome + ' ataca: ' + MOVIMENTOS[j.movimento].diz + '. Problema que isso criaria para o ' + times[rival].nome + ' (suposição: use "ficaria", "sofreria"): ' + R.problema + nomes(dono, d.ataque) },
      { papel: 'resposta', lado: dono, bloco: d.resposta, mostra: 'a saída do ' + times[rival].nome + ' (é análise: use "a saída", "poderia"): ' + R.diz + nomes(rival, d.resposta) });
  }
  return lista;
}
// Mesmo técnico: uma cena por ano. O fato sai pronto do código (jogo, formação e quem está em cada lugar)
function cenasDoTecnico(tema, times) {
  return [{ papel: 'capa', bloco: { tipo: 'capa', titulo: tema.nome.toUpperCase(), capa: [['A', camisaDe(times[0], 'centroavante')], [LT.letra(times.length - 1), camisaDe(times[times.length - 1], 'centroavante')]] },
    fato: tema.tecnico + ' é o técnico dos ' + times.length + ' times; cada um com uma formação', mostra: 'capa: pergunta curta sobre o mesmo técnico, ' + tema.tecnico + ', com ' + times.length + ' desenhos diferentes (sem citar jogador)' }]
    .concat(times.map((t, i) => ({ papel: 'ano', bloco: LT.blocoDoAno(times, i), fato: t.nome + ', ' + t.partida + ': formação ' + t.formacao + ', ' + LT.descrever(t), mostra: 'o quadro do ' + t.nome + ' nesse jogo, com as linhas da formação' })));
}
async function carregarTecnico(tema) {
  const times = [];
  for (const j of tema.jogos) try {
    const t = await carregarHistorico({ nome: tema.clube + ' ' + j.ano, uniforme: tema.uniforme, jogo: j });
    if (times.some(x => x.formacao === t.formacao)) c.log('  ' + t.nome + ': formação repetida (' + t.formacao + '), fica de fora');
    else times.push(Object.assign(t, { ano: j.ano, partida: j.partida }));
  } catch (e) { c.log('  ' + tema.clube + ' ' + j.ano + ' fica de fora: ' + e.message); }
  if (times.length < MIN_ANOS) throw new Error('só ' + times.length + ' desenhos diferentes com escalação completa');
  return times;
}
const RUINS = /\b(venceria|ganharia|perderia|golearia|empataria|favorito|quem (?:ganha|vence|leva)|melhor time)\b/;
const SEM_ACENTO = /(?<![\p{L}])(ate|saida|nao|voce|tatica|adversario|entao|tambem|area|so|proprio|espaco|direcao|posicao|marcacao|pressao|atras|tres|analise|rapido|proximo|historico|\p{L}+(?:cao|coes))(?![\p{L}])/iu;
// Mesmo técnico: a escalação diz onde o jogador ficava, não o que ele fazia (31/12: a IA escreveu "apoiava" e "serviam" sem fonte)
const ACAO = /\b(arm|serv|apoi|marc|cobr|cri|recu|sub|desc|flutu|circul|press|ataca|corr|distribu|lanc|finaliz|proteg|infiltr|invert|troc)(ava|avam|ia|iam|ou|aram|iu|iram|va|vam|ando|endo|indo)\b/;
// Duelo: o vídeo imagina o confronto, não conta um jogo. Frase que fala do rival no passado ("o Brasil sofria") conta como fato o que é suposição (31/12/2026).
const PASSADO = /\b\w{2,}(ava|avam|ia|iam|ou|aram|eu|eram|iu|iram)\b/, SUPOE = /\b\w*[aei]ria(m)?\b/;
function efeitoComoFato(pt, rival) {
  const nome = r.norm(rival).replace(/\b\d+\b/g, ' ').replace(/\s+/g, ' ').trim();
  return !nome ? '' : String(pt).split(/(?<=[.!?])\s+/).find(f => {
    const t = ' ' + r.norm(f) + ' ';
    return t.includes(' ' + nome + ' ') && PASSADO.test(t.replaceAll(' ' + nome + ' ', ' ')) && !SUPOE.test(t);
  }) || '';
}
// Conferência do texto pelo código (puro, testável): devolve [{ cena, problema }]
function conferirTexto(k, cenas, cfg = {}) {
  const probs = [], porN = new Map((k.cenas || []).map(x => [Number(x.n), x]));
  cenas.forEach((c0, i) => {
    const x = porN.get(i + 1), diz = p => probs.push({ cena: i + 1, problema: p });
    if (!x || !String(x.pt || '').trim() || !String(x.en || '').trim()) return diz('faltou a fala em português ou em inglês');
    const n = x.pt.trim().split(/\s+/).length;
    if (n > (c0.papel === 'capa' ? 18 : 30)) diz('fala longa demais (' + n + ' palavras)');
    if (SEM_ACENTO.test(x.pt)) diz('falta acento: "' + x.pt.match(SEM_ACENTO)[0] + '"');
    if (/\d/.test(x.pt)) diz('número em algarismo na fala: escreva por extenso');
    const t = r.norm(x.pt);
    if (c0.papel === 'ano' && ACAO.test(t)) diz('diga só onde o jogador ficava, não o que ele fazia: "' + t.match(ACAO)[0] + '"');
    const inventou = c0.rival && efeitoComoFato(x.pt, c0.rival);
    if (inventou) diz('o duelo é imaginário: o efeito no ' + c0.rival + ' é suposição, use "ficaria", "sofreria": "' + inventou + '"');
    if (RUINS.test(t)) diz('não diga quem venceria nem quem é melhor');
    for (const p of cfg.palavras_proibidas || []) if ((' ' + t + ' ').includes(' ' + r.norm(p) + ' ')) diz('palavra proibida: ' + p);
  });
  return probs;
}
// Junta as falas nos desenhos. fora = números das cenas que o editor cortou. Devolve null se sobrou pouco.
function fechar(tipo, times, cenas, k, fora, opcoes) {
  const sai = new Set(fora);
  if (tipo === 'duelo' && sai.size) return null;   // no duelo cada cena depende da outra
  const ficam = cenas.map((x, i) => ({ ...x, n: i + 1, texto: (k.cenas || []).find(y => Number(y.n) === i + 1) || {} })).filter(x => !sai.has(x.n) || x.papel === 'capa');
  if (tipo === 'tecnico') return fecharTecnico(times, ficam, sai);
  if (ficam.filter(x => x.papel === 'jogada').length < MIN_JOGADAS) return null;
  const nomes = times.map(t => t.nome).join(' contra ');
  const reserva = tipo === 'em_alta' ? ['Como joga o ' + nomes + '?', 'How do ' + times[0].nome + ' play?'] : ['Como jogava o ' + nomes + '?', 'How did ' + times[0].nome + ' play?'];
  const rotulo = tipo === 'em_alta' ? { pt: 'COMO JOGA?', en: 'HOW THEY PLAY' } : tipo === 'historico' ? { pt: 'COMO JOGAVA?', en: 'HOW THEY PLAYED' } : undefined;
  const blocos = ficam.map(x => { const usa = !(x.papel === 'capa' && sai.has(x.n)); return { ...x.bloco, ...(x.papel === 'capa' ? { rotulo } : {}), pt: usa ? x.texto.pt.trim() : reserva[0], en: usa ? x.texto.en.trim() : reserva[1] }; });
  const que = tipo === 'duelo' ? ['Qual duelo', 'Which duel', 'O mais votado ganha vídeo.'] : ['Qual time', 'Which team', 'O mais votado ganha vídeo.'];
  blocos.push({ tipo: 'voto', opcoes: opcoes.map(o => ({ letra: o.letra, times: o.times })), pt: que[0] + ' você quer ver agora: A, B ou C? Comenta a letra! ' + que[2], en: que[1] + ' is next: A, B or C? Comment the letter! The top pick gets a video.' });
  return { blocos, telas: ficam.map(x => String(x.texto.tela || '').trim()) };
}

function fecharTecnico(times, ficam, sai) {
  const { extenso } = require('./placar'), quais = ficam.filter(x => x.papel === 'ano').map(x => x.n - 2), n = quais.length;
  if (n < MIN_ANOS) return null;
  const EN = { 4: 'four', 5: 'five', 6: 'six', 7: 'seven' }, q = extenso(n), Q = q[0].toUpperCase() + q.slice(1);
  // se algum ano caiu, a pergunta da IA pode citar a quantidade errada: entra a pronta
  const blocos = ficam.map(x => (x.papel === 'capa' ? { ...x.bloco, capa: [quais[0], quais[n - 1]].map(i => [LT.letra(i), camisaDe(times[i], 'centroavante')]), rotulo: { pt: n + ' TIMES, ' + n + ' DESENHOS', en: n + ' TEAMS, ' + n + ' SHAPES' },
    ...(sai.size ? { pt: 'Mesmo técnico, ' + q + ' desenhos. Você lembra de todos?', en: 'Same coach, ' + EN[n] + ' shapes. Do you remember them all?' } : { pt: x.texto.pt.trim(), en: x.texto.en.trim() }) }
    : { ...x.bloco, pt: x.texto.pt.trim(), en: x.texto.en.trim() }));
  blocos.push({ ...LT.blocoFinal(times, quais), pt: Q + ' times, ' + q + ' desenhos. De qual você mais gostava? Comenta o ano!', en: EN[n][0].toUpperCase() + EN[n].slice(1) + ' teams, ' + EN[n] + ' shapes. Which one was your favourite? Comment the year!' });
  return { blocos, telas: ficam.map(x => String(x.texto.tela || '').trim()) };
}

// ------------------------------------------------------------------ texto: a IA escreve, outra leitura confere
const blocoCenas = cenas => cenas.map((x, i) => 'CENA ' + (i + 1) + ': ' + x.mostra + (x.fato ? '\n   FATO CONFIRMADO: ' + x.fato : '')).join('\n');
async function escrever(cfg, tipo, times, cenas) {
  const schema = esquema({ cenas: lista(esquema({ n: { type: 'INTEGER' }, pt: TXT, en: TXT, tela: TXT })), titulo: TXT, descricao: TXT, hashtags: lista(TXT) });
  const base = 'TIPO: ' + NOMES[tipo] + '\nTIMES: ' + times.map(t => t.nome + ' (titulares: ' + Object.values(t.jogadores).map(j => j.nome).join(', ') + ')').join(' | ') + '\n\n' + blocoCenas(cenas);
  let k = null, probs = [];
  for (let t = 0; t < 3; t++) {
    k = await s.gemini(capricho(cfg), P.TATICA_ROTEIRO, base + (k ? '\n\nSUA VERSÃO ANTERIOR (JSON):\n' + JSON.stringify(k) + '\n\nCORRIJA SÓ ISTO:\n' + probs.map(p => '- cena ' + p.cena + ': ' + p.problema).join('\n') : ''), schema, 0.6, 'Roteiro da tática');
    probs = conferirTexto(k, cenas, cfg);
    if (!probs.length) {
      const v = await s.gemini(cfg, P.TATICA_REVISAO, base + '\n\nROTEIRO:\n' + k.cenas.map(x => 'CENA ' + x.n + ': pt "' + x.pt + '" | en "' + x.en + '" | tela "' + x.tela + '"').join('\n') + '\nTÍTULO: ' + k.titulo + '\nDESCRIÇÃO: ' + k.descricao,
        esquema({ problemas: lista(esquema({ cena: { type: 'INTEGER' }, problema: TXT })) }), 0, 'Revisão da tática');
      probs = (v.problemas || []).filter(p => p.cena >= 0 && p.cena <= cenas.length);
    }
    c.log('  roteiro, versão ' + (t + 1) + ': ' + (probs.length ? probs.map(p => 'cena ' + p.cena + ' ' + p.problema).join(' | ') : 'limpo'));
    if (!probs.length) break;
  }
  // título e descrição: ano e formação em algarismo; descrição com erro de acento dá lugar à pronta
  const troca = x => trocasDaLegenda(times).reduce((v, [de, para]) => v.replaceAll(de, para), String(x || '').trim());
  k.titulo = troca(k.titulo); k.descricao = troca(k.descricao);
  if (SEM_ACENTO.test(k.descricao)) k.descricao = 'Quadro tático em pixel art: ' + times.map(t => t.nome).join(' x ') + ', jogada por jogada.';
  if (SEM_ACENTO.test(k.titulo)) k.titulo = NOMES[tipo] + ': ' + times.map(t => t.nome).join(' x ');
  return { k, probs };
}

// ------------------------------------------------------------------ um tema inteiro
const siglas = o => (o.en ? { pt: o.nome.toUpperCase(), en: o.en.toUpperCase() } : o.nome.toUpperCase());
const ABC = lista => lista.slice(0, 3).map((o, i) => Object.assign({ letra: 'ABC'[i] }, o));
async function montarTema(cfg, tipo, tema, outros, temas) {
  if (tipo === 'tecnico') {
    const times = await carregarTecnico(tema), cenas = cenasDoTecnico(tema, times), { k, probs } = await escrever(cfg, tipo, times, cenas);
    if (probs.some(p => p.cena === 0)) throw new Error('título ou descrição com problema: ' + probs.map(p => p.problema).join(' | '));
    const pronto = fechar(tipo, times, cenas, k, probs.map(p => p.cena), []);
    if (!pronto) throw new Error('o roteiro não ficou limpo: ' + probs.map(p => 'cena ' + p.cena + ' ' + p.problema).join(' | '));
    return { tipo, chave: tema.chave, nome: tema.nome, times, fatos: times.map(() => ({ afirmacoes: [], fontes: [] })), k, opcoes: [], ...pronto };
  }
  const historico = k => temas.historicos.find(h => h.chave === k);
  const alvos = tipo === 'duelo' ? tema.par.map(historico) : [tema], emAlta = tipo === 'em_alta';
  const times = [], fatos = [], jogadas = [];
  for (const a of alvos) {
    let t = emAlta ? await carregarEmAlta(a) : await carregarHistorico(a);
    const f = await fatosDoTime(cfg, a, t, emAlta); t = acertarVolante(t, f.afirmacoes);
    const j = jogadasDosFatos(t, f.afirmacoes);
    if (tipo === 'duelo' ? !paraDuelo(j).length : j.length < MIN_JOGADAS) throw new Error('poucos fatos confirmados sobre ' + a.nome + ' (' + j.length + ' jogada)');
    times.push(t); fatos.push(f); jogadas.push(j);
  }
  const numeros = emAlta && { itens: [[tema.vitorias, { pt: 'vitórias', en: 'wins' }], [tema.derrotas, { pt: tema.derrotas === 1 ? 'derrota' : 'derrotas', en: tema.derrotas === 1 ? 'loss' : 'losses' }], [tema.gols, { pt: 'gols', en: 'goals' }]],
    fato: tema.liga.nome + ': ' + tema.pos + 'º lugar, ' + tema.jogos + ' jogos, ' + tema.vitorias + ' vitórias, ' + tema.empates + ' empates, ' + tema.derrotas + ' derrotas, ' + tema.gols + ' gols marcados (ESPN, ' + c.dataBR() + ')' };
  const cenas = tipo === 'duelo' ? cenasDoDuelo(times[0], times[1], jogadas[0], jogadas[1]) : cenasDeUmTime(times[0], jogadas[0], numeros);
  const { k, probs } = await escrever(cfg, tipo, times, cenas);
  if (probs.some(p => p.cena === 0)) throw new Error('título ou descrição com problema: ' + probs.map(p => p.problema).join(' | '));
  const opcoes = ABC(outros.map(o => ({ chave: o.chave, nome: o.par ? o.par.map(x => historico(x).nome).join(' x ') : o.nome,
    times: (o.par ? o.par.map(historico) : [o]).map(h => [siglas(h), h.uniforme || (h.ficha ? FICHAS[h.ficha].uniforme : uniformeDoClube(h.time || {}) || uniformeEspn({ team: h.time || {} }))]) })));
  if (opcoes.length < 3) throw new Error('faltam opções para a votação');
  const pronto = fechar(tipo, times, cenas, k, probs.map(p => p.cena), opcoes);
  if (!pronto) throw new Error('o roteiro não ficou limpo: ' + probs.map(p => 'cena ' + p.cena + ' ' + p.problema).join(' | '));
  return { tipo, chave: tema.chave, nome: tema.nome || opcoes.nome, alvos, times, fatos, k, opcoes, numeros, ...pronto };
}

// ------------------------------------------------------------------ a pauta, no formato que o resto do robô entende
function montarPauta(m, id, edicao, agora, validade) {
  const falas = m.blocos.map(b => b.pt), jog = m.blocos.slice(1, -1), tec = m.tipo === 'tecnico', nome = tec ? m.nome : m.times.map(t => t.nome).join(' x ');
  const espnFonte = { n: 99, dominio: 'espn.com.br', url: 'https://www.espn.com.br/futebol/', titulo: 'Escalações, formações e tabela — ESPN', data: '', trecho: '' };
  const noticias = m.times.map((t, i) => {
    const daEspn = t.formacao_da_espn ? [{ texto: 'Formação ' + t.formacao + ' e escalação' + (t.partida ? ' (' + t.partida + ')' : ''), status: 'CONFIRMADO', fontes: [99], veiculos: ['ESPN'] }].concat(m.numeros ? [{ texto: m.numeros.fato, status: 'CONFIRMADO', fontes: [99], veiculos: ['ESPN'] }] : []) : [];
    return { n: i + 1, manchete: 'Tática: ' + t.nome, assunto: 'tática ' + t.nome, editoria: 'tática', nota: 0, checagem: { fato_central: 'Como ' + (m.tipo === 'em_alta' ? 'joga' : 'jogava') + ' o ' + t.nome, afirmacoes: m.fatos[i].afirmacoes.concat(daEspn), ressalvas: '', lados: '', veredito: 'PASSA' },
      fontes: m.fatos[i].fontes.concat(daEspn.length ? [espnFonte] : []) };
  });
  const iso = new Date(agora).toISOString();
  const roteiro = { serie: NOMES[m.tipo], gancho_fala: falas[0], gancho_tela: nome, cenas: jog.map((b, i) => ({ noticia: Math.max(0, 'ABCDEFG'.indexOf(b.dono)) + 1, fala: b.pt, tela: m.telas[i + 1] || nome, editoria: 'tática' })),
    fechamento_fala: falas[falas.length - 1], fechamento_tela: tec ? 'Comenta o ano!' : m.opcoes.map(o => o.letra + ' ' + o.nome).join(' · '), titulo: String(m.k.titulo || nome).trim().slice(0, 95), descricao: String(m.k.descricao || '').trim(),
    pergunta: tec ? 'De qual você mais gostava? ' + m.blocos[m.blocos.length - 1].itens.map(x => x.ano).join(', ') + '. Comenta o ano!' : 'Qual você quer ver agora? ' + m.opcoes.map(o => o.letra + ') ' + o.nome).join('  '), hashtags: [...new Set(['futebol', 'tatica'].concat((m.k.hashtags || []).map(h => r.norm(h).replace(/[^a-z0-9]/g, '')).filter(Boolean)))].slice(0, 6) };
  return { id, criada_em: iso, status: 'aguardando', categoria: 'tatica', edicao, vence_em: new Date(new Date(agora).getTime() + validade * 3600000).toISOString(), tema: NOMES[m.tipo] + ': ' + nome,
    tatica: { tipo: m.tipo, chave: m.chave, opcoes: m.opcoes.map(({ letra, chave, nome: n }) => ({ letra, chave, nome: n })), times: m.times, blocos: m.blocos },
    noticias, noticias_fora: [], roteiro, duracao_estimada: r.estimarDuracao(roteiro), alertas: [], historico: [{ ts: iso, acao: 'criada (tática, ' + m.tipo + ')' }] };
}

// Escolhe e monta (até 3 temas do tipo da vez; nenhum serviu, passa para o próximo tipo). Devolve { pauta, motivos }
async function criar(cfg, edicao, agora = new Date(), tipoForcado = '') {
  const pautas = require('./pautas'), todas = pautas.lerPautas(), temas = lerTemas(), votos = c.lerJsonl(ARQ.votos), motivos = [];
  const primeiro = TIPOS.includes(tipoForcado) ? tipoForcado : proximoTipo(todas), i0 = TIPOS.indexOf(primeiro);
  for (const tipo of tipoForcado ? [primeiro] : TIPOS.map((_, i) => TIPOS[(i0 + i) % TIPOS.length])) {
    let lista = [];
    if (tipo === 'em_alta') {
      const tabelas = [];
      for (const liga of temas.em_alta) try { tabelas.push({ liga, tabela: await espn(TABELA + liga.codigo + '/standings') }); } catch (e) { c.log('tabela de ' + liga.nome + ': ' + e.message); }
      lista = lideres(tabelas, agora);
    } else if (tipo === 'tecnico') lista = temas.tecnicos || [];
    else lista = tipo === 'historico' ? temas.historicos : temas.duelos.map(par => ({ chave: par.join('+'), par, nome: par.join(' x ') }));
    let ordem = ordenarTemas(lista, todas, votos, tipo, tipo === 'em_alta' ? 30 : 60, agora);
    if (tipo === 'em_alta') { const vivos = []; for (const x of ordem) { if (vivos.length >= TENTATIVAS + 3) break; if (await jogando(x, agora)) vivos.push(x); } ordem = vivos; }
    for (const tema of ordem.slice(0, TENTATIVAS)) {
      c.log('tática: ' + NOMES[tipo] + ' → ' + tema.nome);
      try {
        const m = await montarTema(cfg, tipo, tema, ordem.filter(x => x !== tema), temas);
        return { pauta: montarPauta(m, c.novoId(pautas.proximoNumero(agora), agora), edicao, agora, pautas.validadeHoras(cfg, edicao)), motivos };
      } catch (e) { c.log('  não deu: ' + e.message); motivos.push(NOMES[tipo] + ' ' + tema.nome + ': ' + e.message.slice(0, 160)); }
    }
  }
  return { pauta: null, motivos };
}
async function principal(cfg, edicao, agora = new Date()) {
  const { pauta, motivos } = await criar(cfg, edicao, agora);
  if (!pauta) throw new Error('nenhum tema de tática passou na checagem hoje; se houver reserva guardada, ela sai no lugar.\n' + motivos.map(m => '• ' + m).join('\n'));
  const rv = require('./revisor'), modoRev = rv.modo(cfg);
  const decisao = modoRev === 'desligado' ? null : { acao: 'aprovar', motivos: [], avisos: motivos.map(m => 'tema trocado: ' + m) };   // já revisado cena a cena em escrever()
  pauta.revisor = { modo: modoRev, decisao: decisao && decisao.acao, em: new Date().toISOString() };
  c.salvarJson(path.join(c.ARQ.pautas, pauta.id + '.json'), pauta);
  await require('./pautas').entregar(cfg, pauta, decisao, modoRev);
  return pauta;
}

// ------------------------------------------------------------------ produção: voz do canal + motor do confronto/
async function produzir(pauta, pasta, cfg = c.lerConfig()) {
  const voz = require('./voz'), video = require('./video'), { renderizar } = require('../confronto/render'), x = pauta.tatica;
  c.log('1/2 narração: ' + x.blocos.length + ' blocos');
  const narr = await voz.gerar(x.blocos.map(b => ({ texto: b.pt })), cfg, pasta);
  c.log('2/2 desenho e montagem');
  const v = await renderizar({ nome: 'tatica', blocos: x.blocos, times: x.times, idiomas: ['pt'], pasta, audios: { pt: narr.audios }, trocas: trocasDaLegenda(x.times) });
  const segs = v.blocos.map((b, i) => ({ tipo: i === 0 ? 'gancho' : i === v.blocos.length - 1 ? 'fechamento' : 'cena', cena: i - 1, duracao: b.ate - b.de }));
  return { mp4: v.mp4, checagem: video.conferir(v.mp4, Object.assign({}, cfg, LIMITES)), voz: narr.motor, trilha: { titulo: 'trilha própria' }, animado: true, segs, semFoto: 0, cartoes: 0, prompts: [], imagens: [], imagensPorCena: [], creditos: [] };
}
// na fala, por extenso; na legenda, do jeito que se lê: "Brasil 82", "4-3-3" (puro, testável)
function trocasDaLegenda(times) {
  const { extenso } = require('./placar'), trocas = [];
  for (const t of times) {
    const ano = (t.nome.match(/\d+$/) || [])[0];
    if (ano) { const n = Number(ano) % 100, dois = n < 20 ? extenso(n) : dezena(n); trocas.push([(Number(ano) > 1999 ? 'dois mil e ' : '') + dois, ano]); if (Number(ano) > 1999) trocas.push([dois, String(n)]); else trocas.unshift(['mil novecentos e ' + dois, '19' + ano]); }
    trocas.push([t.formacao.split('-').map(x => extenso(Number(x))).join(' '), t.formacao]);
  }
  // a frase pode começar pelo ano ou pela formação ("Dois mil e vinte e três: ...")
  return trocas.flatMap(([de, para]) => [[de, para], [de[0].toUpperCase() + de.slice(1), para]]).sort((a, b) => b[0].length - a[0].length);
}
const dezena = n => ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'][Math.floor(n / 10)] + (n % 10 ? ' e ' + ['', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove'][n % 10] : '');
const LIMITES = { duracao_min_seg: 18, duracao_max_seg: 75 };

// Teste sem publicar nem gravar pauta: node robo/tatica.js --teste [em_alta|historico|duelo|tecnico] (workflow "Teste do Telegram", opção tática)
async function teste() {
  const cfg = c.lerConfig(), tipo = (process.argv[3] || '').trim(), agora = new Date(), pasta = path.join(c.RAIZ, 'saida', 'tatica');
  const { pauta, motivos } = await criar(cfg, { nome: 'tatica', tipo: 'tatica', texto: '19:00', publicar_em: agora.toISOString() }, agora, tipo);
  if (!pauta) throw new Error('nenhum tema passou:\n' + motivos.join('\n'));
  fs.mkdirSync(pasta, { recursive: true });
  c.salvarJson(path.join(pasta, 'pauta.json'), pauta);
  const res = await produzir(pauta, pasta, cfg);
  let visao = null;
  try { visao = await require('./revisor').assistirVideo(cfg, pauta, res.mp4, res.segs); } catch (e) { c.log('o revisor não assistiu: ' + e.message); }
  c.salvarJson(path.join(pasta, 'resultado.json'), { duracao: res.checagem.duracao, problemas: res.checagem.problemas, voz: res.voz, visao, motivos });
  c.log('teste pronto: ' + pauta.tema + ' · ' + res.checagem.duracao.toFixed(1) + ' s · voz ' + res.voz + ' · ' + (res.checagem.problemas.join(' · ') || 'checagem técnica ok') + ' · revisor: ' + JSON.stringify(visao && visao.problemas));
  await c.telegramArquivo('sendVideo', { caption: ('🧪 TESTE da tática — nada foi publicado\n📌 ' + pauta.tema + '\n🎙️ ' + res.voz + '\n\n' + r.legendaRede(pauta, 'instagram')).slice(0, 1000), supports_streaming: true }, { video: res.mp4 });
}

module.exports = { efeitoComoFato, acertarVolante, uniformeDoClube, trocasDaLegenda, TIPOS, NOMES, ARQ, ehTatica, lerTemas, proximoTipo, votacao, ordenarTemas, registrarVoto, nomeCurto, uniformeEspn, lerTime, timeDaLista, lideres, jogadasDosFatos, cenasDeUmTime, cenasDoDuelo, cenasDoTecnico, carregarTecnico, conferirTexto, fechar, montarPauta, criar, principal, produzir };
if (require.main === module && process.argv[2] === '--teste') teste().catch(async e => { await c.avisarErro('teste da tática', e); process.exit(1); });
