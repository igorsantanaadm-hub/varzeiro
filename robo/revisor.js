// 🤖 Robô VARzeiro — AGENTE REVISOR, o EDITOR do canal (decisões do Igor em 30/11 e 01/12/2026)
// Faz o trabalho de editor sem depender do Igor: revisa a pauta, corrige, corta, aprova, confere o vídeo e agenda.
//   pauta: junta os alertas das travas (código) e da revisão (IA) + uma leitura final de editor (IA).
//          Com problema, pede a correção ao robô (até "revisor_tentativas" vezes). Ainda com problema:
//          NA DÚVIDA, FICA DE FORA — problema de forma (abertura fraca, português) não segura o giro;
//          problema de conteúdo no título/pergunta/descrição → o código troca por um texto seguro;
//          problema de conteúdo numa notícia → a notícia é cortada e o giro é reescrito sem ela;
//          sem notícias suficientes → o giro é descartado e o robô busca outro (o giro tem que sair).
//   vídeo: checagem técnica (código) + o revisor ASSISTE o vídeo (Gemini; reserva: Groq olha quadros).
//          1ª vez com problema: troca as imagens ruins e refaz. 2ª: imagem ainda ruim sai (fundo da editoria) e refaz.
//          Depois disso aprova, a não ser que o vídeo esteja quebrado (sem som, sem imagem).
//   agendamento: quem faz é o cliques.js (lá estão as chaves da Meta e do Buffer), no 📅 horário da edição.
// Modos (config.yml → revisor): "sozinho" faz tudo · "sombra" só diz o que faria, o Igor clica · "desligado" como antes.
// Quem guarda é o código: a IA só aponta problemas; quem decide é a regra abaixo (decidirPauta / decidirVideo).
const c = require('./comum');
const r = require('./regras');
const s = require('./servicos');
const P = require('./prompts');

const MODOS = ['sozinho', 'sombra', 'desligado'];
// sem a linha no config.yml (ou com valor errado), fica desligado: nunca aprova por engano
const modo = cfg => MODOS.includes(String((cfg || {}).revisor || '').trim()) ? String(cfg.revisor).trim() : 'desligado';

// a IA da revisão não respondeu (nem a reserva): valem as travas do código
const SEM_IA = /revisão automática não rodou|leitura final do revisor não rodou/i;
const NAO_ASSISTIU = /não conseguiu assistir/i;
// problema de CONTEÚDO (risco para o canal): esse não vai ao ar. O resto é forma (abertura fraca, português, duração).
const GRAVE = /palavra proibida|culpad|condena|crime|opini|adjetivo|sem fonte|engan|isca|toma(r)? lado|induz|partid|misturad|sensacional|medo|tom inadequado|piada|não aparece nas matérias|violência|promete na tela/i;
const CAMPOS = [['titulo', /t[íi]tulo/i], ['pergunta', /pergunta/i], ['descricao', /descri[çc][ãa]o/i]];
const tentativasMax = cfg => Number.isFinite(cfg.revisor_tentativas) ? cfg.revisor_tentativas : 2;
const vencido = (pauta, agora) => pauta.vence_em && new Date(agora).getTime() > Date.parse(pauta.vence_em);
const unicos = l => [...new Set(l)];

// ------------------------------------------------------------------ onde está o problema (puro, testável)
// Devolve as notícias (número n) e os campos de texto (titulo, pergunta, descricao) que um motivo aponta.
// Lê "notícia 2", "cena 3", "abertura" e, se o motivo cita um trecho entre aspas, procura o trecho no roteiro.
function localizar(motivo, roteiro) {
  const cenas = (roteiro && roteiro.cenas) || [];
  const noticias = new Set(), campos = new Set();
  const m = String(motivo || '');
  for (const x of m.matchAll(/not[íi]cia\s*(\d+)/gi)) if (cenas.some(k => k.noticia === Number(x[1]))) noticias.add(Number(x[1]));
  for (const x of m.matchAll(/cena\s*(\d+)/gi)) { const k = cenas[Number(x[1]) - 1]; if (k) noticias.add(k.noticia); }
  if (/abertura/i.test(m) && cenas[0]) noticias.add(cenas[0].noticia);   // a abertura é o fato da 1ª notícia
  const prefixo = m.replace(/^revisor:\s*/i, '').slice(0, 30);
  for (const [campo, re] of CAMPOS) if (re.test(prefixo)) campos.add(campo);
  // trecho citado entre aspas: procura em que parte do roteiro ele está
  const trecho = (m.match(/["“]([^"”]{3,})["”]/) || [])[1];
  if (trecho && !noticias.size && !campos.size) {
    const alvo = r.norm(trecho);
    cenas.forEach(k => { if (r.norm(k.fala + ' ' + k.tela).includes(alvo)) noticias.add(k.noticia); });
    if (cenas[0] && r.norm(roteiro.gancho_fala + ' ' + roteiro.gancho_tela).includes(alvo)) noticias.add(cenas[0].noticia);
    for (const [campo] of CAMPOS) if (r.norm(roteiro[campo] || '').includes(alvo)) campos.add(campo);
  }
  return { noticias: [...noticias], campos: [...campos] };
}

// ------------------------------------------------------------------ decisão da pauta (pura, testável)
// tentativas = quantas correções o revisor já pediu nesta pauta.
// Devolve { acao, motivos, ... }:
//   aprovar (avisos = o que ficou e não segura o giro) · ajustar (instrucao) · texto_seguro (campos) ·
//   cortar (noticias) · descartar (busca outro giro) · chamar (só no modo sombra)
function decidirPauta(pauta, tentativas, cfg, agora = new Date()) {
  if (vencido(pauta, agora)) return { acao: 'descartar', motivos: ['o giro já venceu (notícia velha)'] };
  const todos = unicos((pauta.alertas || []).concat((pauta.revisor && pauta.revisor.problemas) || []));
  const semIA = todos.filter(m => SEM_IA.test(m));
  const motivos = todos.filter(m => !SEM_IA.test(m));
  if (!motivos.length) return { acao: 'aprovar', motivos: [], avisos: semIA.length ? semIA.concat(['aprovado com as travas do código (a IA da revisão não respondeu)']) : [] };
  if (modo(cfg) !== 'sozinho') return { acao: 'chamar', motivos: todos };   // sombra: quem decide é o Igor
  if (tentativas < tentativasMax(cfg)) return { acao: 'ajustar', motivos,
    instrucao: 'O revisor do canal achou estes problemas. Corrija TODOS, mudando só o texto (os fatos e as fontes não mudam):\n' +
      motivos.map(m => '- ' + m).join('\n') };
  // esgotou as correções: na dúvida, fica de fora
  const graves = motivos.filter(m => GRAVE.test(m));
  const leves = motivos.filter(m => !GRAVE.test(m));
  if (!graves.length) return { acao: 'aprovar', motivos: [], avisos: leves.map(m => 'ficou assim (forma, não conteúdo): ' + m) };
  const onde = graves.map(m => localizar(m, pauta.roteiro));
  const feitos = pauta.texto_seguro || [];
  const campos = unicos([].concat(...onde.map(o => o.campos))).filter(x => !feitos.includes(x));
  if (campos.length) return { acao: 'texto_seguro', campos, motivos: graves };
  const cortar = unicos([].concat(...onde.map(o => o.noticias)));
  if (cortar.length && (pauta.cortes || 0) < 2) return { acao: 'cortar', noticias: cortar, motivos: graves };
  // não dá para saber onde está o problema: descarta e busca outro giro. Na 3ª tentativa da edição, vai com o que tem.
  if ((pauta.descartes_edicao || 0) >= 2) return { acao: 'aprovar', motivos: [],
    avisos: graves.concat(['3ª tentativa desta edição: o giro tem que sair, foi com o que tinha']) };
  return { acao: 'descartar', motivos: graves };
}

// O revisor quebrou no meio (IA fora do ar): decide só pelos alertas que o código já tem (puro, testável)
function decidirSemRevisor(pauta, cfg) {
  if (modo(cfg) !== 'sozinho') return { acao: 'chamar', motivos: ['o revisor não terminou: confira você'] };
  const graves = (pauta.alertas || []).filter(m => !SEM_IA.test(m) && GRAVE.test(m));
  if (!graves.length) return { acao: 'aprovar', motivos: [], avisos: ['o revisor não terminou (IA fora do ar): aprovado com as travas do código'] };
  if ((pauta.descartes_edicao || 0) >= 2) return { acao: 'aprovar', motivos: [], avisos: graves.concat(['3ª tentativa desta edição: foi com o que tinha']) };
  return { acao: 'descartar', motivos: graves.concat(['o revisor não terminou para corrigir']) };
}

// ------------------------------------------------------------------ correções feitas pelo código (puras, testáveis)
// Título, pergunta ou descrição com problema de conteúdo: troca por um texto que só repete os fatos checados.
function aplicarTextoSeguro(pauta, campos) {
  const k = pauta.roteiro;
  const primeira = String(((k.cenas || [])[0] || {}).tela || '').replace(/\*/g, '').trim();
  for (const campo of campos) {
    if (campo === 'titulo') k.titulo = r.nomeDoCanal({ titulo: (k.serie || 'VARzeiro') + (primeira ? ': ' + primeira : '') }).titulo;
    if (campo === 'pergunta') k.pergunta = 'Qual dessas notícias mais mexe com você?';
    if (campo === 'descricao') k.descricao = (pauta.noticias || []).map(n => '• ' + n.checagem.fato_central).join('\n');
  }
  pauta.texto_seguro = unicos((pauta.texto_seguro || []).concat(campos));
  (pauta.historico = pauta.historico || []).push({ ts: new Date().toISOString(), acao: 'revisor: texto seguro em ' + campos.join(', ') });
}

// Tira notícias do giro (e da reserva). Devolve quantas notícias sobraram para montar o giro.
function cortarNoticias(pauta, numeros, motivos) {
  const sai = n => numeros.includes(n.n);
  const cortadas = (pauta.noticias || []).filter(sai).concat((pauta.noticias_fora || []).filter(sai));
  pauta.cortadas = (pauta.cortadas || []).concat(cortadas.map(n => ({ n: n.n, assunto: n.assunto, manchete: n.manchete, link: n.link,
    veiculo: n.veiculo, editoria: n.editoria, encomenda: n.encomenda, motivos })));   // encomenda: pedido do Igor que foi cortado
  pauta.noticias = (pauta.noticias || []).filter(n => !sai(n));
  pauta.noticias_fora = (pauta.noticias_fora || []).filter(n => !sai(n));
  pauta.cortes = (pauta.cortes || 0) + 1;
  (pauta.historico = pauta.historico || []).push({ ts: new Date().toISOString(), acao: 'revisor: cortou ' + cortadas.map(n => n.assunto).join(' · ') });
  return pauta.noticias.length + pauta.noticias_fora.length;
}

// ------------------------------------------------------------------ decisão do vídeo (pura, testável)
// res = resultado da produção ({ checagem: { problemas, duracao }, falhaAnimacao, semFoto })
// Quais partes do vídeo (1 = 1ª notícia) têm imagem reclamada: as trocas pedidas + os motivos que falam de imagem,
// foto, rosto ou cena chocante (a abertura conta como a 1ª notícia). Puro, testável.
function cenasComImagemRuim(roteiro, motivos, posicoes = []) {
  const k = roteiro || {};
  return unicos(posicoes.concat(...(motivos || []).filter(m => /imagem|foto|rosto|chocante|v[íi]deo de fundo/i.test(m)).map(m => localizar(m, k).noticias
    .map(n => (k.cenas || []).findIndex(x => x.noticia === n) + 1).filter(i => i > 0))));
}

// visao = o que o revisor viu assistindo ({ problemas, trocas, avisos }); null = não assistiu (só no teste sem internet)
// Devolve { acao, motivos, ... }: aprovar (avisos) · refazer (trocas | semImagem) · falhou (vídeo quebrado) · descartar · chamar (sombra)
function decidirVideo(pauta, res, cfg, agora = new Date(), visao = null) {
  if (vencido(pauta, agora)) return { acao: 'descartar', motivos: ['o giro já venceu (notícia velha)'] };
  const tecnicos = ((res.checagem && res.checagem.problemas) || []).slice()
    .concat(require('fabrica/robos/conserto').motivosParaRefazer(res.checagem, (pauta.revisor_video && pauta.revisor_video.refeitos) || 0));
  if (res.falhaAnimacao) tecnicos.push('a animação falhou e o vídeo saiu com telas paradas');
  const vistos = ((visao && visao.problemas) || []).filter(m => !NAO_ASSISTIU.test(m));
  const avisos = ((visao && visao.avisos) || []).concat(((visao && visao.problemas) || []).filter(m => NAO_ASSISTIU.test(m)));
  const motivos = tecnicos.concat(vistos);
  if (!motivos.length) return { acao: 'aprovar', motivos: [], avisos };
  if (modo(cfg) !== 'sozinho') return { acao: 'chamar', motivos };
  const refeitos = (pauta.revisor_video && pauta.revisor_video.refeitos) || 0;
  if (pauta.categoria === 'placar' || pauta.categoria === 'tatica') {   // tática: o desenho também é do código, não há imagem para trocar
    // placar: o cartão é texto feito dos dados da ESPN (já conferidos). Refaz 1 vez se algo saiu errado na tela/som; depois vai.
    if (refeitos === 0) return { acao: 'refazer', motivos, trocas: [] };
    const quebrado = ((res.checagem && res.checagem.problemas) || []).filter(m => /sem áudio|sem imagem|tamanho/i.test(m));
    if (quebrado.length) return { acao: 'falhou', motivos: quebrado };
    return { acao: 'aprovar', motivos: [], avisos: avisos.concat(motivos.map(m => 'ficou assim: ' + m)) };
  }
  // cena em CARTÃO (sem foto de propósito, 07/12/2026, do Giro 60) não tem imagem para trocar
  const cartao = i => !!require('./visual').cartaoDaCena(cfg, ((pauta.roteiro || {}).cenas || [])[i - 1]);
  const trocas = ((visao && visao.trocas) || []).filter(x => !cartao(x.cena));
  if (refeitos === 0) return { acao: 'refazer', motivos, trocas };
  // 2ª vez: na dúvida, a imagem fica de fora (a cena usa a foto genérica da editoria)
  const k = pauta.roteiro || {};
  const ruins = cenasComImagemRuim(k, vistos, trocas.map(x => x.cena))
    .filter(i => !((k.cenas || [])[i - 1] || {}).sem_imagem && !cartao(i));
  if (refeitos === 1 && ruins.length) return { acao: 'refazer', motivos, semImagem: ruins };
  // vídeo quebrado não vai ao ar; o resto vai (o que ficou vai nos avisos)
  const quebrado = ((res.checagem && res.checagem.problemas) || []).filter(m => /sem áudio|sem imagem|tamanho/i.test(m));
  if (quebrado.length) return { acao: 'falhou', motivos: quebrado };
  return { acao: 'aprovar', motivos: [], avisos: avisos.concat(motivos.map(m => 'ficou assim: ' + m)) };
}

// Em que segundo começa cada parte do vídeo (puro, testável): ajuda a IA a saber de qual notícia é cada imagem
function linhaDoTempo(segs, roteiro) {
  const partes = [];
  let t = 0;
  for (const s of segs || []) {
    // a abertura mostra a imagem da 1ª notícia do vídeo (07/12/2026: antes dizia o número da lista, ex. "notícia 4")
    const rotulo = s.tipo === 'gancho' ? 'ABERTURA (mesma imagem da NOTÍCIA 1)'
      : s.tipo === 'fechamento' ? 'FECHAMENTO' : 'NOTÍCIA ' + (s.cena + 1);
    const ultima = partes[partes.length - 1];
    if (ultima && ultima.rotulo === rotulo) ultima.fim = t + s.duracao;
    else partes.push({ rotulo, inicio: t, fim: t + s.duracao });
    t += s.duracao;
  }
  return partes.map(p => p.rotulo + ': ' + p.inicio.toFixed(0) + 's a ' + p.fim.toFixed(0) + 's');
}

// Começo e fim (em segundos) da parte de cada notícia no vídeo (puro, testável)
function faixasDasCenas(segs) {
  const faixa = new Map();
  let t = 0;
  for (const s of segs || []) {
    if (s.tipo === 'cena') { const f = faixa.get(s.cena) || { ini: t, fim: t }; f.fim = t + s.duracao; faixa.set(s.cena, f); }
    t += s.duracao;
  }
  return faixa;
}

// Numeração ÚNICA para o revisor do vídeo (correção de 07/12/2026, "abertura usa imagem da notícia errada"):
// NOTÍCIA 1 = 1ª parte do vídeo, na ordem do roteiro. Antes os FATOS vinham com o número da lista da pauta (a 1ª do
// vídeo podia ser a "NOTÍCIA 4"), o roteiro com a posição e a abertura dizia "imagem da notícia 4". O revisor via
// "notícia 4" na abertura, achava que devia ser a 1 e mandava refazer (G261202-1, G261204-1, G261205-1); na 2ª vez,
// o editor tirava a imagem CERTA da 1ª notícia. Puro, testável.
function fatosPorPosicao(pauta) {
  const k = pauta.roteiro || {};
  return (k.cenas || []).map((x, i) => {
    const n = (pauta.noticias || []).find(y => y.n === x.noticia);
    return n && Object.assign({}, n, { n: i + 1 });
  }).filter(Boolean);
}
// O que o revisor do vídeo escreve com "notícia N" (posição) vira "cena N", que localizar() entende como posição.
const comoCena = texto => String(texto).replace(/not[íi]cia\s*(\d+)/gi, 'cena $1');

// ------------------------------------------------------------------ o revisor ASSISTE o vídeo (IA)
// Sobe o MP4 para o Gemini (grátis, mesma chave), pede a opinião de editor e apaga o arquivo.
// Falhou? Reserva: o Groq olha 3 quadros de cada notícia (sem som). Nada funcionou? Devolve um aviso "não conseguiu assistir".
async function assistirVideo(cfg, pauta, mp4, segs) {
  const { blocoNoticias } = require('./pautas');
  const k = pauta.roteiro || {};
  const pedido = ['FATOS CHECADOS (na ordem do vídeo):', blocoNoticias(fatosPorPosicao(pauta)), '', 'ROTEIRO:',
    'ABERTURA: "' + k.gancho_fala + '" | tela "' + k.gancho_tela + '"']
    .concat((k.cenas || []).map((x, i) => 'NOTÍCIA ' + (i + 1) + ': "' + x.fala + '" | tela "' + x.tela + '"' + (x.destaque ? ' | destaque "' + x.destaque + '"' : '')))
    .concat(['', require('./estilos').avisoAoRevisor(pauta.estilo), 'LINHA DO TEMPO:'], linhaDoTempo(segs, k)).join('\n');
  const schema = { type: 'OBJECT', properties: {
    problemas: { type: 'ARRAY', items: { type: 'STRING' } },
    trocar_imagem: { type: 'ARRAY', items: { type: 'OBJECT', properties: { noticia: { type: 'INTEGER' }, termos: { type: 'STRING' } }, required: ['noticia', 'termos'] } },
  }, required: ['problemas', 'trocar_imagem'] };
  let arquivo = null;
  try {
    arquivo = await s.enviarArquivo(mp4, 'video/mp4', pauta.id + '.mp4');
    const v = await s.gemini(cfg, P.REVISOR_VIDEO + (pauta.categoria === 'tatica' ? P.TATICA_VIDEO : ''), pedido, schema, 0, 'Revisor do vídeo', [arquivo]);
    const total = (k.cenas || []).length;
    return { problemas: (v.problemas || []).map(p => 'no vídeo: ' + comoCena(String(p).slice(0, 200))), avisos: [],
      trocas: (v.trocar_imagem || []).filter(x => x.noticia >= 1 && x.noticia <= total && String(x.termos || '').trim())
        .map(x => ({ cena: x.noticia, termos: String(x.termos).trim().slice(0, 120) })) };
  } catch (e) {
    const erro = e.message.slice(0, 120);
    if (s.groqPronto(cfg) && cfg.groq_modelo_visao) {
      c.log('revisor: o Gemini não assistiu (' + erro + '); o Groq vai olhar quadros do vídeo');
      try { return await olharQuadros(cfg, pauta, mp4, segs); }
      catch (e2) { return { problemas: [], trocas: [], avisos: ['o revisor não conseguiu assistir o vídeo (Gemini: ' + erro + ' · Groq: ' + e2.message.slice(0, 100) + ')'] }; }
    }
    return { problemas: [], trocas: [], avisos: ['o revisor não conseguiu assistir o vídeo (' + erro + ')'] };
  } finally { if (arquivo) await s.apagarArquivo(arquivo); }
}

// Reserva do "assistir": tira 3 quadros de cada notícia (FFmpeg) e pergunta ao Groq se a imagem combina com a notícia.
// Não ouve o som: a sincronia da legenda e a voz ficam só com a checagem técnica.
async function olharQuadros(cfg, pauta, mp4, segs) {
  const fs = require('fs'), os = require('os'), path = require('path');
  const { execFileSync } = require('child_process');
  const { blocoNoticias } = require('./pautas');
  const k = pauta.roteiro || {};
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'quadros-'));
  const faixas = faixasDasCenas(segs);
  const schema = { type: 'OBJECT', properties: { problemas: { type: 'ARRAY', items: { type: 'STRING' } },
    imagem_combina: { type: 'BOOLEAN' }, termos: { type: 'STRING' } }, required: ['problemas', 'imagem_combina', 'termos'] };
  const problemas = [], trocas = [];
  let olhadas = 0;
  for (const [i, cena] of (k.cenas || []).entries()) {
    const f = faixas.get(i);
    const noticia = (pauta.noticias || []).find(n => n.n === cena.noticia);
    if (!f || !noticia) continue;
    const quadros = [0.2, 0.5, 0.85].map((p, j) => {
      const arq = path.join(pasta, 'q' + i + '-' + j + '.jpg');
      execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', (f.ini + (f.fim - f.ini) * p).toFixed(2), '-i', mp4, '-frames:v', '1', '-vf', 'scale=540:-2', '-q:v', '4', arq]);
      return arq;
    });
    const pedido = 'FATOS CHECADOS:\n' + blocoNoticias([noticia]) + '\n\nNARRAÇÃO DESTA PARTE: "' + cena.fala + '"\nTEXTO DA TELA: "' + cena.tela + '"' +
      (cena.destaque ? '\nDESTAQUE: "' + cena.destaque + '"' : '') + '\n\nAs 3 imagens são quadros desta parte do vídeo, em ordem.';
    const v = await s.groq(cfg, P.REVISOR_QUADROS + (pauta.categoria === 'tatica' ? P.TATICA_VIDEO : ''), require('./estilos').avisoAoRevisor(pauta.estilo) + '\n' + pedido, schema, 'Revisor (quadros da notícia ' + (i + 1) + ')', quadros);
    olhadas++;
    for (const p of v.problemas || []) problemas.push('no vídeo (cena ' + (i + 1) + '): ' + String(p).slice(0, 200));
    if (v.imagem_combina === false) trocas.push({ cena: i + 1, termos: String(v.termos || cena.imagem_prompt || '').trim().slice(0, 120) });
  }
  if (!olhadas) throw new Error('não deu para tirar quadros do vídeo');
  return { problemas, trocas, avisos: ['o Gemini não assistiu; o Groq olhou 3 quadros de cada notícia (sem ouvir o som)'] };
}

// ------------------------------------------------------------------ leitura final de editor (IA)
// O que o Igor olhava e as travas não pegam: título enganoso, tom, sensacionalismo, abertura fraca, português.
async function leituraFinal(cfg, pauta) {
  const { blocoNoticias } = require('./pautas');
  const k = pauta.roteiro || {};
  const texto = ['ABERTURA: "' + k.gancho_fala + '" | tela "' + k.gancho_tela + '"']
    .concat((k.cenas || []).map((x, i) => 'CENA ' + (i + 1) + ' (notícia ' + x.noticia + '): "' + x.fala + '" | tela "' + x.tela + '"'))
    .concat(['TÍTULO: ' + k.titulo, 'PERGUNTA: ' + k.pergunta, 'DESCRIÇÃO: ' + (k.descricao || '')]).join('\n');
  const schema = { type: 'OBJECT', properties: { problemas: { type: 'ARRAY', items: { type: 'STRING' } } }, required: ['problemas'] };
  try {
    const v = await s.gemini(cfg, P.REVISOR_FINAL, 'FATOS CHECADOS:\n' + blocoNoticias(pauta.noticias) + '\n\nROTEIRO:\n' + texto, schema, 0, 'Revisor');
    return (v.problemas || []).map(p => 'revisor: ' + String(p).slice(0, 200));
  } catch (e) {
    return ['leitura final do revisor não rodou (' + e.message.slice(0, 80) + ')'];
  }
}

// Depois de uma correção feita pelo código, confere de novo (travas + revisão da IA)
async function reconferir(cfg, pauta) {
  const { revisar } = require('./pautas');
  pauta.alertas = r.travas(pauta.roteiro, pauta.noticias, cfg).concat(await revisar(cfg, pauta.roteiro, pauta.noticias));
}

// ------------------------------------------------------------------ redator final (29/12/2026, robo/redator.js)
// Última leitura do texto já aprovado: conserta português e frase sem sentido, trecho por trecho. Achou algo que contradiz os
// fatos? Volta para o editor como problema grave: na 1ª vez pede correção; depois valem as regras de sempre (corta ou descarta).
async function redatorFinal(cfg, pauta, d, vez) {
  const rd = require('./redator');
  if (d.acao !== 'aprovar' || modo(cfg) !== 'sozinho' || vez > 3 || !rd.ligado(cfg)) return null;
  const x = await rd.passar(pauta.roteiro, { cfg, log: c.log, fatos: require('./pautas').blocoNoticias(pauta.noticias || []), pistas: d.avisos,
    travas: k => r.travas(k, pauta.noticias || [], cfg), ia: (sistema, pedido, esquema) => s.gemini(cfg, sistema, pedido, esquema, 0, 'Redator final') });
  pauta.redator = Object.assign(rd.registro(x), { vez });
  if (x.feitas.length) {
    pauta.duracao_estimada = r.estimarDuracao(pauta.roteiro);
    (pauta.historico = pauta.historico || []).push({ ts: pauta.redator.em, acao: 'redator final: ' + x.feitas.length + ' correção(ões)' });
  }
  return x;
}

// ------------------------------------------------------------------ o agente da pauta
// Revisa, corrige, corta e decide. Grava tudo em pauta.revisor (fica no histórico do giro).
async function revisarPauta(cfg, pauta) {
  cfg = r.cfgDoFormato(cfg, pauta);   // vídeo do estoque: 1 tema, duração própria
  const { refazerRoteiro } = require('./pautas');
  let tentativas = 0, leituras = 0;   // leituras = do redator final
  const passos = [];
  const fim = d => {
    Object.assign(pauta.revisor, { decisao: d.acao, motivos: d.motivos, avisos: d.avisos || [], tentativas, passos, em: new Date().toISOString() });
    (pauta.historico = pauta.historico || []).push({ ts: pauta.revisor.em, acao: 'revisor: ' + d.acao + (tentativas ? ' depois de ' + tentativas + ' correção(ões)' : '') });
    c.log('revisor: ' + passos.join(' → '));
    return d;
  };
  for (let volta = 0; volta < 12; volta++) {
    pauta.revisor = { modo: modo(cfg), problemas: await leituraFinal(cfg, pauta) };
    let d = decidirPauta(pauta, tentativas, cfg);
    const rd = await redatorFinal(cfg, pauta, d, leituras + 1);
    if (rd) leituras++;   // só conta quando ele leu de verdade
    if (rd && rd.graves.length) {   // 1ª vez: dá uma chance de corrigir, mesmo que o editor já tenha gasto as dele
      pauta.revisor.problemas = rd.graves;
      d = decidirPauta(pauta, leituras === 1 ? Math.max(0, tentativasMax(cfg) - 1) : tentativasMax(cfg), cfg);
    }
    if (d.acao === 'aprovar' && rd && rd.avisos.length) d.avisos = (d.avisos || []).concat(rd.avisos);
    passos.push(d.acao + (d.motivos.length ? ' (' + d.motivos.length + ' problema' + (d.motivos.length > 1 ? 's' : '') + ')' : ''));
    if (d.acao === 'ajustar') {
      tentativas++;
      c.log('revisor: corrigindo (' + tentativas + '): ' + d.motivos.join(' | ').slice(0, 300));
      await refazerRoteiro(cfg, pauta, d.instrucao);   // reescreve e roda de novo as travas e a revisão
      continue;
    }
    if (d.acao === 'texto_seguro') {
      c.log('revisor: texto seguro em ' + d.campos.join(', '));
      aplicarTextoSeguro(pauta, d.campos);
      await reconferir(cfg, pauta);
      continue;
    }
    if (d.acao === 'cortar') {
      const sobram = cortarNoticias(pauta, d.noticias, d.motivos);
      c.log('revisor: cortou a(s) notícia(s) ' + d.noticias.join(', ') + '; sobram ' + sobram);
      if (sobram < (cfg.noticias_minimo || 3)) {
        d = { acao: 'descartar', motivos: d.motivos.concat(['depois do corte sobraram só ' + sobram + ' notícia(s)']) };
        passos.push('descartar');
        return fim(d);
      }
      await refazerRoteiro(cfg, pauta, 'Algumas notícias foram CORTADAS pelo editor e não existem mais. Monte o giro só com as notícias da lista, ' +
        'com abertura nova sobre o fato mais forte delas.');
      tentativas = Math.max(0, tentativasMax(cfg) - 1);   // ainda dá 1 correção depois do corte
      continue;
    }
    return fim(d);
  }
  return fim({ acao: 'descartar', motivos: ['o revisor deu voltas demais sem fechar o giro'] });
}

// ------------------------------------------------------------------ edições de placar (07/12/2026)
// O roteiro do placar é escrito pelo código a partir dos dados da ESPN (robo/placar.js). O editor é o mesmo, com outra régua:
//   1. o CÓDIGO confere cada placar (cartão, fala e abertura) contra os dados da ESPN — é isso que segura o vídeo;
//   2. travas de sempre (palavra proibida, duração) e a leitura final da IA (tom, português) viram avisos ou cortes.
// Placar que não bate: 1ª vez remonta o roteiro dos dados; se ainda não bater, a competição sai (na dúvida, fica de fora).
// Sem competição sobrando: descarta (não há "outro placar" para buscar).
// problemasCodigo = conferência dos placares + travas graves; ia = problemas da leitura final (puro, testável)
function decidirPlacar(pauta, problemasCodigo, ia, tentativas, cfg, agora = new Date()) {
  if (vencido(pauta, agora)) return { acao: 'descartar', motivos: ['o placar já venceu (validade da edição)'] };
  const iaUteis = (ia || []).filter(m => !SEM_IA.test(m));
  if (!problemasCodigo.length) return { acao: 'aprovar', motivos: [],
    avisos: (pauta.alertas || []).filter(m => !GRAVE.test(m)).concat(iaUteis.map(m => 'a IA comentou (os placares conferem com a ESPN): ' + m)) };
  if (modo(cfg) !== 'sozinho') return { acao: 'chamar', motivos: problemasCodigo };
  if (tentativas < 1) return { acao: 'refazer', motivos: problemasCodigo };
  const cortar = unicos([].concat(...problemasCodigo.map(m => localizar(m, pauta.roteiro).noticias)));
  const sobram = ((pauta.roteiro && pauta.roteiro.cenas) || []).filter(x => !cortar.includes(x.noticia)).length;
  if (cortar.length && sobram) return { acao: 'cortar', noticias: cortar, motivos: problemasCodigo };
  return { acao: 'descartar', motivos: problemasCodigo };
}

async function revisarPlacar(cfg, pauta) {
  const pl = require('./placar');
  const ligas = (cfg.placar && cfg.placar.ligas) || [];
  const regua = pl.cfgDoPlacar(cfg, pauta);
  let tentativas = 0, ia = null;
  const passos = [];
  for (let volta = 0; volta < 6; volta++) {
    pauta.alertas = r.travas(pauta.roteiro, pauta.noticias, regua);
    const graves = pauta.alertas.filter(m => GRAVE.test(m)).map(m => /cena\s*\d+|not[íi]cia\s*\d+/i.test(m) ? m : 'abertura: ' + m);
    const conf = pl.conferirPlacares(pauta.roteiro, pauta.placar.jogos, ligas);
    if (ia === null) ia = await leituraFinal(cfg, pauta);   // a IA lê uma vez só (o texto vem do código, não muda de tom)
    pauta.revisor = { modo: modo(cfg), problemas: ia, conferencia: conf };
    const d = decidirPlacar(pauta, conf.concat(graves), ia, tentativas, cfg);
    passos.push(d.acao + (d.motivos.length ? ' (' + d.motivos.length + ')' : ''));
    if (d.acao === 'refazer') {
      tentativas++;
      pauta.roteiro = pl.montarRoteiro(pauta.edicao.tipo, pl.montarBlocos(pauta.placar.jogos, ligas, 9999).blocos, pauta.placar.dia, { incompleto: pauta.placar.incompleto, ligas });
      (pauta.historico = pauta.historico || []).push({ ts: new Date().toISOString(), acao: 'revisor: roteiro do placar remontado dos dados' });
      continue;
    }
    if (d.acao === 'cortar') {
      const sai = new Set(d.noticias);
      const ficam = blocosDaPauta(pauta).filter((b, i) => !sai.has(i + 1));
      pauta.cortadas = (pauta.cortadas || []).concat((pauta.noticias || []).filter(n => sai.has(n.n)).map(n => ({ n: n.n, assunto: n.assunto, motivos: d.motivos })));
      pauta.placar.jogos = [].concat(...ficam.map(b => b.jogos));
      pauta.roteiro = pl.montarRoteiro(pauta.edicao.tipo, ficam, pauta.placar.dia, { incompleto: pauta.placar.incompleto, ligas });
      pauta.noticias = pl.noticiasDoPlacar(ficam, pauta.placar.dia, pauta.placar.fonte === 'noticias' ? [].concat(...(pauta.noticias || []).map(n => n.fontes)) : null);
      pauta.duracao_estimada = r.estimarDuracao(pauta.roteiro);
      (pauta.historico = pauta.historico || []).push({ ts: new Date().toISOString(), acao: 'revisor: cortou ' + d.noticias.join(', ') });
      continue;
    }
    Object.assign(pauta.revisor, { decisao: d.acao, motivos: d.motivos, avisos: d.avisos || [], tentativas, passos, em: new Date().toISOString() });
    (pauta.historico = pauta.historico || []).push({ ts: pauta.revisor.em, acao: 'revisor (placar): ' + d.acao });
    c.log('revisor do placar: ' + passos.join(' → '));
    return d;
  }
  return { acao: 'descartar', motivos: ['o revisor deu voltas demais sem fechar o placar'] };
}
// Os blocos (competição + jogos) do jeito que estão no roteiro agora, com os placares OFICIAIS guardados na pauta
function blocosDaPauta(pauta) {
  const porId = new Map((pauta.placar.jogos || []).map(j => [j.id, j]));
  return ((pauta.roteiro && pauta.roteiro.cenas) || []).filter(x => x.placar).map(x => ({ liga: x.placar.liga, competicao: x.placar.competicao,
    jogos: x.placar.jogos.map(j => porId.get(j.id)).filter(Boolean) })).filter(b => b.jogos.length);
}

// texto curto para o Telegram
function textoDecisao(d, m) {
  const lista = l => (l || []).map(x => '• ' + x).join('\n');
  if (m === 'sombra') return '🤖 Revisor (modo sombra, você decide): ' + (d.acao === 'aprovar' ? 'eu APROVARIA.' : 'eu faria "' + d.acao + '":\n' + lista(d.motivos));
  if (d.acao === 'aprovar') return '🤖 Editor aprovou.' + ((d.avisos || []).length ? '\nℹ️ Para você saber:\n' + lista(d.avisos) : '');
  if (d.acao === 'descartar') return '🤖 Editor descartou este giro (na dúvida, fica de fora):\n' + lista(d.motivos);
  if (d.acao === 'falhou') return '⚠️ Editor: o vídeo saiu quebrado e não vai ao ar:\n' + lista(d.motivos);
  return '🤖 Editor: ' + d.acao + '\n' + lista(d.motivos);
}

module.exports = { MODOS, modo, GRAVE, localizar, decidirPauta, decidirSemRevisor, aplicarTextoSeguro, cortarNoticias, decidirVideo,
  linhaDoTempo, faixasDasCenas, fatosPorPosicao, comoCena, cenasComImagemRuim, assistirVideo, olharQuadros, leituraFinal, redatorFinal, revisarPauta, textoDecisao, decidirPlacar, revisarPlacar, blocosDaPauta };
