// 📰 Robô VARzeiro — PAUTA DA EDIÇÃO
// Roda na largada de cada edição (config.yml → edicoes; a recepção da Cloudflare chama, os crons do pautas.yml são reserva).
// Edição "giro" (12h30): jornais (RSS) → triagem pela IA → checagem de cada notícia em 2 veículos → roteiro → revisão → editor.
// Edições "placar" (8h) e "fechamento" (23h50): resultados da ESPN, em robo/placar.js.
// O editor automático (revisor.js) aprova e manda produzir; quem publica é o cliques.js, no horário da edição.
const fs = require('fs');
const path = require('path');
const c = require('./comum');
const r = require('./regras');
const dt = require('./datas');   // notícia velha não entra (01/01/2027)
const s = require('./servicos');
const P = require('./prompts');
const ag = require('./agenda');
const M = require('./modelos');
const alta = require('./assuntos');   // piloto dos assuntos em alta (30/12/2026)

const ICONE = { 'CONFIRMADO': '✅', 'FONTE ÚNICA': '🟡', 'DIVERGENTE': '⚠️', 'NÃO ENCONTRADO': '❔' };
const NUM = ['0️⃣', '1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣'];

// ------------------------------------------------------------------ memória: assuntos que já foram ao ar
// Vêm do temas.jsonl (notícias que entraram num giro nas últimas X horas).
function assuntosUsados(cfg, agora = Date.now()) {
  const limite = agora - (cfg.memoria_horas || 30) * 3600000;
  return c.lerJsonl(c.ARQ.temas).filter(t => t.status === 'no_giro' && Date.parse(t.data) >= limite).map(t => t.assunto + ' ' + (t.manchete || ''));
}

// Já existe giro desta edição? (se o robô rodar de novo, não repete)
function lerPautas() {
  if (!fs.existsSync(c.ARQ.pautas)) return [];
  return fs.readdirSync(c.ARQ.pautas).filter(a => a.endsWith('.json')).map(a => c.lerJson(path.join(c.ARQ.pautas, a), null)).filter(Boolean);
}
// ------------------------------------------------------------------ pedidos do Igor (/pauta), já checados por robo/encomenda.js
// Cada pedido é um arquivo em dados/encomendas/. "pendente" = passou na checagem e espera o próximo giro.
function lerEncomendas() {
  if (!fs.existsSync(c.ARQ.encomendas)) return [];
  return fs.readdirSync(c.ARQ.encomendas).filter(a => a.endsWith('.json')).sort()
    .map(a => c.lerJson(path.join(c.ARQ.encomendas, a), null)).filter(Boolean);
}
// Separa as pendentes em válidas e vencidas (notícia estraga: depois de vence_em não entra em giro). Puro, testável.
function separarEncomendas(lista, agora = new Date()) {
  const pend = lista.filter(e => e.status === 'pendente' && e.noticia);
  return { validas: pend.filter(e => Date.parse(e.vence_em) > agora.getTime()), vencidas: pend.filter(e => !(Date.parse(e.vence_em) > agora.getTime())) };
}
const salvarEncomenda = e => c.salvarJson(path.join(c.ARQ.encomendas, e.id + '.json'), e);
// aviso sobre um pedido: se o Telegram falhar, só anota no log (o giro não pode parar por causa do aviso)
const avisarPedido = texto => c.telegram(texto).catch(e => c.log('aviso do pedido não saiu: ' + e.message));

// O que aconteceu com cada pedido neste giro (puro, testável):
//   cortada = o editor cortou (mesma regra das outras notícias: na dúvida, fica de fora)
//   no_giro = entrou no giro (e o giro não foi descartado)
//   pendente = ficou de fora por outro motivo (roteiro, trava de violência, giro descartado): tenta no próximo, enquanto valer
function destinoDasEncomendas(pauta, ids) {
  return ids.map(id => {
    const cortada = (pauta.cortadas || []).find(n => n.encomenda === id);
    if (cortada) return { id, status: 'cortada', motivo: (cortada.motivos || []).join(' · ') };
    if (pauta.status !== 'descartada' && (pauta.noticias || []).some(n => n.encomenda === id)) return { id, status: 'no_giro' };
    return { id, status: 'pendente' };
  });
}
async function fecharEncomendas(encomendas, pauta) {
  for (const d of destinoDasEncomendas(pauta, encomendas.map(e => e.id))) {
    const e = encomendas.find(x => x.id === d.id);
    const pedido = '"' + e.pedido.slice(0, 200) + '" (' + e.id + ')';
    if (d.status === 'pendente') {
      if (pauta.status !== 'descartada') await avisarPedido('📝 Seu pedido ' + pedido + ' ficou fora do giro ' + pauta.id +
        '. Continua na fila para o próximo giro, enquanto valer (até ' + ag.diaHoraBR(e.vence_em) + ').');
      continue;
    }
    Object.assign(e, { status: d.status, giro: pauta.id, fechada_em: new Date().toISOString() }, d.motivo ? { motivo: d.motivo } : {});
    salvarEncomenda(e);
    if (d.status === 'cortada') await avisarPedido('🗑 Seu pedido ' + pedido + ' foi cortado pelo editor (na dúvida, fica de fora): ' + (d.motivo || 'sem motivo registrado'));
  }
}

// Uma notícia aprovada na checagem, no formato do giro (usada pela rodada normal e pela encomenda)
function noticiaAprovada(x, checagem, fontes) {
  return { manchete: x.titulo, veiculo: x.veiculo, link: x.link, assunto: x.assunto, editoria: x.editoria, nota: x.nota, violencia: !!x.violencia, checagem, ...(x.em_alta ? { em_alta: x.em_alta } : {}),
    fontes: fontes.map(({ n, titulo, url, dominio, data, trecho, completo, manchete }) => ({ n, titulo, url, dominio, data, trecho, completo, manchete: !!manchete })) };
}

// Já existe giro desta edição? Descartado pelo editor não conta (o robô busca outro), mas CANCELADO por você conta:
// "🚫 Cancelar postagem" quer dizer que nada sai nessa edição (07/12/2026: antes outro giro saía no mesmo dia)
// validade do giro em horas: a da edição (config.yml → edicoes → validade_horas) ou a geral
const validadeHoras = (cfg, edicao) => ((ag.edicoes(cfg).find(e => e.nome === (edicao && edicao.nome)) || {}).validade_horas) || cfg.validade_horas || 10;
const jaTemGiro = (pautas, edicao) => pautas.some(p => p.edicao && p.edicao.publicar_em === edicao.publicar_em && (p.status !== 'descartada' || !!p.cancelada));

// Próximo número de pauta do dia
function proximoNumero(agora = new Date()) {
  const prefixo = c.novoId(0, agora).replace(/-0$/, '-');
  let maior = 0;
  if (fs.existsSync(c.ARQ.pautas)) for (const a of fs.readdirSync(c.ARQ.pautas)) {
    if (a.startsWith(prefixo)) maior = Math.max(maior, parseInt(a.slice(prefixo.length), 10) || 0);
  }
  return maior + 1;
}

// ------------------------------------------------------------------ 1. coleta
// sugeridas: manchetes dos assuntos em alta (assuntos.js); vão na frente do rodízio, com os mesmos filtros e até janela_horas_extra de idade
async function coletar(cfg, usados, agora = Date.now(), sugeridas = []) {
  const limite = agora - (cfg.janela_horas || 14) * 3600000;
  // assunto em alta: vale a janela da última rodada extra (com 14 h, metade dos dias ficava sem nenhum)
  const limiteAlta = agora - (cfg.janela_horas_extra || 24) * 3600000;
  const falhas = [];
  // um feed a cada 1,5 s (todos ao mesmo tempo, o Google News recusa com 429)
  const porFonte = await Promise.all((cfg.fontes || []).map(async (f, i) => {
    await c.dormir(i * 1500);
    try { return (await s.lerFeed(f)).sort((a, b) => b.data - a.data); } catch (e) { falhas.push(f.nome + ' (' + e.message + ')'); return []; }
  }));
  // rodízio entre os feeds: um feed com 100 notícias regionais não pode tomar todas as vagas da triagem
  const todas = sugeridas.concat(r.intercalar(porFonte));
  const kUsados = usados.map(u => r.chaves(u));
  const vistos = new Set(), candidatos = [];
  let repetidas = 0, foraDoTempo = 0, naoNoticia = 0;
  for (const n of todas) {
    const chave = r.norm(n.titulo).slice(0, 70);
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    if (n.data < (sugeridas.includes(n) ? limiteAlta : limite)) { foraDoTempo++; continue; }
    if (dt.velha(n, cfg.materia_maximo_dias || 15, agora)) { foraDoTempo++; continue; }   // data escrita no título ou no endereço (01/01/2027)
    if (r.naoENoticia(n.titulo) || r.ehLance(n.titulo)) { naoNoticia++; continue; }   // lance/golaço: sem imagem do lance, não serve (10/12/2026)
    if (r.ehSondagem(n.titulo)) { naoNoticia++; continue; }   // sondagem não é notícia (27/12/2026, pedido do Igor)
    if (kUsados.some(u => r.mesmoAssunto(r.chaves(n.titulo), u))) { repetidas++; continue; }
    candidatos.push(n);
    if (candidatos.length >= (cfg.max_candidatos || 120)) break;
  }
  candidatos.forEach((x, i) => { x.id = i + 1; });
  c.log('manchetes lidas: ' + todas.length + ' | candidatas: ' + candidatos.length + ' | já usadas: ' + repetidas +
    ' | velhas: ' + foraDoTempo + ' | não-notícia: ' + naoNoticia + ' | feeds com falha: ' + (falhas.join(', ') || 'nenhum'));
  return { candidatos, falhas, lidas: todas.length };
}

// ------------------------------------------------------------------ 2. triagem
async function triagem(cfg, candidatos, usados) {
  const schema = { type: 'OBJECT', properties: { itens: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
    id: { type: 'INTEGER' }, nota: { type: 'INTEGER' }, assunto: { type: 'STRING' }, editoria: { type: 'STRING', enum: cfg.editorias },
    violencia: { type: 'BOOLEAN' },
  }, required: ['id', 'nota', 'assunto', 'editoria', 'violencia'] } } }, required: ['itens'] };
  const rendeu = require('fabrica/robos/aprender').licoesDoRobo(c, 'tema', { ativo: cfg.aprender !== false });   // o que o público mais viu: só desempata
  const notas = new Map();
  const LOTE = 60;
  let lotes = 0, falhas = 0;
  for (let i = 0; i < candidatos.length; i += LOTE) {
    const parte = candidatos.slice(i, i + LOTE); lotes++;
    const pedido = 'EDITORIAS: ' + cfg.editorias.join(', ') +
      (usados.length ? '\n\nASSUNTOS JÁ USADOS NOS ÚLTIMOS GIROS:\n' + usados.slice(-40).map(u => '- ' + u.slice(0, 140)).join('\n') : '') +
      rendeu +
      '\n\nMANCHETES:\n' + parte.map(x => '[' + x.id + '] (' + x.veiculo + ') ' + x.titulo).join('\n');
    try {
      const resp = await s.gemini(cfg, P.TRIAGEM, pedido, schema, 0.2, 'Triagem ' + lotes);
      for (const x of resp.itens || []) if (parte.some(p => p.id === Number(x.id))) notas.set(Number(x.id), x);
    } catch (e) { falhas++; c.log('triagem do lote ' + lotes + ' falhou: ' + e.message); }
  }
  if (lotes && falhas === lotes) throw new Error('a triagem falhou em todos os lotes (a IA não respondeu). Não é falta de notícia: rode de novo mais tarde.');
  // ordena por nota (empate: a mais recente) e fica com 1 manchete por assunto
  const ordenadas = candidatos.filter(x => notas.has(x.id)).map(x => Object.assign(x, {
    nota: Number(notas.get(x.id).nota) || 0, assunto: notas.get(x.id).assunto || x.titulo, editoria: notas.get(x.id).editoria || '', violencia: !!notas.get(x.id).violencia,
  })).filter(x => x.nota >= 5).sort((a, b) => b.nota - a.nota || b.data - a.data);
  const escolhidas = [];
  for (const x of ordenadas) {
    if (escolhidas.some(e => r.mesmoAssunto(e.assunto + ' ' + e.titulo, x.assunto + ' ' + x.titulo))) continue;
    escolhidas.push(x);
  }
  c.log('triagem: ' + notas.size + ' com nota, ' + ordenadas.length + ' com nota ≥ 5, ' + escolhidas.length + ' assuntos diferentes');
  return escolhidas;
}

// Ordem de checagem: primeiro as que equilibram as editorias (até 2 de cada), depois o resto
function ordemDeChecagem(escolhidas, limite) {
  // e só 1 de violência na frente (o giro só usa 1; checar outras gasta crédito à toa)
  const conta = {}, primeiro = [], depois = [];
  let violentas = 0;
  for (const x of escolhidas) {
    const ed = r.norm(x.editoria) || 'outras';
    if ((conta[ed] || 0) < 2 && !(x.violencia && violentas >= 1)) { conta[ed] = (conta[ed] || 0) + 1; if (x.violencia) violentas++; primeiro.push(x); }
    else depois.push(x);
  }
  return primeiro.concat(depois).slice(0, limite);
}

// ------------------------------------------------------------------ 3. pesquisa e checagem de cada notícia
async function pesquisarNoticia(cfg, x) {
  // 01/01/2027 (robo/datas.js): matéria antiga que o buscador entrega com data de hoje não entra
  const novas = l => cfg.atemporal ? l : dt.semVelhas(l, cfg.materia_maximo_dias || 15);
  let lista = r.relevantes(await s.pesquisar(x.assunto || x.titulo, cfg), x.titulo + ' ' + x.assunto);
  if (new Set(lista.map(f => r.grupoSite(f.dominio))).size < 2) {
    c.log('  busca fraca (' + lista.length + ' relevantes), tentando com a manchete');
    const urls = new Set(lista.map(f => f.url));
    lista = lista.concat(r.relevantes(await s.pesquisar(x.titulo, cfg).catch(() => []), x.titulo).filter(f => !urls.has(f.url)));
  }
  // menos de 2 veículos reconhecidos? manchetes do mesmo fato no Google News (grátis): 1 por grupo de veículo,
  // reconhecidos primeiro, sem repetir grupo que já está na lista. Elas vêm DEPOIS das matérias com texto.
  lista = novas(lista);
  const reconhecidos = l => new Set(l.filter(f => r.ehReconhecido(f.dominio, cfg.veiculos_extras)).map(f => r.grupoSite(f.dominio))).size;
  lista = lista.slice(0, 5);
  if (reconhecidos(lista) < 2) {
    const brutos = await s.buscarManchetes(x.titulo);
    const grupos = new Set(lista.map(f => r.grupoSite(f.dominio)));
    const extra = r.relevantes(novas(brutos), x.titulo + ' ' + x.assunto)
      .sort((a, b) => r.ehReconhecido(b.dominio, cfg.veiculos_extras) - r.ehReconhecido(a.dominio, cfg.veiculos_extras))
      .filter(f => { const g = r.grupoSite(f.dominio); if (grupos.has(g)) return false; grupos.add(g); return true; }).slice(0, 4);
    c.log('  Google News: ' + brutos.length + ' manchete(s), ' + extra.length + ' de outros veículos (' + extra.map(f => r.nomeVeiculo(f.dominio)).join(', ') + ')');
    lista = lista.concat(extra);
  }
  // as primeiras com texto completo, as outras só com o trecho (economiza IA)
  return lista.slice(0, 9).map((f, i) => Object.assign(f, { n: i + 1, completo: i < (cfg.materias_texto_completo || 3) ? f.completo : '' }));
}

async function checar(cfg, x, fontes) {
  const pautas = cfg.atemporal ? [] : lerPautas(), ja = dt.jaNoCanal(pautas, (x.assunto || '') + ' ' + x.titulo, dt.parecido(r));
  const texto = fontes.map(f => '[' + f.n + '] ' + (r.ehOficial(f.dominio) ? 'OFICIAL ' : '') + (f.manchete ? 'SÓ MANCHETE ' : '') + f.dominio +
    (f.data ? ' (' + f.data + ')' : '') + ' — ' + f.titulo + (f.manchete ? '' : '\n' + (f.completo || f.trecho))).join('\n\n');
  const schema = { type: 'OBJECT', properties: {
    afirmacoes: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
      texto: { type: 'STRING' }, status: { type: 'STRING', enum: r.STATUS }, fontes: { type: 'ARRAY', items: { type: 'INTEGER' } },
    }, required: ['texto', 'status', 'fontes'] } },
    fato_central: { type: 'STRING' }, ressalvas: { type: 'STRING' }, lados: { type: 'STRING' }, data_do_fato: { type: 'STRING' },
    veredito: { type: 'STRING', enum: ['PASSA', 'NÃO PUBLICAR'] }, motivo: { type: 'STRING' },
  }, required: ['afirmacoes', 'fato_central', 'ressalvas', 'lados', 'data_do_fato', 'veredito', 'motivo'] };
  const pedido = 'HOJE: ' + c.dataBR() + '\nMANCHETE: ' + x.titulo + ' (' + x.veiculo + ')\nAssunto: ' + x.assunto + '\n\nMATÉRIAS ENCONTRADAS:\n' + texto + (cfg.atemporal ? '' : dt.pedidoDatas(ja));
  const k = r.aplicarRegras(await s.gemini(cfg, cfg.atemporal ? P.CHECAGEM_ATEMPORAL : P.CHECAGEM, pedido, schema, 0.1, 'Checagem'), fontes, cfg.veiculos_extras || [],
    cfg.veiculos_reconhecidos_minimo != null ? cfg.veiculos_reconhecidos_minimo : 1, cfg.fontes_unicas_confiaveis || []);
  // fato velho ou já contado não passa, mesmo que a IA aprove (01/01/2027: o penta do Palmeiras, de 06/12, saiu no giro de 01/01)
  if (!cfg.atemporal && k.veredito === 'PASSA') {
    const repetido = cfg.fato_repetido === 0 ? null : dt.jaContado(k.fato_central, dt.jaNoCanal(pautas, '', null, { maximo: 400, antesDe: Date.now() - 2 * 86400000 }), r.chaves, cfg.fato_repetido || 0.8);
    const motivo = dt.fatoVelho(k.data_do_fato, cfg.fato_maximo_dias || 10) ? 'fato velho (' + k.data_do_fato + ')' : repetido ? 'o canal já contou este fato em ' + repetido.pauta : '';
    if (motivo) { k.veredito = 'NÃO PUBLICAR'; k.motivo = motivo + '. ' + (k.motivo || ''); }
  }
  return k;
}

// ------------------------------------------------------------------ 4. roteiro do giro
function blocoNoticias(noticias) {
  return noticias.map(n => {
    const k = n.checagem;
    return 'NOTÍCIA ' + n.n + ' [' + n.editoria + ']: ' + k.fato_central +
      '\nConfirmado:\n' + k.afirmacoes.filter(a => a.status === 'CONFIRMADO').map(a => '- ' + a.texto).join('\n') +
      (k.ressalvas ? '\nRessalvas (não afirme o contrário): ' + k.ressalvas : '') +
      (k.lados ? '\nLados registrados: ' + k.lados : '') + (k.data_do_fato ? '\nQuando: ' + k.data_do_fato : '');
  }).join('\n\n');
}

async function escrever(cfg, noticias, edicao, extra) {
  if (edicao && edicao.formato === 'atemporal') return require('./atemporal').escreverAtemporal(r.cfgDoFormato(cfg, edicao), noticias, extra);
  const schema = { type: 'OBJECT', properties: {
    gancho_fala: { type: 'STRING' }, gancho_tela: { type: 'STRING' },
    cenas: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
      noticia: { type: 'INTEGER' }, fala: { type: 'STRING' }, tela: { type: 'STRING' }, editoria: { type: 'STRING' },
      destaque: { type: 'STRING' }, contexto: { type: 'STRING' }, imagens: { type: 'ARRAY', items: { type: 'STRING' } }, imagem_ia: { type: 'STRING' }, imagem_mostra: { type: 'STRING' }, imagem_evita: { type: 'STRING' },
      // cartão por tipo de notícia (15/12/2026): o código confere cada nome e número contra as matérias (robo/modelos.js)
      modelo: { type: 'STRING', enum: M.CHAVES.concat(['foto']) }, carimbo: { type: 'STRING' }, nome: { type: 'STRING' },
      de: { type: 'STRING' }, para: { type: 'STRING' }, liga: { type: 'STRING' },
      itens: { type: 'ARRAY', items: { type: 'STRING' } }, detalhes: { type: 'ARRAY', items: { type: 'STRING' } },
    }, required: ['noticia', 'fala', 'tela', 'editoria', 'destaque', 'imagens', 'imagem_ia', 'imagem_mostra', 'imagem_evita'] } },
    titulo: { type: 'STRING' }, descricao: { type: 'STRING' }, pergunta: { type: 'STRING' }, hashtags: { type: 'ARRAY', items: { type: 'STRING' } },
  }, required: ['gancho_fala', 'gancho_tela', 'cenas', 'titulo', 'descricao', 'pergunta', 'hashtags'] };
  const serie = r.serieDaEdicao(edicao && edicao.nome);
  const edsCartao = Array.isArray(cfg.cartoes) ? cfg.cartoes : Object.keys(cfg.cartoes || {});
  const pedido = 'SÉRIE: ' + serie.nome + ' de ' + c.dataBR(edicao ? new Date(edicao.publicar_em) : new Date()) +
    '\nFECHAMENTO FIXO (já incluído pelo sistema, conte no tempo): "' + serie.fala + '"\n\n' + blocoNoticias(noticias) +
    obrigatorias(noticias) +
    // cartões (07/12/2026, do Giro 60): nessas editorias a tela não tem foto; o destaque é obrigatório
    (edsCartao.length ? '\n\nCARTÃO (tela sem foto, com o destaque grande): editorias ' + edsCartao.join(', ') +
      '. Nessas cenas, destaque e contexto são obrigatórios.' : '') +
    (cfg.modelos !== false ? '\n\nMODELOS DE CARTÃO: ' + M.LISTA_PARA_IA + '; foto (nenhum serve).' +
      '\nLIGAS (campo liga): ' + ((cfg.placar || {}).ligas || []).map(l => l.nome).join(', ') + '.' : '') + require('fabrica/robos/aprender').licoesDoRobo(c, 'abertura', { ativo: cfg.aprender !== false }) + (extra ? '\n\n' + extra : '');
  const nmax = Math.min(noticias.length, cfg.noticias_por_giro || 5);
  const sistema = P.ROTEIRO.replace('{MIN}', cfg.duracao_min_seg || 30).replace('{MAX}', cfg.duracao_max_seg || 75)
    .replace('{NMIN}', Math.min(cfg.noticias_minimo || 3, nmax)).replace('{NMAX}', nmax);
  const k = arrumarRoteiro(await s.gemini(cfg, sistema, pedido, schema, 0.6, 'Roteiro'), noticias, serie, cfg.cenas_por_noticia || 1, cfg);
  // tabela, sequência e próximo jogo: os dados vêm da ESPN, não da IA
  try { k.cartao_avisos = (k.cartao_avisos || []).concat(await M.completar(cfg, k)); }
  catch (e) { k.cartao_avisos = (k.cartao_avisos || []).concat(['cartões da ESPN não rodaram (' + e.message.slice(0, 80) + ')']); }
  return k;
}

// Pedido do Igor (/pauta) que já passou na checagem: a IA é avisada de que a notícia TEM que entrar no giro.
// Quem confere se entrou é o código (faltandoNoGiro); a ordem de impacto continua com a IA.
function obrigatorias(noticias) {
  const ns = noticias.filter(n => n.encomenda).map(n => n.n);
  return ns.length ? '\n\nOBRIGATÓRIA(S) (pedido do dono do canal, já checada): NOTÍCIA ' + ns.join(', ') +
    '. Tem que ter uma cena no roteiro, na posição que o impacto pedir.' : '';
}
// Notícias encomendadas que a IA deixou fora do roteiro (puro, testável)
const faltandoNoGiro = (noticias, roteiro) => noticias.filter(n => n.encomenda && !(roteiro.cenas || []).some(x => x.noticia === n.n));

// O código confere o que a IA devolveu (puro, testável): só notícias que existem, sem repetir, na ordem de impacto
// que a IA escolheu; termos de foto em lista (1 a 3); fechamento da série; nome do canal.
// porNoticia (config.yml → cenas_por_noticia): quantas cenas a MESMA notícia pode ter. 1 = um giro (cada cena
// é uma notícia); mais de 1 = um tema contado em partes (o fato, os dados de cada lado, a pergunta).
function arrumarRoteiro(k, noticias, serie, porNoticia = 1, cfg = {}) {
  const vistas = new Map();
  k.cenas = (k.cenas || []).filter(x => {
    const n = Number(x.noticia);
    if (!noticias.some(y => y.n === n) || (vistas.get(n) || 0) >= porNoticia) return false;
    vistas.set(n, (vistas.get(n) || 0) + 1); x.noticia = n; return true;
  });
  for (const x of k.cenas) {
    x.imagens = (Array.isArray(x.imagens) ? x.imagens : [x.imagem_prompt]).map(s2 => String(s2 || '').trim()).filter(Boolean).slice(0, 3);
    x.imagem_prompt = x.imagens[0] || '';   // compatível com o resto do robô ("cena 2: ..." troca esta)
    x.destaque = String(x.destaque || '').trim().slice(0, 30);
    x.contexto = x.destaque ? String(x.contexto || '').trim().slice(0, 60) : '';   // frase-chave do cartão (07/12/2026)
    x.imagem_ia = String(x.imagem_ia || '').trim().slice(0, 600) || x.imagem_prompt;   // descrição para a imagem gerada por IA
    x.imagem_mostra = String(x.imagem_mostra || '').trim().slice(0, 160);   // o que a cena precisa mostrar e o que não pode (28/12/2026): vão para a conferência
    x.imagem_evita = String(x.imagem_evita || '').trim().slice(0, 200);
  }
  // cartão por tipo de notícia (15/12/2026): o que não está nas matérias daquela notícia sai do cartão
  k.cartao_avisos = [];
  for (const [i, x] of k.cenas.entries()) {
    const cortes = M.arrumar(x, noticias.find(y => y.n === x.noticia), cfg);
    if (cortes.length) k.cartao_avisos.push('notícia ' + (i + 1) + ': tirado do cartão (não está nas matérias da notícia): ' + cortes.join('; '));
  }
  k.fechamento_fala = serie.fala;
  k.fechamento_tela = serie.tela;
  k.serie = serie.nome;
  r.maiusculasDasTelas(k, noticias);   // 18/12/2026: "Messi Fica No Inter Miami" → "Messi fica no Inter Miami"
  return r.nomeDoCanal(k);
}

// Notícias que entraram no roteiro (na ordem dele) e as que a IA deixou de fora (ficam guardadas para um ajuste)
function separarNoticias(todas, roteiro) {
  const usadas = (roteiro.cenas || []).map(x => todas.find(n => n.n === x.noticia)).filter(Boolean);
  return { usadas, fora: todas.filter(n => !usadas.includes(n)) };
}

// ------------------------------------------------------------------ 5. revisão do roteiro
async function revisar(cfg, roteiro, noticias) {
  const schema = { type: 'OBJECT', properties: {
    detalhes_sem_fonte: { type: 'ARRAY', items: { type: 'STRING' } }, opiniao: { type: 'ARRAY', items: { type: 'STRING' } },
    troca_de_noticia: { type: 'ARRAY', items: { type: 'STRING' } }, impacto_sem_fonte: { type: 'ARRAY', items: { type: 'STRING' } },
  }, required: ['detalhes_sem_fonte', 'opiniao', 'troca_de_noticia', 'impacto_sem_fonte'] };
  const texto = ['ABERTURA: "' + roteiro.gancho_fala + '" | tela "' + roteiro.gancho_tela + '"']
    .concat((roteiro.cenas || []).map((x, i) => 'CENA ' + (i + 1) + ' (notícia ' + x.noticia + '): "' + x.fala + '" | tela "' + x.tela + '"'))
    .concat(['TÍTULO: ' + roteiro.titulo, 'PERGUNTA: ' + roteiro.pergunta]).join('\n');
  try {
    const v = await s.gemini(cfg, P.REVISAO, 'FATOS CHECADOS:\n' + blocoNoticias(noticias) + '\n\nROTEIRO:\n' + texto, schema, 0, 'Revisão');
    return (v.detalhes_sem_fonte || []).map(d => 'detalhe sem fonte: ' + d)
      .concat((v.opiniao || []).map(d => 'opinião/adjetivo: ' + d))
      .concat((v.troca_de_noticia || []).map(d => 'notícias misturadas: ' + d))
      .concat((v.impacto_sem_fonte || []).map(d => 'impacto sem fonte: ' + d));
  } catch (e) {
    return ['revisão automática não rodou (' + e.message.slice(0, 80) + '): confira o roteiro com atenção'];
  }
}

// Ajuste pedido pelo Telegram (novo gancho, mais curto, instrução livre): reescreve e reconfere.
// Os fatos e as fontes nunca mudam: só o texto.
async function refazerRoteiro(cfg, pauta, instrucao) {
  if (pauta.categoria === 'tatica') throw new Error('o vídeo de tática não aceita ajuste de texto pelo Telegram (cada fala acompanha um desenho). Descarte, se não gostou.');
  cfg = r.cfgDoFormato(cfg, pauta);   // vídeo do estoque: 1 tema, duração própria
  const todas = (pauta.noticias || []).concat(pauta.noticias_fora || []);   // pode trazer de volta uma que ficou de fora
  const novo = await escrever(cfg, todas, pauta.edicao,
    'ROTEIRO ATUAL (JSON):\n' + JSON.stringify(pauta.roteiro) + '\n\nPEDIDO DE AJUSTE DO DONO DO CANAL: ' + instrucao +
    '\nMantenha todas as regras (só os fatos checados, números por extenso na fala, sem tomar lado).');
  const sep = separarNoticias(todas, novo);
  pauta.noticias = sep.usadas;
  pauta.noticias_fora = sep.fora;
  pauta.roteiro = novo;
  pauta.versao = (pauta.versao || 1) + 1;
  pauta.duracao_estimada = r.estimarDuracao(novo);
  pauta.alertas = r.travas(novo, pauta.noticias, cfg).concat(await revisar(cfg, novo, pauta.noticias));
  if (pauta.placar_ontem) require('./placar').porPlacares(pauta, cfg);   // o roteiro novo não traz os placares: o código põe de volta
  (pauta.historico = pauta.historico || []).push({ ts: new Date().toISOString(), acao: 'ajuste: ' + instrucao.slice(0, 120) });
  return pauta;
}

// ------------------------------------------------------------------ mensagem do Telegram
function formatarPauta(p) {
  const k = p.roteiro;
  const l = [];
  l.push('📰 VARZEIRO — ' + (k.serie || 'edição da ' + p.edicao.nome) + ' (' + (p.edicao.publicar_em ? ag.diaHoraBR(p.edicao.publicar_em) : 'reserva') + ') · ' + p.id);
  l.push('⏳ Vale até ' + ag.diaHoraBR(p.vence_em) + ' (depois disso vira notícia velha e o robô não publica)');
  for (const n of p.noticias) {
    l.push('');
    l.push((NUM[n.n] || n.n + '.') + ' [' + n.editoria + '] ' + n.checagem.fato_central + (n.encomenda ? '  📝 (seu pedido)' : ''));
    for (const a of n.checagem.afirmacoes) l.push('   ' + ICONE[a.status] + ' ' + a.texto + (a.veiculos && a.veiculos.length ? ' (' + a.veiculos.join(', ') + ')' : ''));
    if (n.checagem.ressalvas) l.push('   ⚖️ ' + n.checagem.ressalvas);
    if (n.checagem.lados) l.push('   ↔️ ' + n.checagem.lados);
    l.push('   📚 ' + r.fontesUsadas(n.checagem, n.fontes).map(f => r.nomeVeiculo(f.dominio) + ' ' + f.url).join(' · '));
  }
  l.push('');
  l.push('🎬 Roteiro (~' + p.duracao_estimada + ' s):');
  l.push('ABERTURA: ' + k.gancho_fala + '  |  tela: ' + k.gancho_tela);
  for (const x of k.cenas || []) l.push((NUM[x.noticia] || x.noticia) + ' ' + x.fala + '  |  tela: ' + x.tela +
    (x.destaque ? '  |  destaque: ' + x.destaque : '') + (x.modelo ? '  |  🧩 cartão: ' + M.MODELOS[x.modelo].nome : '') + '  |  fotos: ' + (x.imagens || [x.imagem_prompt]).join(' / '));
  l.push('FIM: ' + k.fechamento_fala);
  if ((p.noticias_fora || []).length) l.push('🗂️ Checadas, mas fora do roteiro: ' + p.noticias_fora.map(n => n.assunto).join(' · ') +
    ' (para incluir, responda pedindo)');
  l.push('');
  l.push('📝 Título: ' + k.titulo);
  if (p.alertas.length) { l.push(''); l.push('⚠️ Alertas:'); for (const a of p.alertas) l.push('• ' + a); }
  return l.join('\n');
}

// ------------------------------------------------------------------ rede de segurança (grupo de concorrência "giro-dados")
// O GitHub guarda só 1 execução ESPERANDO por grupo e cancela a anterior. Com 3 edições por dia, uma repescagem pode
// chegar na fila logo depois de uma produção ou de uma publicação agendada e derrubar essa espera. Por isso toda rodada
// de pautas, mesmo quando não tem nada a fazer, confere: há vídeo para fazer e nenhuma produção rodando? Há publicação
// vencida ou vídeo aprovado esperando agendar? Então chama de novo (o que já estava certo não muda: chamar a mais não repete nada).
function pendencias(pautas, agora = Date.now()) {
  const fila = require('./producao').filaDeProducao(pautas, agora);
  const publicar = pautas.some(p => (p.revisor_agendar && p.status === 'video_aprovado' && !p.agendado) ||
    (p.agendado && Date.parse(p.agendado) <= agora + 60000 && !(p.redes && p.redes.instagram && p.redes.facebook)));
  return { producao: fila.length > 0, cliques: publicar };
}
async function redeDeSeguranca() {
  try {
    const k = require('./cliques');
    const pend = pendencias(lerPautas());
    if (pend.producao && !(await k.workflowRodando('producao.yml'))) {
      c.log('rede de segurança: há vídeo para fazer e nenhuma produção rodando — chamando');
      await c.dispararWorkflow('producao.yml', {});
    }
    if (pend.cliques && !(await k.workflowRodando('cliques.yml'))) {
      c.log('rede de segurança: há publicação esperando — chamando os cliques');
      await c.dispararWorkflow('cliques.yml', {});
    }
  } catch (e) { c.log('rede de segurança falhou: ' + e.message); }
}

// ------------------------------------------------------------------ entregar ao editor (giro e placar)
// Manda a pauta no Telegram e, aprovada pelo editor, segue o mesmo caminho do ✅ Aprovar: já chama a produção.
async function entregar(cfg, pauta, decisao, modoRev) {
  const rv = require('./revisor');
  const k = require('./cliques');
  const aprovaSozinho = modoRev === 'sozinho' && decisao && decisao.acao === 'aprovar';
  const ids = await c.telegram(formatarPauta(pauta) + (decisao ? '\n\n' + rv.textoDecisao(decisao, modoRev) : ''),
    aprovaSozinho ? undefined : k.BOTOES(pauta.id));   // aprovada pelo revisor: sem botões (não há o que decidir)
  pauta.telegram_msg = ids[ids.length - 1];
  pauta.mensagens = ids;
  c.salvarJson(path.join(c.ARQ.pautas, pauta.id + '.json'), pauta);
  if (!aprovaSozinho) return;
  const res = k.aplicarAcao(pauta, 'ap', c.horaBR(), new Date().toISOString());
  if (!res.salvar) throw new Error('o revisor aprovou, mas a pauta não aceitou: ' + res.aviso);
  pauta.historico.push({ ts: new Date().toISOString(), acao: 'aprovada pelo agente revisor' });
  c.salvarJson(path.join(c.ARQ.pautas, pauta.id + '.json'), pauta);
  for (const reg of res.registros || []) if ((pauta.categoria !== 'placar' && pauta.categoria !== 'tatica') || reg.arquivo !== 'temas') c.acrescentarJsonl(c.ARQ[reg.arquivo], reg.dados);
  // a produção espera esta rodada salvar no repositório (mesmo grupo "giro-dados") e então começa
  if (!(await c.dispararWorkflow('producao.yml', {})))
    await c.avisarErro('revisor — chamar a produção', 'a pauta ' + pauta.id + ' foi aprovada, mas não consegui começar a produção. ' +
      'Abra a aba Actions, escolha "Produzir vídeo" e clique em "Run workflow".');
  else await c.telegram('🎬 ' + pauta.id + ': produção do vídeo pedida pelo revisor. Ele mesmo confere o vídeo e agenda para ' +
    ag.diaHoraBR(pauta.edicao.publicar_em) + '.');
}

// ------------------------------------------------------------------ principal
async function principal() {
  const cfg = c.lerConfig();
  const agora = new Date();
  const hoje = agora.toISOString();
  const forcar = process.env.FORCAR === 'true';
  // a edição desta rodada: a da largada mais recente (07/12/2026: um atraso não joga mais o giro para o dia seguinte)
  let edicao = ag.edicaoDaRodada(cfg, agora, String(process.env.EDICAO || '').trim());
  if (!edicao && forcar && !String(process.env.EDICAO || '').trim()) edicao = ag.proximas(cfg, agora, 'giro', 1)[0] || null;
  if (!edicao) {
    c.log('nenhuma edição para esta hora (' + c.horaBR(agora) + (process.env.EDICAO ? ', pedida: ' + process.env.EDICAO : '') + '): nada a fazer');
    await redeDeSeguranca();
    return;
  }
  // As rodadas de repescagem só trabalham se a principal não entregou o giro desta edição.
  // Rodando pelo botão (Run workflow), FORCAR=true e sempre gera.
  if (!forcar && jaTemGiro(lerPautas(), edicao)) {
    c.log('já tem ' + (edicao.tipo === 'giro' ? 'giro' : 'vídeo') + ' da edição ' + edicao.nome + ' (' + ag.diaHoraBR(edicao.publicar_em) + '); nada a fazer');
    await redeDeSeguranca();
    return;
  }
  c.log('edição ' + edicao.nome + ' (' + edicao.tipo + ') de ' + ag.diaHoraBR(edicao.publicar_em));
  if (edicao.tipo !== 'giro') {
    const modulo = edicao.tipo === 'tatica' ? 'tatica' : 'placar';
    try { await require('./' + modulo).principal(cfg, edicao, agora); }
    catch (e) { await c.avisarErro(modulo + ' — ' + edicao.nome, e); process.exitCode = 1; }
    return;
  }
  let passo = 'encomendas';
  try {
    // 0. pedidos do Igor (/pauta) que já passaram na checagem: entram no giro como notícia obrigatória
    const { validas: encomendas, vencidas } = separarEncomendas(lerEncomendas(), agora);
    for (const e of vencidas) {
      e.status = 'vencida';
      salvarEncomenda(e);
      await avisarPedido('⌛ Seu pedido "' + e.pedido.slice(0, 200) + '" (' + e.id + ') venceu antes de entrar num giro (notícia estraga). ' +
        'Se ainda valer, mande /pauta de novo.');
    }
    if (encomendas.length) c.log('pedidos do Igor para este giro: ' + encomendas.map(e => e.id).join(', '));

    // 1 e 2. coleta e triagem (o assunto encomendado conta como "já usado": o RSS não traz a mesma notícia de novo)
    passo = 'coleta';
    const usados = assuntosUsados(cfg).concat(encomendas.map(e => e.noticia.assunto + ' ' + e.noticia.manchete));
    const piloto = await alta.preparar(cfg, edicao);   // null = desligado
    const { candidatos, falhas, lidas } = await coletar(cfg, usados, Date.now(), alta.comoFeed(piloto));
    if (!candidatos.length) throw new Error('nenhuma manchete nova (' + lidas + ' lidas; feeds com falha: ' + (falhas.join(', ') || 'nenhum') + ')');
    passo = 'triagem';
    const escolhidas = await triagem(cfg, candidatos, usados);

    // 3. checagem, uma notícia por vez, até completar o giro
    let falhasIA = 0;   // checagens seguidas que falharam por causa da IA (Google sobrecarregado)
    const meta = cfg.noticias_por_giro || 5;
    const minimo = cfg.noticias_minimo || 3;
    // as encomendadas já foram checadas (pelo mesmo caminho) e vão na frente: escolherNoticias pega primeiro as primeiras
    const aprovadas = encomendas.slice(0, meta).map(e => Object.assign({}, e.noticia, { encomenda: e.id }));
    const checadas = new Set(aprovadas.map(x => r.norm(x.manchete).slice(0, 70)));   // manchetes já checadas (as rodadas extras não repetem)
    const checarLista = async lista => { for (const x of lista) {
      if (aprovadas.length >= meta) break;
      const chave = r.norm(x.titulo).slice(0, 70);
      if (checadas.has(chave)) continue;
      checadas.add(chave);
      const registro = { data: hoje, manchete: x.titulo, veiculo: x.veiculo, link: x.link, assunto: x.assunto, editoria: x.editoria, nota: x.nota };
      c.log('→ [' + x.nota + '] ' + x.titulo);
      passo = 'pesquisa';
      const fontes = await pesquisarNoticia(cfg, x);
      if (!fontes.length) { c.acrescentarJsonl(c.ARQ.temas, Object.assign(registro, { status: 'barrada', motivo: 'sem matéria encontrada' })); continue; }
      passo = 'checagem';
      let checagem;
      try { checagem = await checar(cfg, x, fontes); falhasIA = 0; }
      catch (e) {
        // 26/11/2026: um 503 do Google numa única checagem derrubava a rodada inteira (e jogava fora os créditos gastos)
        if (++falhasIA >= 3) throw e;
        c.log('  checagem falhou (' + e.message.slice(0, 100) + '): pulando esta notícia');
        c.acrescentarJsonl(c.ARQ.temas, Object.assign(registro, { status: 'barrada', motivo: 'IA indisponível na checagem' }));
        continue;
      }
      if (checagem.veredito !== 'PASSA') {
        c.log('  barrada: ' + checagem.motivo);
        c.acrescentarJsonl(c.ARQ.temas, Object.assign(registro, { status: 'barrada', motivo: 'checagem: ' + String(checagem.motivo).slice(0, 200) }));
        continue;
      }
      aprovadas.push(noticiaAprovada(x, checagem, fontes));
    } };
    const ordem = alta.priorizar(ordemDeChecagem(escolhidas, escolhidas.length), piloto, (cfg.assuntos_em_alta || {}).maximo);
    const limite = cfg.candidatas_checadas || 8, extras = cfg.candidatas_extras || 8;
    await checarLista(ordem.slice(0, limite));
    // O giro tem que sair (decisão do Igor, 01/12/2026): faltando notícia, volta a procurar. A checagem NUNCA afrouxa.
    // Rodada extra 1: mais candidatas da mesma triagem.
    if (aprovadas.length < minimo && ordem.length > limite) {
      passo = 'rodada extra 1';
      c.log('só ' + aprovadas.length + ' aprovada(s): rodada extra 1, checando mais ' + extras + ' candidatas');
      await checarLista(ordem.slice(limite, limite + extras));
    }
    // Rodada extra 2: janela de tempo maior (manchetes mais antigas, ainda do dia) e nova triagem.
    if (aprovadas.length < minimo) {
      passo = 'rodada extra 2';
      const horas = cfg.janela_horas_extra || 24;
      c.log('só ' + aprovadas.length + ' aprovada(s): rodada extra 2, manchetes das últimas ' + horas + ' h');
      const ja = new Set(candidatos.map(x => r.norm(x.titulo).slice(0, 70)));
      const mais = (await coletar(Object.assign({}, cfg, { janela_horas: horas }), usados)).candidatos
        .filter(x => !ja.has(r.norm(x.titulo).slice(0, 70)));
      if (mais.length) await checarLista(ordemDeChecagem(await triagem(cfg, mais, usados), extras));
    }
    if (aprovadas.length < minimo) {
      await c.telegram('📰 VARzeiro — edição ' + edicao.nome + ' (' + c.dataBR() + ')\nSó ' + aprovadas.length + ' notícia(s) passaram na checagem ' +
        'mesmo com as rodadas extras (o mínimo é ' + minimo + '). 🔁 O robô procura de novo na próxima repescagem. Os motivos ficaram em dados/temas.jsonl.');
      return;
    }

    // 4 e 5. roteiro e revisão
    passo = 'roteiro';
    const candidatas = r.escolherNoticias(aprovadas, meta);
    const recado = alta.recado(candidatas, piloto);
    let roteiro = await escrever(cfg, candidatas, edicao, recado);
    // pedido do Igor fora do roteiro? o código manda escrever de novo uma vez (se ainda faltar, continua na fila)
    if (faltandoNoGiro(candidatas, roteiro).length) {
      c.log('a IA deixou de fora o pedido do Igor: escrevendo o roteiro de novo');
      roteiro = await escrever(cfg, candidatas, edicao, 'ATENÇÃO: a versão anterior deixou de fora a notícia obrigatória. Inclua uma cena para ela.' + (recado ? '\n' + recado : ''));
    }
    // a IA escolhe de 3 a 5 e a ordem de impacto: o giro guarda as usadas (na ordem dela) e as que ficaram de fora
    const { usadas: noticias, fora: noticiasFora } = separarNoticias(candidatas, roteiro);
    const id = c.novoId(proximoNumero(agora), agora);
    const pauta = {
      id, criada_em: hoje, status: 'aguardando', categoria: 'giro', edicao,
      // vale X horas depois de criado (config validade_horas, ou a da edição). 07/12/2026: não estica mais até a edição + 1 h
      // (era isso que deixava um giro de ontem sair hoje, quando a rodada caía na edição do dia seguinte)
      vence_em: new Date(agora.getTime() + validadeHoras(cfg, edicao) * 3600000).toISOString(),
      tema: noticias.map(n => n.assunto).join(' · '),
      noticias, noticias_fora: noticiasFora, roteiro, duracao_estimada: r.estimarDuracao(roteiro),
      alertas: r.travas(roteiro, noticias, cfg).concat(await revisar(cfg, roteiro, noticias)),
      historico: [{ ts: hoje, acao: 'criada' }], ...alta.registro(piloto),
    };
    c.salvarJson(path.join(c.ARQ.pautas, id + '.json'), pauta);
    for (const n of noticias) c.acrescentarJsonl(c.ARQ.temas, { data: hoje, id, manchete: n.manchete, veiculo: n.veiculo, link: n.link,
      assunto: n.assunto, editoria: n.editoria, nota: n.nota, status: 'no_giro' });

    // 6. agente revisor (config.yml → revisor): revisa, corrige e decide no lugar do Igor
    const rv = require('./revisor');
    const modoRev = rv.modo(cfg);
    let decisao = null;
    if (modoRev !== 'desligado') {
      passo = 'revisor';
      // quantos giros desta edição o editor já descartou (no 3º, o giro sai com o que tem)
      pauta.descartes_edicao = lerPautas().filter(p => p.edicao && p.edicao.publicar_em === edicao.publicar_em && p.status === 'descartada').length;
      // se o revisor quebrar (IA fora do ar), decide pelas travas do código: o giro não fica esperando ninguém
      try { decisao = await rv.revisarPauta(cfg, pauta); }
      catch (e) { c.log('revisor quebrou: ' + e.message); decisao = rv.decidirSemRevisor(pauta, cfg); }
      for (const n of pauta.cortadas || []) c.acrescentarJsonl(c.ARQ.temas, { data: new Date().toISOString(), id, manchete: n.manchete, veiculo: n.veiculo,
        link: n.link, assunto: n.assunto, editoria: n.editoria, status: 'barrada', motivo: 'cortada pelo editor: ' + (n.motivos || []).join(' · ').slice(0, 200) });
      c.salvarJson(path.join(c.ARQ.pautas, id + '.json'), pauta);
    }

    // 6b. descartado pelo editor (na dúvida, fica de fora): o giro não sai assim, e o robô já busca outro
    if (modoRev === 'sozinho' && decisao && decisao.acao === 'descartar') {
      passo = 'descarte pelo editor';
      pauta.status = 'descartada';
      pauta.historico.push({ ts: new Date().toISOString(), acao: 'descartada pelo editor' });
      c.salvarJson(path.join(c.ARQ.pautas, id + '.json'), pauta);
      await fecharEncomendas(encomendas, pauta);   // pedido não cortado continua na fila para o novo giro
      const buscou = await c.dispararWorkflow('pautas.yml', {});
      await c.telegram('🗑 ' + id + ' — ' + rv.textoDecisao(decisao, modoRev) + '\n' +
        (buscou ? '🔁 Buscando outro giro para a edição da ' + edicao.nome + ' agora.' : '🔁 O robô busca outro giro na próxima repescagem.'));
      return;
    }

    // 6c. placares de ontem no fim do giro (27/12/2026; config.yml → edicoes → placar_de_ontem). Escritos pelo código, depois do editor.
    if ((ag.edicoes(cfg).find(e => e.nome === edicao.nome) || {}).placar_de_ontem) {
      passo = 'placares de ontem';
      const pl = require('./placar');
      try { pauta.placar_ontem = await pl.ontemParaOGiro(cfg, edicao); pl.porPlacares(pauta, cfg); }
      catch (e) { c.log('placares de ontem ficaram de fora: ' + e.message); }
      c.salvarJson(path.join(c.ARQ.pautas, id + '.json'), pauta);
    }

    // 7 e 8. Telegram e, aprovada pelo revisor, o mesmo caminho do ✅ Aprovar (já chama a produção do vídeo)
    passo = 'Telegram';
    await fecharEncomendas(encomendas, pauta);
    passo = 'aprovação pelo revisor';
    await entregar(cfg, pauta, decisao, modoRev);
    // 07/12/2026: o "📊 Uso desta rodada" saiu do Telegram (pedido do Igor) e ficou só no log. Feed com falha continua avisando.
    c.log('uso desta rodada: ' + s.USO.gemini + ' chamadas à IA' + (s.USO.reserva ? ' (' + s.USO.reserva + ' no modelo reserva)' : '') + ' · ' + s.USO.tavily + ' créditos da Tavily');
    if (falhas.length) await c.telegram('⚠️ VARzeiro — feeds que falharam no giro ' + id + ': ' + falhas.join(', '));
    c.log('fim: giro ' + id + ' com ' + noticias.length + ' notícias');
  } catch (e) {
    await c.avisarErro('pautas — ' + passo, new Error(e.message + '\n🔁 Repescagem automática daqui a 40 minutos (se ainda não tiver giro desta edição).'));
    process.exitCode = 1;
  }
}

module.exports = { entregar, redeDeSeguranca, pendencias, validadeHoras, arrumarRoteiro, separarNoticias, principal, coletar, formatarPauta, escrever, revisar, refazerRoteiro, assuntosUsados, proximoNumero, ordemDeChecagem, jaTemGiro, blocoNoticias,
  lerPautas, triagem, pesquisarNoticia, checar, noticiaAprovada, lerEncomendas, separarEncomendas, salvarEncomenda, destinoDasEncomendas, obrigatorias, faltandoNoGiro };

// roda só depois de exportar: assim um módulo que pede este de volta (require circular) já acha as funções
if (require.main === module) principal();
