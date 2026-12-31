// 🎬 Robô VARzeiro — PRODUÇÃO DO VÍDEO
// Giro aprovado → narração (Gemini; reserva Kokoro) + imagens ilustrativas (Openverse, Wikimedia, Pixabay, IA) + telas (HTML) + montagem (FFmpeg) → Telegram.
// Nada é publicado daqui. Com o agente revisor (config revisor: sozinho), ele confere o vídeo e, limpo, aprova e chama o agendamento.
const fs = require('fs');
const os = require('os');
const path = require('path');
const c = require('./comum');
const r = require('./regras');
const ag = require('./agenda');
const fotosBanco = require('./fotos');
const imagensIA = require('./imagens');
const temas = require('./temas');
const acervo = require('./acervo');
const v = require('./visual');
const voz = require('./voz');
const video = require('./video');

const BOTOES_VIDEO = id => ({ inline_keyboard: [
  [{ text: '✅ Aprovar vídeo', callback_data: 'va|' + id }],
  [{ text: '🔁 Refazer', callback_data: 'vr|' + id }, { text: '🗑 Descartar', callback_data: 'vd|' + id }],
] });

// ------------------------------------------------------------------ roteiro → frases e segmentos
// FRASE = um pedaço de narração (áudio). SEGMENTO = uma legenda na tela.
// Uma frase longa vira 2 ou 3 segmentos, repartindo a duração do áudio dela.
function montarFrases(roteiro) {
  const lista = [];
  const add = (tipo, cena, tela, texto) => voz.frases(texto).forEach(f => lista.push({ tipo, cena, tela, texto: f }));
  add('gancho', -1, roteiro.gancho_tela, roteiro.gancho_fala);
  (roteiro.cenas || []).forEach((cena, i) => add('cena', i, cena.tela, cena.fala));
  add('fechamento', -2, roteiro.fechamento_tela || 'Siga o *VARzeiro*', roteiro.fechamento_fala);
  return lista;
}

// BLOCO = um trecho de narração gravado de uma vez (gancho, cada cena, fechamento): a fala sai corrida.
// Cada bloco guarda as frases dele, que depois ganham a duração repartida pelo tamanho.
function montarBlocos(roteiro) {
  const blocos = [];
  for (const f of montarFrases(roteiro)) {
    const ultimo = blocos[blocos.length - 1];
    if (ultimo && ultimo.tipo === f.tipo && ultimo.cena === f.cena) { ultimo.frases.push(f); ultimo.texto += ' ' + f.texto; }
    else blocos.push({ tipo: f.tipo, cena: f.cena, texto: f.texto, frases: [f] });
  }
  return blocos;
}

// Depois que as frases ganham duração, viram os segmentos (legendas) do vídeo
function montarSegmentos(frases) {
  const segs = [];
  for (const f of frases) {
    const pedacos = voz.dividirLegenda(f.texto);
    const durs = voz.repartirDuracao(pedacos, f.duracao);
    pedacos.forEach((legenda, i) => segs.push({ tipo: f.tipo, cena: f.cena, tela: f.tela, legenda, duracao: durs[i] }));
  }
  return segs;
}

// Quantas fotos cada notícia ganha: uma a cada ~5 s de fala, de 1 a 3 (puro, testável).
// Devolve, para cada segmento (legenda), o número da foto dentro da cena (0, 1, 2) e o grupo de zoom.
const SEGUNDOS_POR_FOTO = 5;
// maxFotos: 3 no giro; o resumo da semana (cenas de 30 a 45 s) passa mais, para a foto não ficar parada (15/12/2026)
function planoDeFotos(segs, maxFotos = 3) {
  const durCena = new Map();
  for (const s of segs) if (s.tipo === 'cena') durCena.set(s.cena, (durCena.get(s.cena) || 0) + s.duracao);
  const nFotos = new Map([...durCena].map(([cena, d]) => [cena, Math.max(1, Math.min(maxFotos, Math.round(d / SEGUNDOS_POR_FOTO)))]));
  const andado = new Map();
  for (const s of segs) {
    if (s.tipo !== 'cena') { s.foto = 0; s.zoomGrupo = String(s.cena); continue; }
    const antes = andado.get(s.cena) || 0;
    andado.set(s.cena, antes + s.duracao);
    // a foto é a do momento em que a legenda começa (a legenda nunca é cortada no meio)
    s.foto = Math.min(nFotos.get(s.cena) - 1, Math.floor(antes / durCena.get(s.cena) * nFotos.get(s.cena) + 1e-9));
    s.zoomGrupo = s.cena + '-' + s.foto;
  }
  return nFotos;
}

// Zoom contínuo dentro de cada foto (e alternando o sentido, para variar)
function calcularZoom(segs) {
  const grupo = s => s.zoomGrupo != null ? s.zoomGrupo : String(s.cena);
  const porCena = new Map();
  for (const s of segs) porCena.set(grupo(s), (porCena.get(grupo(s)) || 0) + s.duracao);
  const andado = new Map();
  let ordem = 0; const sentido = new Map();
  segs.forEach(s => {
    const g = grupo(s);
    if (!sentido.has(g)) sentido.set(g, ordem++ % 2 === 1);   // grupos alternados afastam / aproximam
    const total = porCena.get(g) || s.duracao;
    const antes = andado.get(g) || 0;
    andado.set(g, antes + s.duracao);
    const paraFora = sentido.get(g);
    const a = antes / total, b = (antes + s.duracao) / total;
    s.zoomInicio = paraFora ? 1 - a : a;
    s.zoomFim = paraFora ? 1 - b : b;
  });
  return segs;
}

// ------------------------------------------------------------------ imagens (refeito em 07/12/2026)
// Ordem em que o robô procura cada imagem (config.yml → ordem_imagens; padrão abaixo). A 1ª que passar na
// conferência da IA (comparada com a NOTÍCIA) fica. "video" só vale na 1ª parte de cada notícia (fundo_video);
// "ia" sai da lista com "imagens: banco". Puro, testável.
const ORDEM_PADRAO = ['agencias', 'temas', 'video', 'openverse', 'wikimedia', 'pixabay', 'ia'];
function ordemImagens(cfg, n) {
  let ordem = Array.isArray(cfg.ordem_imagens) && cfg.ordem_imagens.length ? cfg.ordem_imagens.map(x => String(x).trim()) : ORDEM_PADRAO.slice();
  if (cfg.imagens === 'banco') ordem = ordem.filter(x => x !== 'ia');
  if (n > 0 || cfg.fundo_video === false) ordem = ordem.filter(x => x !== 'video');
  return ordem;
}

// A notícia de uma cena, para a conferência e para a foto da matéria (puro, testável)
const noticiaDaCena = (pauta, cena) => (pauta.noticias || []).find(x => x.n === cena.noticia) || {};
function contextoDaCena(pauta, cena) {
  const n = noticiaDaCena(pauta, cena);
  return {
    fontes: [...new Set([n.link].concat((n.fontes || []).map(f => f.url)).filter(Boolean))],
    noticia: { manchete: String(cena.tela || n.manchete || '').replace(/\*/g, ''), fato: (n.checagem && n.checagem.fato_central) || n.assunto || '',
      editoria: cena.editoria || n.editoria || '', mostra: cena.imagem_mostra || '', evita: cena.imagem_evita || '' },
  };
}

// Imagem n de uma cena: percorre a ordem_imagens (bancos com conferência; IA conferida) e devolve
// { arquivo, credito, id, banco, video?, ia?, conferida } ou null. A de IA vem marcada (ia: true) e não tem autor: a tela diz só "Imagem ilustrativa".
async function imagemDaCena(pauta, cena, n, termo, destino, usadas, cfg = c.lerConfig(), ultima = new Map()) {
  const ctx = contextoDaCena(pauta, cena);
  const conta = { feitas: 0 };
  const conferir = (arquivo, cand) => imagensIA.conferirCandidata(arquivo,
    { tipo: cand.tipo, descricao: termo, noticia: ctx.noticia, credito: cand.credito }, { cfg });
  // Foto de banco que ninguém conferiu não entra (22/12/2026). Com as duas IAs sem cota, a busca "classic leather soccer ball" trouxe
  // uma personagem 3D de decote para um vídeo sobre futebol feminino. Na dúvida fica de fora: a cena vira cartão ou segue com a foto anterior.
  const exigir = cfg.conferir_imagens !== false;
  for (const fonte of ordemImagens(cfg, n)) {
    if (fonte === 'temas') {   // acervo aprovado por tema (28/12/2026): vale mesmo com a conferência fora do ar
      const t = await temas.buscar({ cena, noticia: noticiaDaCena(pauta, cena), destino, evitar: usadas, ultima, conferir: exigir ? conferir : null });
      if (t) return t;
      continue;
    }
    if (fonte !== 'ia') {
      if (exigir && imagensIA.CONFERENCIA.desligada) continue;   // conferência fora do ar: nem baixa
      const f = await fotosBanco.buscarImagem({ termo, destino, evitar: usadas, banco: fonte, contexto: ctx, conferir, conta,
        maxConferencias: Number(cfg.conferencias_por_imagem) || 6 });
      if (f && exigir && !f.conferida) { c.log('2/4   ' + fonte + ': ninguém conferiu a imagem (' + f.id + '); fica de fora'); continue; }
      if (f) { c.log('2/4   ' + fonte + (f.conferida ? ' (conferida)' : '') + ': ' + (f.credito || f.id)); return f; }
      continue;
    }
    if (!imagensIA.temContaImagens() || (exigir && imagensIA.CONFERENCIA.desligada)) continue;   // ninguém para conferir: nem gera
    const pausa = imagensIA.cotaPausada(Date.now(), cfg);
    if (pausa) { imagensIA.USO.cota_esgotada = true; c.log('2/4   IA em pausa (cota da Cloudflare acabou) até ' + c.horaBR(pausa)); continue; }
    const arq = destino.replace(/\.\w+$/, '-ia.jpg');
    try {
      const feita = await imagensIA.gerarConferida(imagensIA.promptDaImagem(cena, n), arq, { cfg, contexto: { noticia: ctx.noticia } });
      imagensIA.liberarCota();   // gerou: a cota voltou (fim da pausa)
      if (feita.aprovada && exigir && !feita.conferida) { c.log('2/4   imagem de IA sem conferência: fica de fora'); continue; }
      if (feita.aprovada) return { arquivo: arq, credito: '', ia: true, id: 'ia:' + path.basename(arq), banco: 'ia', conferida: feita.conferida };
      c.log('2/4   imagem de IA reprovada ' + feita.tentativas + 'x: ' + feita.problemas.join(', ').slice(0, 160));
    } catch (e) {
      imagensIA.USO.falhas++;
      if (imagensIA.ehFaltaDeCota(e)) imagensIA.marcarCota();
      c.log('2/4   imagem de IA falhou (' + e.message.slice(0, 120) + ')');
    }
  }
  return null;
}

// Grupos de blocos para a narração em partes (puro, testável): [[0,1,2],[3,4,5],[6]] para 7 blocos de 3 em 3
function gruposDeBlocos(total, porVez) {
  const grupos = [];
  for (let i = 0; i < total; i += porVez) grupos.push(Array.from({ length: Math.min(porVez, total - i) }, (_, j) => i + j));
  return grupos;
}

// Narração de vídeo longo (resumo da semana, 15/12/2026): o Gemini grava de "porVez" em "porVez" blocos, cada grupo numa
// subpasta (os arquivos têm o mesmo nome). Um pedido só com 6 minutos de fala é arriscado (corte, voz cansada no fim).
async function narrarEmPartes(blocos, cfg, pasta, porVez) {
  const audios = [], motores = new Set();
  for (const [g, idx] of gruposDeBlocos(blocos.length, porVez).entries()) {
    const sub = path.join(pasta, 'voz-parte' + g);
    fs.mkdirSync(sub, { recursive: true });
    const n = await voz.gerar(idx.map(i => blocos[i]), cfg, sub);
    audios.push(...n.audios);
    motores.add(n.motor);
  }
  return { audios, motor: [...motores].join(' + ') };
}

// ------------------------------------------------------------------ principal
async function produzir(pauta, pasta, opcoes = {}) {
  // redator final (29/12/2026): limpeza pelo código logo antes da voz; pega também texto ajustado à mão, placar e história
  const rd = require('./redator');
  if (rd.ligado(c.lerConfig())) { const f = rd.limpar(pauta.roteiro); if (f.length) c.log('redator final (código): ' + f.map(x => '"' + x.antes.slice(0, 60) + '" → "' + x.depois.slice(0, 60) + '"').join(' | ')); }
  if (pauta.categoria === 'tatica') return require('./tatica').produzir(pauta, pasta);   // quadro tático em pixel art
  const k = pauta.roteiro;
  r.maiusculasDasTelas(k, pauta.noticias || []);   // 18/12/2026: de novo aqui, porque o editor pode ter reescrito a tela
  const cfg = r.cfgDoFormato(c.lerConfig(), pauta);
  const blocos = montarBlocos(k);
  const semana = pauta.formato === 'semana';   // resumo longo da semana (robo/semana.js)

  // 1. narração: uma gravação por bloco (define a duração de tudo)
  c.log('1/4 narração: ' + blocos.length + ' blocos');
  const narr = opcoes.narracao ? opcoes.narracao : opcoes.blocosPorVoz ? await narrarEmPartes(blocos, cfg, pasta, opcoes.blocosPorVoz) : await voz.gerar(blocos, cfg, pasta);
  const frases = [];
  blocos.forEach((b, i) => {
    const durs = voz.repartirDuracao(b.frases.map(f => f.texto), narr.audios[i].duracao);
    b.frases.forEach((f, j) => { f.duracao = durs[j]; frases.push(f); });
  });
  // 29/12/2026: cada legenda entra, e cada palavra acende, na hora em que é dita (robo/palavras.js)
  const horas = require('./palavras').medir(blocos.map(b => b.texto), narr.audios.map(a => a.destino), pasta);
  const segs = blocos.flatMap((b, i) => require('./palavras').acertar(montarSegmentos(b.frases), horas[i], narr.audios[i].duracao));
  const nFotos = planoDeFotos(segs, opcoes.maxFotos || 3);
  calcularZoom(segs);

  // 2. imagens: de 1 a 3 por notícia, conforme a duração (a abertura usa a 1ª da primeira notícia).
  // Os termos da cena são usados em rodízio; nunca repete imagem no vídeo. Cartão (arbitragem…): sem imagem.
  // Acervo (07/12/2026, do Giro 60): imagem aprovada fica guardada; o refazer reaproveita e só troca a das notícias reclamadas.
  acervo.limpar(Number(cfg.acervo_dias) || 2);
  const refazer = new Set(pauta.imagens_refazer || []);
  const prompts = [];
  const fotos = [];   // fotos[cena][n]
  // não volta: o que foi recusado nesta pauta ou em qualquer outra, e o que saiu nos últimos dias (28/12/2026, robo/temas.js).
  // No resumo da semana (narração em partes) não há descanso: ele repassa os assuntos da própria semana.
  const mem = temas.memoria(lerPautas(), opcoes.blocosPorVoz ? 0 : cfg.descanso_imagens_dias == null ? 5 : Number(cfg.descanso_imagens_dias) || 0, pauta.id);
  const usadas = new Set([...(pauta.imagens_recusadas || []), ...mem.recusadas, ...mem.descansando]);
  // cena de placar não vira cartão de editoria: ela já é o cartão de placar
  const cartoes = (k.cenas || []).map(cena => cena.placar ? null : v.cartaoDaCena(cfg, cena));
  for (const [i, cena] of (k.cenas || []).entries()) {
    const termos = (cena.imagens && cena.imagens.length ? cena.imagens : [cena.imagem_prompt]).filter(Boolean);
    fotos[i] = [];
    // edição de placar (07/12/2026): a cena é o cartão de placar (só texto, sem escudo nem foto): não busca imagem
    if (cena.placar) { c.log('2/4 notícia ' + (i + 1) + ': cartão de placar (' + cena.placar.competicao + ')'); continue; }
    if (cartoes[i]) { c.log('2/4 notícia ' + (i + 1) + ': cartão de texto e números (' + cena.editoria + '), sem imagem'); continue; }
    // o editor tirou a imagem desta cena (não combinava). 18/12/2026: vira cartão de texto (config imagem_reserva: cartao).
    // Antes era a "foto genérica da editoria", sem conferência: no VARzeiro ela buscava "newspaper" e veio xícara de café.
    if (cena.sem_imagem) {
      if (cfg.imagem_reserva !== 'foto') {
        c.log('2/4 notícia ' + (i + 1) + ': editor tirou a imagem; vira cartão de texto');
        cartoes[i] = v.cartaoReserva(cena);
        continue;
      }
      c.log('2/4 notícia ' + (i + 1) + ': editor tirou a imagem; usando foto genérica da editoria');
      fotos[i].push(await fotosBanco.buscarFoto(fotosBanco.reservaDaEditoria(cena.editoria), path.join(pasta, 'foto' + i + '-0.jpg'), usadas));
      continue;
    }
    for (let n = 0; n < (nFotos.get(i) || 1); n++) {
      const termo = termos[n % termos.length];
      prompts.push(termo);
      const destino = path.join(pasta, 'foto' + i + '-' + n + '.jpg');
      const pronta = n === 0 && (opcoes.imagensProntas || {})[i];
      if (pronta && fs.existsSync(pronta)) { fs.copyFileSync(pronta, destino); fotos[i].push({ arquivo: destino, credito: '' }); continue; }
      const chave = acervo.chave(cena, n);
      const guardada = !refazer.has(cena.noticia) && acervo.ler(pauta.id, chave, destino);
      if (guardada && !usadas.has(guardada.id)) {
        c.log('2/4 notícia ' + (i + 1) + ' (' + (n + 1) + '/' + nFotos.get(i) + '): do acervo (' + (guardada.banco || '') + ')');
        usadas.add(guardada.id); fotos[i].push(guardada); continue;
      }
      c.log('2/4 notícia ' + (i + 1) + ' (' + (n + 1) + '/' + nFotos.get(i) + '): ' + termo);
      const f = await imagemDaCena(pauta, cena, n, termo, destino, usadas, cfg, mem.ultima);
      if (f && f.conferida) acervo.guardar(pauta.id, chave, f);
      // se a 2ª ou 3ª não vier, a cena continua com a anterior. A 1ª: nada passou na conferência → cartão de texto
      // (18/12/2026; config imagem_reserva: foto volta à foto genérica da editoria, sem conferência)
      if (!f && n === 0 && cfg.imagem_reserva !== 'foto') {
        c.log('2/4 notícia ' + (i + 1) + ': nenhuma imagem passou na conferência; vira cartão de texto');
        cartoes[i] = v.cartaoReserva(cena);
        break;
      }
      fotos[i].push(f || fotos[i][n - 1] ||
        (n === 0 ? await fotosBanco.buscarFoto(fotosBanco.reservaDaEditoria(cena.editoria), destino, usadas) : null) || null);
    }
  }
  // fundo dos cartões (28/12/2026): foto do acervo aprovado por tema atrás do número, para a tela não ficar só de cor.
  // O vídeo que o editor mandou refazer sai sem fundo (o cartão liso é o caminho seguro).
  const fundos = [];
  if (cfg.cartao_com_fundo !== false && !((pauta.revisor_video || {}).refeitos)) for (const [i, cena] of (k.cenas || []).entries()) {
    if (!cartoes[i] || cena.sem_imagem) continue;
    fundos[i] = await imagemDaCena(pauta, cena, 0, '', path.join(pasta, 'fundo' + i + '.jpg'), usadas, Object.assign({}, cfg, { ordem_imagens: ['temas'] }), mem.ultima);
  }
  // estilo visual (24/12/2026, robo/estilos.js): redesenha as fotos num estilo diferente a cada vídeo; falhou, ficam as naturais
  const est = require('./estilos');
  const estilo = est.decidir(cfg, pauta, c.ARQ.pautas, { rapido: !!opcoes.blocosPorVoz }), viraram = est.cartoesParaCena(estilo, fotos, cartoes, i => nFotos.get(i), pasta);
  fotos.forEach((l, i) => l.forEach(f => { if (f) Object.assign(f, { fala: k.cenas[i].fala, tela: k.cenas[i].tela }); }));   // os estilos que criam a cena partem da fala
  pauta.estilo = await est.estilizarFotos([].concat(...fotos), estilo, pasta,
    { id: pauta.id, texto: est.textoDaPauta(pauta), abrirNavegador: v.abrirNavegador, log: c.log, cfg: cfg,
      ia: (sistema, pedido, esquema) => require('./servicos').gemini(cfg, sistema, pedido, esquema, null, 'diretor de cena') });
  est.fecharCartoes(viraram, pauta.estilo, fotos, cartoes);
  cartoes.forEach((x, i) => { if (!x) fundos[i] = null; else if (fundos[i]) cartoes[i] = Object.assign({}, x, { fundo: fundos[i].arquivo }); });
  const abre = cartoes[0] ? fundos[0] : null;   // 1ª notícia em cartão: a abertura mostra a foto inteira, e o cartão vem depois
  const fotoDoSegmento = s => s.tipo === 'fechamento' ? null : s.tipo === 'gancho' && abre ? abre : ((fotos[s.tipo === 'gancho' ? 0 : s.cena] || [])[s.tipo === 'gancho' ? 0 : s.foto] || null);
  // fonte na tela: os 2 veículos principais de cada notícia (o diferencial do canal: checagem aparecendo)
  const fonteDaCena = cena => {
    const n = (pauta.noticias || []).find(x => x.n === cena.noticia);
    if (!n || !n.checagem) return '';
    const nomes = [...new Set(r.fontesParaMostrar(n.checagem, n.fontes, cfg.veiculos_extras || []).map(f => r.nomeVeiculo(f.dominio)))];
    return nomes.slice(0, 2).join(' · ');
  };

  // 3. telas (uma por legenda)
  const total = (k.cenas || []).length;
  const ed = pauta.edicao || {};
  // vídeo atemporal (estoque): sem data na tela, porque não se sabe o dia em que sai
  const rotulo = pauta.categoria === 'atemporal' ? k.serie : new Intl.DateTimeFormat('pt-BR', { timeZone: c.FUSO, weekday: 'short', day: '2-digit', month: '2-digit' })
    .format(ed.publicar_em ? new Date(ed.publicar_em) : new Date()) + (ed.nome ? ' · ' + ed.nome : '');
  // "todo dia às 12h30": o horário do giro (as edições de placar não entram nesta frase)
  const rotuloFechamento = ag.edicoes(cfg).filter(e => e.tipo === 'giro').map(e => 'às ' + e.texto.replace(':', 'h')).join(' e ');
  // cartão de placar: a competição e os jogos (a abertura mostra o jogo de destaque); os placares vêm da pauta (dados da ESPN)
  const pl = pauta.placar || pauta.placar_ontem || null;   // placar_ontem: a cena rápida dentro do giro (27/12/2026)
  const subtitulo = !pl ? '' : semana ? 'Resultados da semana'
    : (pauta.edicao && pauta.edicao.tipo === 'fechamento' ? 'Jogos encerrados · ' : 'Resultados · ') + pl.dia.slice(8, 10) + '/' + pl.dia.slice(5, 7);
  const fonteDoPlacar = pl && pl.fonte === 'noticias' ? 'manchetes de 2 veículos' : 'ESPN';
  const placarDe = s => {
    if (!pl) return undefined;
    const cena = s.tipo === 'cena' ? k.cenas[s.cena] : null;
    if (cena && cena.placar) return { titulo: cena.placar.competicao, subtitulo, jogos: cena.placar.jogos, fonte: fonteDoPlacar };
    const destaque = s.tipo === 'gancho' && (pl.jogos || []).find(j => j.id === k.gancho_jogo);
    return destaque ? { titulo: k.serie || '', subtitulo, jogos: [destaque], fonte: fonteDoPlacar } : undefined;
  };
  const principal = (k.cenas || [])[0] || {};
  // dados de cada tela (os mesmos nos dois caminhos: animado e parado). A abertura segue a 1ª notícia (foto ou cartão).
  // Na edição de placar a tela final diz de onde vêm os resultados ("Fonte: ESPN"), não "checados em 2 veículos".
  // (no resumo da semana a tela final é a do giro: as notícias são checadas, os placares são só um capítulo)
  const fonteFinal = pauta.placar && !semana ? 'Fonte: ' + fonteDoPlacar : '';
  const dadosDe = s => {
    const cena = s.tipo === 'cena' ? k.cenas[s.cena] : null;
    const base = cena || (s.tipo === 'gancho' ? principal : null);
    const cartao = s.tipo === 'fechamento' ? null : (cena ? cartoes[s.cena] : abre ? null : cartoes[0]) || null;
    return { tela: s.tela, editoria: cena ? cena.editoria : (cartao ? principal.editoria : ''), indice: s.cena + 1, total,
      rotulo: s.tipo === 'fechamento' ? rotuloFechamento : rotulo, serie: k.serie || '',
      destaque: base ? base.destaque : '', contexto: cartao && base ? base.contexto || '' : '', cartao,
      fonte: cena ? fonteDaCena(cena) : '', placar: placarDe(s), fonteFinal };
  };
  const trilha = opcoes.semTrilha ? null : video.acharTrilha();
  const audios = narr.audios.map(a => a.destino);
  const destino = path.join(pasta, pauta.id + '.mp4');
  let mp4 = null, animado = false, falhaAnimacao = '';

  // 3 e 4 (padrão, 28/11/2026): vídeo ANIMADO — legenda palavra por palavra, manchete entrando, número contando, fotos trocando.
  if (cfg.animacao !== false && !opcoes.semAnimacao) {
    try {
      const anim = require('./animacao');
      const cenas = anim.cortarAbertura(anim.linhaDoTempo(segs, fotoDoSegmento, dadosDe), abre ? null : (fotos[0] || [])[1], cfg.abertura_corte_seg == null ? 1.5 : Number(cfg.abertura_corte_seg));
      c.log('3/4 filmagem animada: ' + cenas.length + ' cenas');
      const semSom = await anim.filmar(cenas, path.join(pasta, 'sem-som-animado.mp4'), cfg.video_fps || 24);
      c.log('4/4 áudio');
      mp4 = video.misturarAudio(semSom, audios, pasta, destino, trilha);
      animado = true;
    } catch (e) {
      // nunca deixa de sair vídeo: volta para as telas paradas e avisa na legenda do Telegram
      falhaAnimacao = e.message.slice(0, 160);
      c.log('⚠️ animação falhou (' + falhaAnimacao + '): montando com as telas paradas');
    }
  }
  if (!mp4) {
    c.log('3/4 telas paradas: ' + segs.length);
    await v.renderizar(segs.map((s, i) => {
      const foto = fotoDoSegmento(s);
      const img = foto && !foto.video ? foto : null;
      const dados = Object.assign(dadosDe(s), { legenda: s.legenda, imagem: img && img.arquivo, credito: img && img.credito });
      return { html: dados.placar ? v.htmlPlacar({ tipo: s.tipo, duracao: 1, legendas: [], dados }, { parado: true }) : v.htmlTela(s.tipo, dados),
        destino: (s.tela_png = path.join(pasta, 'tela' + String(i).padStart(2, '0') + '.png')) };
    }));
    segs.forEach(s => { s.tela = s.tela_png; });
    c.log('4/4 montagem');
    mp4 = video.montar(segs, audios, pasta, destino, trilha);
  }
  const todas = [].concat(...fotos);
  const comFundo = fotos.map((l, i) => fundos[i] ? l.concat(fundos[i]) : l);   // o fundo do cartão também leva crédito e descansa
  return { mp4, segs, frases, prompts, imagens: [...new Set(todas.filter(Boolean).map(f => f.arquivo))],
    semFoto: fotos.filter((l, i) => !l[0] && !cartoes[i] && !((k.cenas || [])[i] || {}).placar).length, cartoes: cartoes.filter(Boolean).length,
    // o que entrou em cada cena (para o revisor recusar e para o crédito na legenda das redes)
    imagensPorCena: comFundo.map(l => [...new Map(l.filter(Boolean).map(f => [f.id || f.arquivo, { id: f.id || '', banco: f.banco || '',
      credito: f.credito || '', ia: !!f.ia, video: !!f.video, do_acervo: !!f.do_acervo }])).values()]),
    creditos: creditosDasImagens(comFundo), cotaIA: imagensIA.USO.cota_esgotada,
    // limites da edição (placar: 10 a 90 s) valem sobre os gerais do config
    voz: narr.motor, trilha: trilha && trilha.info, animado, falhaAnimacao, checagem: video.conferir(mp4, Object.assign({}, cfg, pauta.limites || {})) };
}

// Créditos das imagens com licença (vão na legenda das redes; CC BY pede autor e licença). Puro, testável.
function creditosDasImagens(fotos) {
  return [...new Set([].concat(...(fotos || [])).filter(f => f && !f.ia && f.credito).map(f => f.quadros ? require('./estilos').creditoModificado(String(f.credito)) : String(f.credito)))];
}

// Notícias (números da lista) cuja imagem o revisor reclamou, e os ids das imagens que estavam nelas (puro, testável).
// O refazer pula o acervo dessas notícias e nunca repete as imagens recusadas.
function imagensReclamadas(pauta, decisao, imagensPorCena) {
  const rv = require('./revisor');
  const cenas = rv.cenasComImagemRuim(pauta.roteiro, decisao.motivos || [], (decisao.trocas || []).map(x => x.cena).concat(decisao.semImagem || []));
  const noticias = cenas.map(i => ((pauta.roteiro.cenas || [])[i - 1] || {}).noticia).filter(x => x != null);
  const ids = [].concat(...cenas.map(i => ((imagensPorCena || [])[i - 1] || []).map(f => f.id))).filter(Boolean);
  // estoque: as 4 partes são da MESMA notícia; pedir imagem nova "da notícia" trocaria todas. Lá bastam os ids recusados (22/12/2026).
  return { noticias: pauta.categoria === 'atemporal' ? [] : [...new Set(noticias)], ids: [...new Set(ids)] };
}

// ------------------------------------------------------------------ fila de produção
// Uma pauta precisa de vídeo quando foi aprovada e ainda não tem vídeo, ou quando você pediu para
// refazer (🔁 ou "cena 2: ...") depois do último vídeo. O pedido fica gravado na pauta (producao_pedida),
// então nenhum clique se perde mesmo que o GitHub cancele uma execução.
// Giro que já venceu (notícia velha) não entra na fila: não adianta gastar minutos com ele.
function precisaVideo(p, agora = Date.now()) {
  if (!p || !['aprovada', 'com_video'].includes(p.status)) return false;
  if (p.vence_em && new Date(agora).getTime() > Date.parse(p.vence_em)) return false;
  if (p.status === 'aprovada' && !p.video) return true;
  return !!p.producao_pedida && (!p.video || String(p.video.produzido_em || '') < String(p.producao_pedida));
}
function filaDeProducao(pautas, agora = Date.now()) {
  // reserva sempre por último: nunca passa na frente do giro
  return pautas.filter(p => precisaVideo(p, agora)).sort((a, b) => (a.reserva ? 1 : 0) - (b.reserva ? 1 : 0) || String(a.producao_pedida || a.aprovada_em || a.id)
    .localeCompare(String(b.producao_pedida || b.aprovada_em || b.id)));
}
function lerPautas() {
  if (!fs.existsSync(c.ARQ.pautas)) return [];
  return fs.readdirSync(c.ARQ.pautas).filter(a => a.endsWith('.json')).sort()
    .map(a => c.lerJson(path.join(c.ARQ.pautas, a), null)).filter(Boolean);
}
function escolherPauta() {
  const pedida = (process.env.PAUTA || '').trim();
  const todas = lerPautas();
  if (pedida) { const p = todas.find(x => x.id === pedida); if (!p) throw new Error('pauta ' + pedida + ' não existe'); return p; }
  const fila = filaDeProducao(todas);
  if (!fila.length) throw new Error('nenhuma pauta aprovada esperando vídeo');
  return fila[0];
}

// Linha do vídeo pronto em dados/videos.jsonl. Puro, testável.
// 30/12/2026: a tática é desenhada e não traz lista de imagens; o ".length" quebrava aqui, depois de o editor aprovar, e o vídeo não era agendado.
function registroDoVideo(pauta, res, minutos, agora = new Date()) {
  const k = pauta.roteiro || {};
  return { video_id: pauta.id, data: agora.toISOString(), status: 'aguardando_aprovacao', categoria: pauta.categoria,
    duracao: res.checagem.duracao, gancho: k.gancho_fala, titulo: k.titulo, cenas: (k.cenas || []).length,
    imagens: (res.imagens || []).length, minutos_producao: Number(minutos), trilha: res.trilha ? res.trilha.arquivo || null : null };
}

async function principal() {
  // Modo "só olhar a fila": o workflow usa para não instalar FFmpeg/Python à toa quando não há nada a fazer.
  if (process.argv.includes('--tem-fila')) {
    const tem = (process.env.PAUTA || '').trim() || filaDeProducao(lerPautas()).length ? 'sim' : 'nao';
    c.log('fila de produção: ' + tem);
    if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, 'tem=' + tem + '\n');
    return;
  }
  let pauta;
  try {
    pauta = escolherPauta();
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'video-'));
    c.log('produzindo ' + pauta.id + ' — ' + pauta.tema);
    const inicio = Date.now();
    const res = await produzir(pauta, pasta);
    require('./cotas').producao(true);   // vídeo montado: zera as falhas seguidas em dados/cotas.json (a Central lê)
    const minutos = ((Date.now() - inicio) / 60000).toFixed(1);

    const legenda = ['🎬 ' + pauta.id + ' · ' + ((pauta.roteiro && pauta.roteiro.serie) || 'edição ' + ((pauta.edicao && pauta.edicao.nome) || '?')),
      '📌 ' + pauta.roteiro.titulo,
      '⏱️ ' + res.checagem.duracao.toFixed(1) + ' s · ' + res.checagem.tamanho_mb + ' MB · feito em ' + minutos + ' min',
      '🎙️ Voz: ' + res.voz + (res.trilha ? ' · 🎵 ' + res.trilha.titulo : ' · sem trilha'),
      res.animado ? '🎞️ Animado (legenda palavra por palavra)' : (res.falhaAnimacao ? '⚠️ Animação falhou, saiu com telas paradas: ' + res.falhaAnimacao : ''),
      res.semFoto ? '🖼️ ' + res.semFoto + ' cena(s) sem foto (fundo da cor da editoria)' : '',
      res.cartoes ? '🔢 ' + res.cartoes + ' notícia(s) em cartão de texto e números (sem foto)' : '',
      res.cotaIA ? '🖼️ A cota de imagens de IA da Cloudflare acabou: só fotos de banco (a IA volta sozinha em algumas horas)' : '',
      res.checagem.problemas.length ? '⚠️ ' + res.checagem.problemas.join(' · ') : '✅ Checagem técnica: tudo certo',
      (res.checagem.avisos || []).length ? '🏭 Só aviso: ' + res.checagem.avisos.join(' · ') : '',
      (pauta.alertas || []).length ? '⚠️ Da pauta: ' + pauta.alertas.join(' · ') : '',
      pauta.vence_em ? '⏳ Publique até ' + ag.diaHoraBR(pauta.vence_em) : '',
      '', 'Para trocar uma foto, responda esta mensagem com termos em inglês: "cena 2: hospital corridor"'].filter(Boolean).join('\n');
    if (process.env.SO_TESTE === 'true') {
      // modo teste (workflow "Produzir vídeo" com "teste" marcado): manda o vídeo e NÃO muda a pauta nem os registros
      await c.telegramArquivo('sendVideo', { caption: ('🧪 TESTE — não muda a pauta, sem botões\n' + legenda).slice(0, 1000), supports_streaming: true,
        width: v.LARGURA, height: v.ALTURA, duration: Math.round(res.checagem.duracao) }, { video: res.mp4 });
      c.log('teste enviado: ' + res.checagem.duracao.toFixed(1) + ' s, ' + res.checagem.tamanho_mb + ' MB');
      return;
    }
    // agente revisor (config.yml → revisor): confere o vídeo no lugar do Igor
    const cfg = r.cfgDoFormato(c.lerConfig(), pauta);
    const rv = require('./revisor');
    const modoRev = rv.modo(cfg);
    let decisao = modoRev === 'desligado' ? null : rv.decidirVideo(pauta, res, cfg);   // 1º a checagem técnica (código)
    if (decisao && decisao.acao === 'aprovar') {
      // tecnicamente limpo: o revisor ASSISTE o vídeo (imagem e som) antes de decidir
      c.log('revisor: assistindo o vídeo');
      const visao = await rv.assistirVideo(cfg, pauta, res.mp4, res.segs);
      decisao = rv.decidirVideo(pauta, res, cfg, new Date(), visao);
      c.log('revisor do vídeo: ' + decisao.acao + (decisao.motivos.length ? ' — ' + decisao.motivos.join(' | ').slice(0, 300) : ''));
    }
    if (decisao && decisao.acao === 'refazer') {
      // problema: 1ª vez troca as imagens ruins; 2ª vez, imagem ainda ruim fica de fora (o vídeo com defeito nem é mandado)
      const trocadas = (decisao.trocas || []).map(x => require('./cliques').trocarImagem(pauta, 'cena ' + x.cena + ': ' + x.termos));
      for (const i of decisao.semImagem || []) if (pauta.roteiro.cenas[i - 1]) pauta.roteiro.cenas[i - 1].sem_imagem = true;
      if ((decisao.semImagem || []).length) trocadas.push('Na dúvida, fica de fora: notícia(s) ' + decisao.semImagem.join(', ') + ' sem imagem (fundo da editoria).');
      pauta.revisor_video = { refeitos: ((pauta.revisor_video && pauta.revisor_video.refeitos) || 0) + 1, motivos: decisao.motivos,
        trocas: decisao.trocas || [], sem_imagem: decisao.semImagem || [] };
      // acervo (07/12/2026): as outras imagens ficam; só as notícias reclamadas buscam imagem nova, sem repetir as recusadas
      const reclamadas = imagensReclamadas(pauta, decisao, res.imagensPorCena);
      pauta.imagens_refazer = [...new Set((pauta.imagens_refazer || []).concat(reclamadas.noticias))];
      pauta.imagens_recusadas = [...new Set((pauta.imagens_recusadas || []).concat(reclamadas.ids))];
      pauta.producao_pedida = new Date().toISOString();
      (pauta.historico = pauta.historico || []).push({ ts: pauta.producao_pedida, acao: 'revisor: refazer vídeo (' + decisao.motivos.join(' · ').slice(0, 150) + ')' });
      c.salvarJson(path.join(c.ARQ.pautas, pauta.id + '.json'), pauta);
      await c.telegram('🤖 Editor: o vídeo de ' + pauta.id + ' saiu com problema. Refazendo (' + pauta.revisor_video.refeitos + 'ª vez).\n' +
        decisao.motivos.map(m => '• ' + m).join('\n') + (trocadas.length ? '\n🖼️ ' + trocadas.join(' ') : ''));
      await c.dispararWorkflow('producao.yml', {});
      return;
    }
    const aprovaSozinho = modoRev === 'sozinho' && decisao.acao === 'aprovar';
    const notaRevisor = decisao ? '\n' + (decisao.acao === 'aprovar' && modoRev === 'sozinho'
      ? (pauta.reserva ? '🧯 Editor aprovou a reserva: fica guardada e só sai se um horário ficar vazio.' : '🤖 Editor aprovou o vídeo: agenda no horário da edição.') + ((decisao.avisos || []).length
        ? '\nℹ️ ' + decisao.avisos.join(' · ').slice(0, 300) : '') : rv.textoDecisao(decisao, modoRev)) : '';
    const msg = await c.videoNoTelegram({ caption: (notaRevisor.trim() + '\n' + legenda).trim().slice(0, 1000), supports_streaming: true,
      width: v.LARGURA, height: v.ALTURA, duration: Math.round(res.checagem.duracao),
      reply_markup: aprovaSozinho ? undefined : BOTOES_VIDEO(pauta.id) }, res.mp4, aprovaSozinho);

    pauta.status = 'com_video';
    pauta.video = {
      produzido_em: new Date().toISOString(), duracao: res.checagem.duracao, tamanho_mb: res.checagem.tamanho_mb,
      file_id: msg.video && msg.video.file_id, telegram_msg: msg.message_id, prompts: res.prompts,
      minutos_producao: Number(minutos), voz: res.voz, trilha: res.trilha || null, problemas: res.checagem.problemas, avisos_fabrica: res.checagem.avisos || [], consertos_fabrica: res.checagem.consertos || [], versao: (pauta.video ? pauta.video.versao : 0) + 1,
      imagens: res.imagensPorCena, creditos: res.creditos,   // de onde veio cada imagem; os créditos vão na legenda das redes
    };
    delete pauta.imagens_refazer;   // o pedido de imagem nova foi atendido
    if (msg.message_id) (pauta.mensagens = pauta.mensagens || []).push(msg.message_id);
    (pauta.historico = pauta.historico || []).push({ ts: new Date().toISOString(), acao: 'vídeo produzido' });
    c.salvarJson(path.join(c.ARQ.pautas, pauta.id + '.json'), pauta);
    c.acrescentarJsonl(c.ARQ.videos, registroDoVideo(pauta, res, minutos));
    // conta ao workflow onde está o arquivo, para ele guardar como artefato
    if (process.env.GITHUB_ENV) fs.appendFileSync(process.env.GITHUB_ENV, 'VIDEO_ID=' + pauta.id + '\nVIDEO_MP4=' + res.mp4 + '\nVIDEO_DIAS=' + (pauta.reserva ? 50 : 7) + '\n');
    // aprovado pelo revisor: o mesmo caminho do ✅ Aprovar vídeo; o agendamento fica com os cliques (lá estão as chaves da Meta e do Buffer)
    if (aprovaSozinho) {
      const k = require('./cliques');
      const ap = k.aplicarAcao(pauta, 'va', c.horaBR(), new Date().toISOString());
      if (ap.salvar) {
        pauta.revisor_agendar = new Date().toISOString();
        pauta.historico.push({ ts: pauta.revisor_agendar, acao: 'vídeo aprovado pelo agente revisor' });
        c.salvarJson(path.join(c.ARQ.pautas, pauta.id + '.json'), pauta);
        for (const reg of ap.registros || []) c.acrescentarJsonl(c.ARQ[reg.arquivo], reg.dados);
        // os cliques começam quando esta produção terminar de salvar (mesmo grupo "giro-dados")
        if (!(await c.dispararWorkflow('cliques.yml', {})))
          await c.telegram('⚠️ ' + pauta.id + ': vídeo aprovado pelo revisor, mas não consegui chamar o agendamento. ' +
            'Ele sai na próxima rodada de segurança dos cliques (até 3 h) — ou rode "Cliques do Telegram" na aba Actions.');
      } else await c.telegram('⚠️ ' + pauta.id + ': o revisor aprovou o vídeo, mas a pauta não aceitou (' + ap.aviso + '). Aprove você.', BOTOES_VIDEO(pauta.id));
    }
    c.log('pronto: ' + res.checagem.duracao.toFixed(1) + ' s, ' + res.checagem.tamanho_mb + ' MB, ' + fotosBanco.USO.fotos + ' fotos');
    // Ainda tem pauta esperando vídeo? Pede a próxima produção (ela começa quando esta terminar de salvar).
    // Um vídeo por execução: assim cada vídeo fica guardado como artefato com o próprio nome.
    const resto = filaDeProducao(lerPautas());
    if (resto.length) {
      c.log('ainda há ' + resto.length + ' na fila de produção: chamando a próxima');
      await c.dispararWorkflow('producao.yml', {});
    }
  } catch (e) {
    require('./cotas').producao(false, e);   // vigia de riscos (10/12): a Central conta as produções seguidas que falharam
    await c.avisarErro('produção do vídeo' + (pauta ? ' (' + pauta.id + ')' : ''), e);
    process.exit(1);
  }
}

module.exports = { registroDoVideo, planoDeFotos, SEGUNDOS_POR_FOTO, gruposDeBlocos, narrarEmPartes, montarFrases, montarBlocos, montarSegmentos, calcularZoom, produzir, precisaVideo, filaDeProducao, BOTOES_VIDEO,
  ordemImagens, contextoDaCena, imagemDaCena, creditosDasImagens, imagensReclamadas, ORDEM_PADRAO };

// roda só depois de exportar: assim um módulo que pede este de volta (require circular) já acha as funções
if (require.main === module) principal();
