// 📅 NOTÍCIA VELHA (01/01/2027): o Google Notícias às vezes entrega matéria antiga com a data de hoje. Foi assim que o giro de
// 01/01 (V270101-1) anunciou o penta do Palmeiras, de 06/12, como novidade: matérias da Folha de 2013 e 2015 vieram datadas de 30/12/2026.
// Três travas, todas puras e testáveis:
//   1. semVelhas()  a data escrita no título ou no endereço da matéria vale mais que a do feed; matéria velha não confirma nada.
//   2. fatoVelho()  se o checador diz que o fato tem mais de X dias, não vai ao ar.
//   3. jaNoCanal()  o que o canal já contou sobre o assunto vai para o checador, que só aprova se houver novidade.
// Assunto atemporal (história, curiosidade) não passa por aqui. Este arquivo é IGUAL no VARzeiro e no Giro 60.
const DIA = 86400000;
const data = (a, m, d) => { const t = Date.UTC(+a, m - 1, +d); return +m >= 1 && +m <= 12 && +d >= 1 && +d <= 31 ? t : 0; };

// Data escrita na própria matéria (ms) ou 0. Só no fim do título ("... - 29/08/2013 - Esporte - Folha") ou no endereço:
// data solta no meio do título costuma ser o assunto ("prazo vai até 10/01/2027").
function dataEscrita(f) {
  const t = String((f && f.titulo) || '').match(/\s[-–|]\s*(\d{2})\/(\d{2})\/((?:19|20)\d{2})\s*(?:[-–|]|$)/);
  if (t) return data(t[3], t[2], t[1]);
  const u = String((f && (f.url || f.link)) || '');
  const a = u.match(/\/((?:19|20)\d{2})[\/-](\d{1,2})[\/-](\d{1,2})(?=[\/-]|$)/); if (a && data(a[1], a[2], a[3])) return data(a[1], a[2], a[3]);
  const b = u.match(/\/(\d{1,2})\/(\d{1,2})\/((?:19|20)\d{2})(?=\/|$)/); if (b && data(b[3], b[2], b[1])) return data(b[3], b[2], b[1]);
  const m = u.match(/\/((?:19|20)\d{2})\/(\d{1,2})\//); if (m && +m[2] >= 1 && +m[2] <= 12) return Date.UTC(+m[1], +m[2], 0);   // só ano e mês: último dia do mês
  return 0;
}
// A mais antiga entre a escrita e a do feed (0 = nenhuma das duas)
function dataReal(f) {
  const feed = typeof (f && f.data) === 'number' ? f.data : Date.parse((f && f.data) || '') || 0, escrita = dataEscrita(f);
  return escrita && feed ? Math.min(escrita, feed) : escrita || feed;
}
const velha = (f, dias = 15, agora = Date.now()) => { const d = dataReal(f); return !!d && agora - d > dias * DIA; };
const semVelhas = (lista, dias, agora) => (lista || []).filter(f => !velha(f, dias, agora));

// "06/12/2026" → ms. Período ("24/12/2026 a 30/12/2026") vale pelo fim; texto sem data completa → 0 (não dá para julgar).
function dataDoFato(texto) {
  return Math.max(0, ...[...String(texto || '').matchAll(/(\d{1,2})\/(\d{1,2})\/(\d{4})/g)].map(m => data(m[3], m[2], m[1])));
}
const fatoVelho = (texto, dias = 10, agora = Date.now()) => { const d = dataDoFato(texto); return !!d && agora - d > dias * DIA; };

// Notícias que o canal já pôs no ar sobre o mesmo assunto nos últimos "dias" (a mais nova primeiro).
// mesmoAssunto(assunto, título antigo, fato antigo) → true/false; sem ela, vêm todas
const NO_AR = /^(video_aprovado|publicad[oa]|aprovada|agendad[oa]|no_ar)$/;
function jaNoCanal(pautas, assunto, mesmoAssunto, { dias = 45, agora = Date.now(), antesDe = agora, maximo = 5 } = {}) {
  const achou = [];
  const bate = (n, fato) => mesmoAssunto ? mesmoAssunto(assunto, (n.assunto || '') + ' ' + (n.manchete || ''), fato) : true;
  for (const p of pautas || []) {
    const quando = Date.parse(p && p.criada_em);
    if (!p || !NO_AR.test(p.status) || p.formato === 'semana' || !(quando < antesDe) || agora - quando > dias * DIA) continue;
    for (const n of p.noticias || []) {
      const fato = (n.checagem || {}).fato_central;
      if (fato && !n.placar && bate(n, fato)) achou.push({ quando, fato, data_do_fato: n.checagem.data_do_fato || '', pauta: p.id });
    }
  }
  return achou.sort((a, b) => b.quando - a.quando).slice(0, maximo);
}
// O fato aprovado é o mesmo que o canal já contou? Conta quantas palavras do fato novo já estavam no antigo (80% ou mais, e pelo menos 5).
// chaves = regras.chaves (as palavras que importam, sem acento). Devolve o que já foi ao ar, ou null.
function jaContado(fato, ja, chaves, parte = 0.8) {
  const novo = [...chaves(fato)];
  return (novo.length >= 5 && (ja || []).find(x => { const a = chaves(x.fato); return novo.filter(k => a.has(k)).length >= novo.length * parte; })) || null;
}
// Para quem chama: parecido() = critério folgado, só para avisar o checador (3 palavras do assunto no fato antigo já bastam)
const parecido = r => (assunto, titulo, fato) => r.mesmoAssunto(assunto, titulo) || [...r.chaves(assunto)].filter(k => r.chaves(fato).has(k)).length >= 3;
// Trava do resumo da semana: o giro de dias atrás pode ter deixado passar fato velho. Não repete no resumo o que o canal já tinha
// contado antes da semana, nem fato com mais de "dias" quando foi ao ar.
function velhaNoResumo(n, pautas, r, { dias = 10, parte = 0.8 } = {}) {
  const quando = Date.parse(n._dia) || Date.now(), k = n.checagem || {};
  if (fatoVelho(k.data_do_fato, dias, quando)) return 'fato de ' + k.data_do_fato;
  const ja = jaContado(k.fato_central, jaNoCanal(pautas, '', null, { agora: quando, antesDe: quando - 5 * DIA, maximo: 400 }), r.chaves, parte);
  return ja ? 'o canal já contou em ' + ja.pauta : '';
}
// O que entra no pedido do checador
function pedidoDatas(ja = []) {
  const dia = t => new Date(t - 3 * 3600000).toISOString().slice(0, 10).split('-').reverse().join('/');
  return '\n\nDATA DO FATO: a data ao lado de cada matéria é a de PUBLICAÇÃO e às vezes vem errada. Tire a data do fato do TEXTO das matérias; se ele não diz, ' +
    'deixe "data_do_fato" vazio, nunca copie a data da publicação. Matéria que só relembra o fato (retrospectiva, lista de campeões, "melhores do ano", matéria sobre outro ' +
    'assunto que cita o fato de passagem) não prova que ele é recente: se todas forem assim, o veredito é NÃO PUBLICAR.' +
    (ja.length ? '\nO CANAL JÁ CONTOU sobre este assunto:\n' + ja.map(x => '- em ' + dia(x.quando) + ': ' + x.fato + (x.data_do_fato ? ' (fato de ' + x.data_do_fato + ')' : '')).join('\n') +
      '\nSe a notícia de hoje é esse mesmo fato, sem novidade, o veredito é NÃO PUBLICAR. Com novidade, o fato central tem de ser a novidade.' : '');
}
module.exports = { dataEscrita, dataReal, velha, semVelhas, dataDoFato, fatoVelho, jaNoCanal, jaContado, parecido, velhaNoResumo, pedidoDatas };
