// 📺 Robô VARzeiro — RESUMO DA SEMANA (vídeo longo do YouTube, fase 2, 15/12/2026)
// Todo domingo de manhã: junta as notícias que FORAM AO AR nos giros dos últimos 7 dias (já checadas em 2 veículos) e os
// placares da semana (ESPN, das edições de placar), a IA escolhe e ordena os assuntos e escreve uma fala mais longa para
// cada capítulo, o código e o revisor conferem, a produção de sempre faz as cenas em pé (robo/producao.js) e
// robo/horizontal.js monta o vídeo DEITADO (16:9), com painel de capítulos, e a capa.
// Publicação: direto na API do YouTube (robo/youtube_envio.js), porque o Buffer só publica Shorts. Sem os segredos
// do YouTube, ou se o revisor achou problema, o vídeo vai para o Telegram e fica na aba Actions para você subir à mão.
// Nada de pesquisa nova: nenhum fato entra no resumo sem ter passado pela checagem do giro.
// Liga/desliga e limites: config.yml → semana. Registro de cada resumo: semana/S<AAMMDD>.json.
const fs = require('fs');
const os = require('os');
const path = require('path');
const c = require('./comum');
const r = require('./regras');
const P = require('./prompts');

const PASTA = path.join(c.RAIZ, 'semana');
const PADRAO = {
  cortes: 0,
  ligado: true,
  dias: 7,                 // janela: notícias dos giros dos últimos X dias
  noticias_max: 10,        // capítulos de notícia, no máximo
  noticias_min: 4,         // com menos notícias do que isso na semana, não sai resumo (avisa no Telegram)
  duracao_min_seg: 240,
  duracao_max_seg: 540,
  placares_por_liga: 3,    // jogos de cada competição no capítulo dos placares (os mais recentes)
  placares_max: 9,         // jogos no total
  montagem: 'animada',     // animada = vídeo em pé + painel · palco = tela deitada inteira, com cenas desenhadas pela IA (robo/longo)
  publicar: 'youtube',     // youtube = sobe sozinho (com os segredos do YouTube) · telegram = só manda para você subir
  blocos_por_voz: 3,       // a narração é gravada em partes de X blocos (um pedido de 6 min ao Gemini é arriscado)
  fotos_por_cena: 6,       // fotos por capítulo (uma a cada ~5 s de fala)
};
const cfgSemana = cfg => Object.assign({}, PADRAO, (cfg && cfg.semana) || {});

const PUBLICADOS = ['video_aprovado', 'publicado'];   // giro que foi ao ar (o vídeo foi aprovado e agendado)
const doisDig = n => String(n).padStart(2, '0');
const minuscula = s => s ? s.charAt(0).toLowerCase() + s.slice(1) : s;
const semEmoji = s => String(s || '').replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, '').replace(/\s+/g, ' ').trim();

// ================================================================== regras puras (testáveis sem internet)

// "S261220" (domingo de 20/12/2026)
function idSemana(agora = new Date()) {
  const p = c.partesBR(agora);
  return 'S' + String(p.ano).slice(2) + doisDig(p.mes) + doisDig(p.dia);
}
// "14 a 20/12" (ou "28/11 a 04/12" quando vira o mês)
function rotuloSemana(agora = new Date(), dias = 7) {
  const fim = c.partesBR(agora), ini = c.partesBR(new Date(agora.getTime() - (dias - 1) * 86400000));
  return ini.mes === fim.mes ? doisDig(ini.dia) + ' a ' + doisDig(fim.dia) + '/' + doisDig(fim.mes)
    : doisDig(ini.dia) + '/' + doisDig(ini.mes) + ' a ' + doisDig(fim.dia) + '/' + doisDig(fim.mes);
}
const dentro = (p, agora, dias) => {
  const t = Date.parse(p.criada_em || '');
  return Number.isFinite(t) && t <= agora.getTime() && t >= agora.getTime() - dias * 86400000;
};
const ehGiro = p => !p.placar && p.categoria !== 'atemporal' && (!(p.edicao || {}).tipo || p.edicao.tipo === 'giro');

// Giros da semana que foram ao ar, do mais antigo ao mais novo
function girosDaSemana(pautas, agora = new Date(), dias = 7) {
  return (pautas || []).filter(p => p && ehGiro(p) && PUBLICADOS.includes(p.status) && dentro(p, agora, dias) && p.roteiro)
    .sort((a, b) => String(a.criada_em).localeCompare(String(b.criada_em)));
}

// As notícias dos giros (cada cena = uma notícia checada), sem repetir assunto: quando o mesmo assunto voltou em outro dia,
// fica a versão mais NOVA. Renumeradas de 1 a N, na ordem dos dias; cada uma leva a cena original (a tela do giro).
function noticiasDaSemana(giros) {
  const itens = [];
  for (const p of giros || []) {
    for (const cena of (p.roteiro && p.roteiro.cenas) || []) {
      const n = (p.noticias || []).find(x => x.n === cena.noticia);
      if (!n || !n.checagem || cena.placar) continue;
      itens.push({ n, cena, pauta: p.id, dia: p.criada_em });
    }
  }
  const ficam = [];
  for (const it of itens.slice().reverse()) {
    const assunto = it.n.assunto || it.n.manchete || '';
    if (ficam.some(f => r.mesmoAssunto(assunto, f.n.assunto || f.n.manchete || ''))) continue;
    ficam.push(it);
  }
  return ficam.reverse().map((it, i) => Object.assign(JSON.parse(JSON.stringify(it.n)), {
    n: i + 1, _cena: JSON.parse(JSON.stringify(it.cena)), _pauta: it.pauta, _dia: it.dia }));
}
// Fato velho que escapou num giro não volta no resumo (01/01/2027, robo/datas.js). Renumera o que fica.
function semVelhas(noticias, pautas) {
  const dt = require('./datas');
  return (noticias || []).filter(n => { const m = dt.velhaNoResumo(n, pautas, r); if (m) c.log('resumo: fora "' + String(n.manchete).slice(0, 60) + '" (' + m + ')'); return !m; })
    .map((n, i) => Object.assign(n, { n: i + 1 }));
}

// Placares da semana (das edições de placar e fechamento: dados da ESPN), sem repetir jogo, só os encerrados.
// De cada competição ficam os "porLiga" jogos mais recentes; a ordem das competições é a do config (placar.ligas).
function jogosDaSemana(pautas, agora = new Date(), dias = 7, porLiga = 3) {
  const vistos = new Map();
  for (const p of pautas || []) {
    if (!p || !(p.placar || p.placar_ontem) || !dentro(p, agora, dias + 1)) continue;
    for (const cena of (p.roteiro && p.roteiro.cenas) || []) {
      for (const j of (cena.placar && cena.placar.jogos) || []) {
        if (j && j.id && j.final !== false && j.estado !== 'pre' && Number.isFinite(j.gols_mandante)) vistos.set(j.id, j);
      }
    }
  }
  const porCompeticao = new Map();
  for (const j of [...vistos.values()].sort((a, b) => String(b.inicio).localeCompare(String(a.inicio)))) {
    if (!porCompeticao.has(j.liga)) porCompeticao.set(j.liga, []);
    if (porCompeticao.get(j.liga).length < porLiga) porCompeticao.get(j.liga).push(j);
  }
  return [].concat(...porCompeticao.values());
}

// O que a IA recebe de cada notícia: os fatos checados, o dia e a fala que foi ao ar (referência de tom)
function blocoParaIA(noticias) {
  const dias = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  return (noticias || []).map(n => {
    const k = n.checagem;
    const p = c.partesBR(new Date(n._dia));
    return 'NOTÍCIA ' + n.n + ' [' + n.editoria + '] · foi ao ar na ' + dias[p.semana] + ', ' + doisDig(p.dia) + '/' + doisDig(p.mes) + ': ' + k.fato_central +
      '\nConfirmado:\n' + (k.afirmacoes || []).filter(a => a.status === 'CONFIRMADO').map(a => '- ' + a.texto).join('\n') +
      (k.ressalvas ? '\nRessalvas (não afirme o contrário): ' + k.ressalvas : '') +
      (k.lados ? '\nLados registrados: ' + k.lados : '') + (k.data_do_fato ? '\nQuando: ' + k.data_do_fato : '') +
      (n._cena && n._cena.fala ? '\nComo saiu no giro: "' + n._cena.fala + '"' : '');
  }).join('\n\n');
}

const FIM_TELA = 'Inscreva-se no *VARzeiro*';
const falaFim = pergunta => 'Esse foi o resumo da semana. Todo dia tem giro da bola no VARzeiro, e no domingo tem resumo. ' +
  'Se inscreve no canal e conta nos comentários: ' + minuscula(semEmoji(pergunta).replace(/\d/g, '') || 'qual foi o assunto da semana?');

// O código confere o que a IA devolveu: só notícias que existem, sem repetir, no máximo noticias_max. A TELA de cada
// capítulo é a do giro (manchete, destaque, cartão e termos de foto já conferidos); da IA vêm só a fala e o capítulo.
function arrumarSemana(k, noticias, sc = PADRAO) {
  const vistas = new Set();
  const cenas = [];
  for (const x of (k && k.cenas) || []) {
    const n = (noticias || []).find(y => y.n === Number(x.noticia));
    if (!n || vistas.has(n.n) || cenas.length >= sc.noticias_max) continue;
    vistas.add(n.n);
    const base = JSON.parse(JSON.stringify(n._cena || {}));
    delete base.fala;
    cenas.push(Object.assign(base, { noticia: n.n, fala: String(x.fala || '').trim(),
      capitulo: String(x.capitulo || base.tela || '').replace(/\*/g, '').replace(/\s+/g, ' ').trim().slice(0, 40) }));
  }
  let titulo = String((k && k.titulo) || '').replace(/\s*\|\s*VARzeiro\s*$/i, '').trim() || 'Resumo da semana do futebol';
  titulo = titulo.slice(0, 100 - ' | VARzeiro'.length) + ' | VARzeiro';
  return r.nomeDoCanal({
    gancho_fala: String((k && k.gancho_fala) || '').trim(), gancho_tela: String((k && k.gancho_tela) || 'A semana do futebol').trim().slice(0, 40),
    cenas, fechamento_fala: falaFim(k && k.pergunta), fechamento_tela: FIM_TELA, serie: 'Resumo da semana',
    titulo, capa_texto: String((k && k.capa_texto) || '').replace(/\*/g, '').trim().slice(0, 40) || (cenas[0] ? cenas[0].capitulo : 'Resumo da semana'),
    descricao: String((k && k.descricao) || '').trim(), pergunta: String((k && k.pergunta) || '').trim(),
    hashtags: Array.isArray(k && k.hashtags) ? k.hashtags.slice(0, 4) : ['futebol', 'resumodasemana'],
  });
}

// Capítulo dos placares no fim (antes do fechamento): uma cena por competição, com o cartão de placar de sempre.
// Devolve as cenas e as "notícias" (fonte: ESPN) numeradas depois das notícias do resumo.
function capituloPlacares(jogos, ligas, primeiroN, dia, maxJogos = 9) {
  const pl = require('./placar');
  const { blocos } = pl.montarBlocos(jogos, ligas || [], maxJogos);
  if (!blocos.length) return { cenas: [], noticias: [], jogos: [] };
  const roteiro = pl.montarRoteiro('placar', blocos, dia, { ligas });
  const noticias = pl.noticiasDoPlacar(blocos, dia).map((n, i) => Object.assign(n, { n: primeiroN + i,
    manchete: blocos[i].competicao + ': resultados da semana', assunto: blocos[i].competicao + ' — resultados da semana' }));
  const cenas = roteiro.cenas.map((cn, i) => Object.assign(cn, { noticia: primeiroN + i, capitulo: ('Placares: ' + blocos[i].competicao).slice(0, 40),
    fala: (i === 0 ? 'Agora, os placares que marcaram a semana. ' : '') + cn.fala }));
  return { cenas, noticias, jogos: [].concat(...blocos.map(b => b.jogos)) };
}

// Alertas que impedem o envio automático: fato sem fonte, opinião, notícias misturadas, impacto sem fonte, algarismo na fala,
// palavra proibida. (Duração e tamanho da abertura são só avisos: no resumo a abertura é maior de propósito.)
const GRAVE = /detalhe sem fonte|opini[aã]o|not[ií]cias misturadas|impacto sem fonte|algarismo|palavra proibida/i;
const SO_AVISO_SEMANA = /abertura longa|abertura em forma de lista/i;
function separarAlertas(alertas) {
  const lista = (alertas || []).filter(a => !SO_AVISO_SEMANA.test(a));
  return { graves: lista.filter(a => GRAVE.test(a)), avisos: lista.filter(a => !GRAVE.test(a)) };
}

// Na dúvida, fica de fora: tira os capítulos de notícia apontados nos alertas graves ("notícia 3: ..." ou "cena 2: ...",
// que é a POSIÇÃO no roteiro; o revisor usa os dois), desde que sobrem pelo menos "minimo".
// Devolve { roteiro, cortadas (números das notícias), resto (graves que não dá para resolver cortando) }.
function cortarCapitulos(roteiro, graves, minimo = 4) {
  const ruins = new Set(), resto = [];
  for (const g of graves || []) {
    const m = String(g).match(/not[ií]cia (\d+)/i), cn = String(g).match(/\bcena (\d+)/i);
    const pelaCena = cn && ((roteiro.cenas || [])[Number(cn[1]) - 1] || {}).noticia;
    if (m) ruins.add(Number(m[1])); else if (pelaCena) ruins.add(pelaCena); else resto.push(g);
  }
  const deNoticia = cn => !cn.placar;
  const sobram = (roteiro.cenas || []).filter(cn => deNoticia(cn) && !ruins.has(cn.noticia)).length;
  if (!ruins.size || sobram < minimo) return { roteiro, cortadas: [], resto: graves || [] };
  roteiro.cenas = roteiro.cenas.filter(cn => !deNoticia(cn) || !ruins.has(cn.noticia));
  return { roteiro, cortadas: [...ruins], resto };
}

// Abertura, capa e título só prometem o que está no vídeo. No teste de 25/12 a notícia do Neymar caiu na reescrita e a capa
// continuou com o nome dele. Nome próprio que só aparece em notícia que ficou de fora → o código troca o texto. (puro, testável)
function semPromessaVazia(roteiro, noticias) {
  const palavras = t => String(t || '').split(/[^\p{L}\p{N}]+/u).filter(p => p.length >= 4), cenas = roteiro.cenas || [];
  const noVideo = new Set(cenas.flatMap(cn => [cn.fala, cn.tela, cn.capitulo].flatMap(palavras)).map(r.norm));
  const usadas = new Set(cenas.map(cn => cn.noticia));
  const fora = new Set((noticias || []).filter(n => !usadas.has(n.n)).flatMap(n => palavras((n.checagem || {}).fato_central + '. ' + (n.manchete || '')))
    .filter(p => /^\p{Lu}/u.test(p)).map(r.norm).filter(p => !noVideo.has(p)));
  const falta = t => palavras(t).find(p => fora.has(r.norm(p))), trocas = [], cap = cenas[0] && cenas[0].capitulo;
  const trocar = (campo, texto) => { const p = falta(roteiro[campo]); if (p) { trocas.push(campo + ' (' + p + ')'); roteiro[campo] = texto; } };
  trocar('gancho_fala', 'Vem ver o que marcou a semana do futebol.'); trocar('gancho_tela', 'A semana do futebol');
  trocar('capa_texto', cap || 'Resumo da semana'); trocar('titulo', (cap ? cap + ' e mais: ' : '') + 'resumo da semana | VARzeiro');
  if (falta(roteiro.descricao)) { trocas.push('descricao'); roteiro.descricao = String(roteiro.descricao).split(/(?<=[.!?])\s+/).filter(f => !falta(f)).join(' '); }
  return trocas;
}

// Descrição do YouTube: o texto da IA, os capítulos, as fontes (com link: no YouTube o link abre) e os avisos
function descricaoYoutube(roteiro, capitulosTexto, fontes, temPlacar) {
  const partes = [roteiro.descricao || 'O resumo da semana do futebol no VARzeiro.'];
  if (capitulosTexto) partes.push('Capítulos:\n' + capitulosTexto);
  if ((fontes || []).length) partes.push('Fontes (cada notícia foi checada em 2 veículos ou fonte oficial):\n' +
    fontes.slice(0, 20).map(f => '• ' + r.nomeVeiculo(f.dominio) + ': ' + f.url).join('\n'));
  partes.push((temPlacar ? 'Placares: ESPN (dados públicos). ' : '') + 'Imagens ilustrativas.');
  if (roteiro.pergunta) partes.push(roteiro.pergunta);
  partes.push(r.hashtagsFinais(roteiro.hashtags).join(' '));
  return partes.join('\n\n').slice(0, 5000);
}

// Duração estimada só das notícias (sem placares e fechamento) abaixo do que a IA deveria entregar? Devolve os segundos ou 0.
// 01/01/2027: no resumo a voz fala ~2,8 palavras por segundo (medido), não as 2,5 dos vídeos curtos: por isso ele saía com 3 min 20 s.
const RITMO = 2.8 / r.PALAVRAS_POR_SEG;
const alvoNoticias = sc => Math.max(120, sc.duracao_min_seg - 40);
function curtoDemais(roteiro, sc = PADRAO) {
  const s = r.estimarDuracao({ gancho_fala: roteiro.gancho_fala, cenas: (roteiro.cenas || []).filter(cn => !cn.placar) }) / RITMO;
  return s < alvoNoticias(sc) ? Math.round(s) : 0;
}

// ================================================================== IA (internet)

async function escrever(cfg, sc, noticias, extra) {
  const s = require('./servicos');
  const schema = { type: 'OBJECT', properties: {
    gancho_fala: { type: 'STRING' }, gancho_tela: { type: 'STRING' },
    cenas: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
      noticia: { type: 'INTEGER' }, capitulo: { type: 'STRING' }, fala: { type: 'STRING' },
    }, required: ['noticia', 'capitulo', 'fala'] } },
    titulo: { type: 'STRING' }, capa_texto: { type: 'STRING' }, descricao: { type: 'STRING' }, pergunta: { type: 'STRING' },
    hashtags: { type: 'ARRAY', items: { type: 'STRING' } },
  }, required: ['gancho_fala', 'gancho_tela', 'cenas', 'titulo', 'capa_texto', 'descricao', 'pergunta', 'hashtags'] };
  const nmax = Math.min(noticias.length, sc.noticias_max);
  const nmin = Math.min(nmax, Math.max(sc.noticias_min, nmax - 2));   // quase todas: o resumo é a semana inteira
  // os placares e o fechamento entram depois, pelo código: a IA conta só o tempo das notícias
  const sistema = P.SEMANA.replace('{NMIN}', nmin).replace('{NMAX}', nmax)
    .replace('{MIN}', Math.round(alvoNoticias(sc) * RITMO)).replace('{MAX}', Math.round(Math.max(180, sc.duracao_max_seg - 75) * RITMO));
  const pedido = 'SEMANA: ' + rotuloSemana(new Date(), sc.dias) + '\n\n' + blocoParaIA(noticias) + (extra ? '\n\n' + extra : '');
  return s.gemini(cfg, sistema, pedido, schema, 0.6, 'Resumo da semana');
}

// Confere o roteiro: travas do código + revisão da IA (a mesma do giro), com os limites do resumo
async function conferir(cfg, sc, roteiro, noticias) {
  const pa = require('./pautas');
  const cfgT = Object.assign({}, cfg, { duracao_min_seg: sc.duracao_min_seg, duracao_max_seg: sc.duracao_max_seg, noticias_minimo: sc.noticias_min });
  const usadas = noticias.filter(n => (roteiro.cenas || []).some(cn => cn.noticia === n.n));
  return r.travas(roteiro, usadas, cfgT).concat(await pa.revisar(cfg, roteiro, usadas));
}

// ================================================================== principal

function lerPautas() {
  if (!fs.existsSync(c.ARQ.pautas)) return [];
  return fs.readdirSync(c.ARQ.pautas).filter(a => a.endsWith('.json')).sort()
    .map(a => c.lerJson(path.join(c.ARQ.pautas, a), null)).filter(Boolean);
}

async function principal() {
  const cfg = c.lerConfig();
  const sc = cfgSemana(cfg);
  const teste = process.env.SO_TESTE === 'true';
  const forcar = process.env.FORCAR === 'true';
  const agora = new Date();
  const id = idSemana(agora) + (teste ? '-teste' : '');
  const arquivo = path.join(PASTA, id + '.json');
  let reg = null;
  // no teste nada é gravado no repositório (só o Telegram recebe)
  const guardar = () => { if (!teste) c.salvarJson(arquivo, reg); };
  try {
    if (sc.ligado === false && !forcar && !teste) { c.log('resumo da semana desligado (config.yml → semana.ligado)'); return; }
    const anterior = c.lerJson(arquivo, null);
    if (anterior && anterior.status === 'publicado' && !forcar) { c.log(id + ' já foi publicado: ' + (anterior.youtube || {}).url); return; }

    // 1. o material da semana (só o que já foi ao ar)
    const pautas = lerPautas();
    const noticias = semVelhas(noticiasDaSemana(girosDaSemana(pautas, agora, sc.dias)), pautas);
    c.log('1/5 semana ' + rotuloSemana(agora, sc.dias) + ': ' + noticias.length + ' notícias que foram ao ar');
    if (noticias.length < sc.noticias_min) {
      await c.telegram('📺 Resumo da semana: só ' + noticias.length + ' notícia(s) foram ao ar nos giros dos últimos ' + sc.dias +
        ' dias (mínimo ' + sc.noticias_min + '). Esta semana fica sem resumo.');
      return;
    }

    // 2. roteiro (IA) + conferência (código e revisor); um problema grave → reescreve 1 vez; sobrou → corta o capítulo
    c.log('2/5 roteiro');
    let roteiro = arrumarSemana(await escrever(cfg, sc, noticias), noticias, sc);
    // curto demais (1º teste, 16/12: 3 min com 6 de 11 notícias): pede de novo, com mais notícias e todos os fatos confirmados
    for (let vez = 1, curto = curtoDemais(roteiro, sc); curto && vez <= 2; vez++, curto = curtoDemais(roteiro, sc)) {
      c.log('roteiro curto (~' + curto + ' s de notícias); pedindo de novo');
      roteiro = arrumarSemana(await escrever(cfg, sc, noticias, 'ROTEIRO ANTERIOR (JSON):\n' + JSON.stringify(roteiro) +
        '\n\nFICOU CURTO: ~' + curto + ' s de notícias. Use MAIS notícias da lista (pelo menos ' + Math.min(noticias.length, sc.noticias_max) +
        ' se houver) e TODOS os fatos confirmados, ressalvas e lados de cada uma. Sem inventar nada para encher.'), noticias, sc);
    }
    let alertas = await conferir(cfg, sc, roteiro, noticias);
    let { graves, avisos } = separarAlertas(alertas);
    if (graves.length) {
      c.log('revisor: ' + graves.length + ' problema(s); reescrevendo — ' + graves.join(' | ').slice(0, 300));
      roteiro = arrumarSemana(await escrever(cfg, sc, noticias, 'ROTEIRO ANTERIOR (JSON):\n' + JSON.stringify(roteiro) +
        '\n\nPROBLEMAS QUE O REVISOR ACHOU (corrija todos, sem criar outros; mantenha os outros capítulos e o tamanho de cada fala):\n' + graves.map(g => '- ' + g).join('\n')), noticias, sc);
      ({ graves, avisos } = separarAlertas(await conferir(cfg, sc, roteiro, noticias)));
    }
    // redator final (29/12/2026, robo/redator.js): conserta trechos; o que contradiz os fatos entra na regra de cortar o capítulo
    const rd = await require('./redator').passar(roteiro, { cfg, log: c.log, fatos: blocoParaIA(noticias), ia: (a, b, e) => require('./servicos').gemini(cfg, a, b, e, 0, 'Redator final') });
    graves = graves.concat(rd.graves); avisos.push(...rd.avisos);
    const corte = cortarCapitulos(roteiro, graves, sc.noticias_min);
    roteiro = corte.roteiro;
    graves = corte.resto;
    if (corte.cortadas.length) avisos.push('Na dúvida, fica de fora: capítulo(s) da notícia ' + corte.cortadas.join(', ') + ' cortado(s) pelo revisor');
    const trocas = semPromessaVazia(roteiro, noticias);
    if (trocas.length) avisos.push('Abertura, capa ou título citavam assunto que ficou de fora; o código trocou: ' + trocas.join(', '));

    // 3. placares da semana no fim (dados da ESPN que já saíram nas edições de placar)
    const jogos = jogosDaSemana(pautas, agora, sc.dias, sc.placares_por_liga);
    const dia = agora.toISOString().slice(0, 10);
    const cap = capituloPlacares(jogos, (cfg.placar || {}).ligas || [], noticias.length + 1, dia, sc.placares_max);
    roteiro.cenas = roteiro.cenas.concat(cap.cenas);
    const usadas = noticias.filter(n => roteiro.cenas.some(cn => cn.noticia === n.n)).map(n => {
      const x = Object.assign({}, n); delete x._cena; return x; });

    reg = {
      id, formato: 'semana', criada_em: agora.toISOString(), status: 'produzindo', semana: rotuloSemana(agora, sc.dias),
      tema: 'Resumo da semana ' + rotuloSemana(agora, sc.dias),
      edicao: { nome: 'resumo da semana', tipo: 'semana', publicar_em: agora.toISOString() },
      placar: cap.jogos.length ? { dia, jogos: cap.jogos, fonte: 'espn' } : null,
      limites: { duracao_min_seg: sc.duracao_min_seg - 30, duracao_max_seg: sc.duracao_max_seg + 90 },
      noticias: usadas.concat(cap.noticias), roteiro, duracao_estimada: r.estimarDuracao(roteiro),
      alertas: graves.concat(avisos), giros: [...new Set(noticias.filter(n => usadas.some(u => u.n === n.n)).map(n => n._pauta))],
      historico: [{ ts: agora.toISOString(), acao: 'roteiro escrito' + (teste ? ' (teste)' : '') }],
    };
    guardar();
    c.log('roteiro: ' + roteiro.cenas.length + ' capítulos, ~' + reg.duracao_estimada + ' s' + (graves.length ? ' · ⚠️ ' + graves.join(' | ') : ''));

    // 4. vídeo: cenas em pé (produção de sempre) → deitado com painel de capítulos + capa
    const pr = require('./producao');
    const hz = require('./horizontal');
    const video = require('./video');
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'semana-'));
    const inicio = Date.now();
    c.log('3/5 cenas (produção de sempre, em pé)');
    // 25/12/2026: palco = tela deitada inteira, com cenas desenhadas pela IA (robo/longo). Se falhar, sai o de sempre, com a mesma voz.
    const montagem = (teste && process.env.MONTAGEM) || sc.montagem;
    let res = null, narracao = null;
    if (montagem === 'palco') {
      try {
        r.maiusculasDasTelas(roteiro, reg.noticias);   // igual à produção de sempre
        const cfgVoz = c.lerConfig(), blocos = pr.montarBlocos(roteiro), porVez = Number(sc.blocos_por_voz) || 0;
        narracao = porVez ? await pr.narrarEmPartes(blocos, cfgVoz, pasta, porVez) : await require('./voz').gerar(blocos, cfgVoz, pasta);
        res = await require('./longo/longo').produzir(reg, blocos, narracao, pasta, Object.assign({}, cfgVoz, { palco_modelo: sc.palco_modelo }));
      } catch (e) { c.log('⚠️ a tela cheia falhou: ' + e.message + '; fazendo o vídeo de sempre'); avisos.push('Tela cheia falhou (' + e.message.slice(0, 120) + '); saiu o formato com painel'); }
    }
    if (!res) res = await pr.produzir(reg, pasta, Object.assign({ blocosPorVoz: sc.blocos_por_voz, maxFotos: sc.fotos_por_cena }, narracao ? { narracao } : {}));
    c.log('4/5 vídeo deitado e capa');
    const caps = hz.capitulos(res.segs, roteiro);
    const titulos = roteiro.cenas.map(cn => cn.capitulo || String(cn.tela || '').replace(/\*/g, ''));
    const mp4 = res.montagem === 'palco' ? res.mp4 : await hz.montar({ vertical: res.mp4, caps, titulos, semana: reg.semana, pasta, destino: path.join(pasta, id + '-16x9.mp4') });
    const duracao = video.sonda(mp4);
    const capa = await hz.capa({ imagem: res.imagens.find(a => /\.(jpe?g|png|webp)$/i.test(a)), texto: roteiro.capa_texto, semana: 'Semana de ' + reg.semana, destino: path.join(pasta, id + '-capa.jpg') });
    const minutos = ((Date.now() - inicio) / 60000).toFixed(1);
    // checagem técnica: as regras de tamanho do vertical (1080×1920, 50 MB) não valem aqui
    const problemas = res.checagem.problemas.filter(p => !/arquivo grande|^tamanho/.test(p));
    if (duracao < reg.limites.duracao_min_seg) problemas.push('curto demais: ' + duracao.toFixed(0) + ' s');
    if (duracao > reg.limites.duracao_max_seg) problemas.push('longo demais: ' + duracao.toFixed(0) + ' s');
    const descricao = descricaoYoutube(roteiro, hz.textoCapitulos(caps.youtube), r.fontesDoGiro({ noticias: usadas }), !!cap.jogos.length);
    reg.video = { produzido_em: new Date().toISOString(), duracao: Number(duracao.toFixed(1)), minutos_producao: Number(minutos), voz: res.voz,
      trilha: res.trilha || null, capitulos: caps.youtube, montagem: res.montagem || 'animada', palco: res.palco, problemas, creditos: res.creditos };
    reg.descricao_youtube = descricao;
    if (process.env.GITHUB_ENV) fs.appendFileSync(process.env.GITHUB_ENV, 'VIDEO_ID=' + id + '\nVIDEO_MP4=' + mp4 + '\nVIDEO_CAPA=' + capa + '\n');

    // 5. publicação: sozinho no YouTube só com tudo limpo; senão, para você subir
    const yt = require('./youtube_envio');
    const motivoManual = teste ? 'teste (não publica)' : sc.publicar !== 'youtube' ? 'config.yml → semana.publicar: ' + sc.publicar
      : !yt.configurado() ? 'faltam os segredos do YouTube (docs/youtube-automatico.md)' : graves.length ? 'o revisor achou problema: ' + graves.join(' · ')
      : problemas.length ? 'problema técnico: ' + problemas.join(' · ') : '';
    let publicado = null, erroEnvio = '';
    if (!motivoManual) {
      c.log('5/5 enviando ao YouTube');
      try {
        publicado = await yt.publicar({ arquivo: mp4, titulo: roteiro.titulo, descricao, capa, categoria: cfg.youtube_categoria || '17',
          tags: (roteiro.hashtags || []).concat(['futebol', 'VARzeiro', 'resumo da semana']) });
      } catch (e) { erroEnvio = e.message; c.log('⚠️ envio ao YouTube falhou: ' + e.message); }
    } else c.log('5/5 sem envio automático: ' + motivoManual);
    reg.status = publicado ? 'publicado' : 'para_subir';
    if (publicado) reg.youtube = Object.assign({ publicado_em: new Date().toISOString() }, publicado);
    reg.historico.push({ ts: new Date().toISOString(), acao: publicado ? 'publicado no YouTube: ' + publicado.url : 'para subir à mão (' + (erroEnvio || motivoManual) + ')' });

    // Telegram: prévia leve (o bot só manda até 50 MB) + o pacote (título e descrição prontos para copiar)
    const prev = hz.previa(mp4, duracao, path.join(pasta, id + '-previa.mp4'));
    const linhas = [(teste ? '🧪 TESTE — ' : '') + '📺 Resumo da semana (' + reg.semana + ') · ' + hz.tempo(duracao) + ' · feito em ' + minutos + ' min',
      '📌 ' + roteiro.titulo,
      publicado ? (publicado.repetido ? '✅ Já estava no YouTube: ' : '✅ Publicado no YouTube: ') + publicado.url + (publicado.capa_erro ? '\n🖼️ Capa não entrou (o canal precisa estar verificado por telefone)' : '')
        : '📦 Para subir à mão: ' + (erroEnvio ? 'o envio falhou (' + erroEnvio.slice(0, 200) + ')' : motivoManual) +
          '\nVídeo em alta: aba Actions → "Resumo da semana" → Artifacts (fica 7 dias). Esta prévia é leve, só para conferir.',
      '🎙️ ' + res.voz + (res.trilha ? ' · 🎵 ' + res.trilha.titulo : ''),
      avisos.length ? 'ℹ️ ' + avisos.join(' · ').slice(0, 300) : ''].filter(Boolean).join('\n');
    try {
      await c.telegramArquivo('sendVideo', { caption: linhas.slice(0, 1000), supports_streaming: true, width: 960, height: 540,
        duration: Math.round(duracao) }, { video: prev });
    } catch (e) { await c.telegram(linhas + '\n(a prévia não foi: ' + e.message.slice(0, 120) + ')'); }
    try { await c.telegramArquivo('sendPhoto', { caption: '🖼️ Capa do resumo' }, { photo: capa }); } catch (e) { c.log('capa no Telegram: ' + e.message); }
    if (!publicado) await c.telegram('TÍTULO:\n' + roteiro.titulo + '\n\nDESCRIÇÃO:\n' + descricao);
    guardar();
    // cortes (25/12/2026): as notícias do resumo que mais combinam com o público viram vídeo curto. NÃO publica: vai para o Igor decidir.
    // Fica por último e nunca derruba o resumo, que já foi publicado e guardado.
    try {
      const nota = require('fabrica/robos/aprender').notaPorAssunto(c);
      const feitos = Number(sc.cortes) > 0 ? require('fabrica/robos/cortes').fazer({ entrada: res.mp4, painel: caps.painel, cenas: roteiro.cenas, pasta, nome: id,
        opcoes: { quantos: Number(sc.cortes), min_seg: 18 }, notaDe: cn => /^placares/i.test(cn.capitulo || '') ? 0 : nota(cn.editoria), log: c.log }) : [];
      for (const [i, x] of feitos.entries()) await c.telegramArquivo('sendVideo', { caption: ((teste ? '🧪 TESTE — ' : '') + '✂️ Corte ' + (i + 1) + ' do resumo: ' + x.titulo + ' (' + Math.round(x.duracao) +
        ' s)\nNão foi publicado. Se gostar, baixe e poste.').slice(0, 1000), supports_streaming: true, width: 1080, height: 1920, duration: Math.round(x.duracao) }, { video: x.mp4 });
      if (feitos.length) { reg.cortes = feitos.map(x => ({ titulo: x.titulo, duracao: x.duracao })); guardar(); }
    } catch (e) { c.log('⚠️ cortes do resumo: ' + e.message + ' (o resumo não é afetado)'); }
    c.log('pronto: ' + hz.tempo(duracao) + ' · ' + reg.status);
  } catch (e) {
    if (reg) { reg.status = 'falhou'; reg.erro = e.message; guardar(); }
    await c.avisarErro('resumo da semana', e);
    process.exit(1);
  }
}

module.exports = { PADRAO, cfgSemana, idSemana, rotuloSemana, girosDaSemana, noticiasDaSemana, semVelhas, jogosDaSemana, blocoParaIA, arrumarSemana,
  capituloPlacares, separarAlertas, cortarCapitulos, semPromessaVazia, curtoDemais, descricaoYoutube, falaFim, escrever, conferir, principal };

if (require.main === module) principal();
