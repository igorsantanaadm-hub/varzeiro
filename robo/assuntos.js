// 🔥 Robô VARzeiro — PILOTO DOS ASSUNTOS EM ALTA (30/12/2026, pedido do Igor)
// Pergunta do piloto: notícia sobre assunto que está em alta traz mais visualizações?
// A central (repo público) guarda em assuntos/base.json o que as pessoas estão procurando. Aqui o robô só LÊ essa lista.
//   dia "alta"   = as manchetes desses assuntos entram na triagem e, se tiverem nota, são checadas primeiro
//   dia "normal" = o giro é feito como sempre; o robô só anota se alguma notícia era de assunto em alta
// Um dia sim, um dia não: em duas semanas cada grupo tem os sete dias da semana.
// É só SUGESTÃO: filtros, nota da triagem, checagem em 2 veículos e editor continuam iguais. Lista fora do ar ou velha = giro normal.
// Liga e desliga em config.yml → assuntos_em_alta. Não usa IA nem chave.
const c = require('./comum');
const r = require('./regras');

const HORA = 3600000;
const VALIDADE = { horas: 24, dias: 72, semanas: 336 };   // igual à central (src/assuntos.js)
const PERFIL = 'varzeiro';
const LISTA = 'https://raw.githubusercontent.com/igorsantanaadm-hub/central/main/assuntos/base.json';

// Dia do piloto pela data da EDIÇÃO em Brasília: repescagem e segunda tentativa caem no mesmo grupo. Puro, testável.
const grupoDoDia = publicarEm => Math.floor((Date.parse(publicarEm) - 3 * HORA) / (24 * HORA)) % 2 === 0 ? 'alta' : 'normal';

// Da lista da central para o que interessa aqui: só assuntos deste canal, que ainda valem. Puro, testável.
function doCanal(base, agora = Date.now()) {
  if (!base || !Array.isArray(base.itens) || !(agora - Date.parse(base.atualizado_em) < 26 * HORA)) return [];
  return base.itens.filter(x => x && x.situacao === 'ideia' && (x.canais || []).some(k => k.perfil === PERFIL) &&
    Date.parse(x.ultima) + (VALIDADE[x.validade] || VALIDADE.horas) * HORA > agora)
    .map(x => ({ termo: String(x.termo).slice(0, 80), volume: Number(x.volume) || 0, visto: Date.parse(x.ultima),
      manchetes: (x.noticias || []).filter(n => n && n.titulo && /^https?:\/\//.test(n.link || ''))
        .map(n => ({ titulo: String(n.titulo).replace(/\s+/g, ' ').trim().slice(0, 200), link: n.link, veiculo: String(n.veiculo || '').slice(0, 60) })) }))
    .filter(x => x.manchetes.length);
}

// Lê a lista. Nunca derruba o giro: qualquer problema vira lista vazia e uma linha no log.
async function ler(agora = Date.now(), buscar = fetch) {
  try {
    const resp = await buscar(LISTA, { signal: AbortSignal.timeout(15000) });
    if (!resp.ok) throw new Error('HTTP ' + resp.status);
    return doCanal(await resp.json(), agora);
  } catch (e) { c.log('assuntos em alta: não li a lista da central (' + e.message + '), o giro segue normal'); return []; }
}

// O que o giro usa. null = piloto desligado.
async function preparar(cfg, edicao, agora = Date.now(), buscar) {
  if (!(cfg.assuntos_em_alta || {}).ligado) return null;
  const grupo = grupoDoDia(edicao.publicar_em), quentes = await ler(agora, buscar);
  c.log('piloto dos assuntos: dia "' + grupo + '", ' + quentes.length + ' assunto(s) em alta: ' + (quentes.map(q => q.termo).join(', ') || 'nenhum'));
  return { grupo, quentes };
}

// Manchetes que entram na coleta, no formato do RSS (só no dia "alta"); passam pelos mesmos filtros das outras.
const comoFeed = piloto => !piloto || piloto.grupo !== 'alta' ? [] :
  piloto.quentes.flatMap(q => q.manchetes.map(m => Object.assign({ data: q.visto }, m)));

// Marca as notícias que tratam de assunto em alta e, no dia "alta", põe até "maximo" delas na frente da fila de checagem.
function priorizar(ordem, piloto, maximo = 2) {
  if (!piloto) return ordem;
  for (const x of ordem) {
    const q = piloto.quentes.find(k => k.manchetes.some(m => r.mesmoAssunto(m.titulo, x.titulo)));
    if (q) x.em_alta = q.termo;
  }
  if (piloto.grupo !== 'alta') return ordem;
  const frente = ordem.filter(x => x.em_alta).slice(0, maximo);
  return frente.concat(ordem.filter(x => !frente.includes(x)));
}

// Recado para o roteiro (só no dia "alta"). Vai o NÚMERO da notícia, nunca texto vindo da internet.
function recado(noticias, piloto) {
  const ns = piloto && piloto.grupo === 'alta' ? noticias.filter(n => n.em_alta).map(n => n.n) : [];
  return ns.length ? 'EM ALTA (muita gente procurando agora): NOTÍCIA ' + ns.join(', ') +
    '. Se o impacto for parecido com o das outras, comece por ela. Não diga que está em alta.' : '';
}

// O que fica guardado na pauta para a comparação (as notícias levam "em_alta" com o termo)
const registro = piloto => piloto ? { piloto_assuntos: { grupo: piloto.grupo, oferecidos: piloto.quentes.map(q => q.termo) } } : {};

module.exports = { LISTA, grupoDoDia, doCanal, ler, preparar, comoFeed, priorizar, recado, registro };
