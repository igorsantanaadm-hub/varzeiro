// 🗂️ Acervo APROVADO por tema e memória das imagens (28/12/2026). [motor] Igual no Varzeiro.
// Por quê: a busca livre trouxe Casa Branca para medida provisória do Brasil e estetoscópio para temperatura do mar, e no
// Varzeiro os mesmos 3 vídeos de fundo saíram 3 vezes cada numa semana. Aqui ficam três coisas:
//   1. acervo por tema: fotos escolhidas a olho (Congresso, Banco Central, hospital, estádio...), em assets/temas.json,
//      com link, crédito e licença. O tema sai das PALAVRAS da notícia (código, não IA) e notícia de outro país não usa
//      foto de prédio do Brasil. O arquivo da foto não fica no repositório: é baixado na hora.
//   2. descanso: imagem usada nos últimos X dias (config.yml → descanso_imagens_dias) não volta antes disso.
//   3. recusadas: imagem que o editor (ou o Igor) mandou tirar não volta em vídeo nenhum. Sai das próprias pautas
//      (imagens_recusadas), então vale também para tudo o que já foi recusado antes.
const fs = require('fs');
const path = require('path');
const c = require('./comum');

const ARQUIVO = path.join(c.RAIZ, 'assets', 'temas.json');
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const lerTemas = () => c.lerJson(ARQUIVO, []) || [];

// Outro país na notícia: prédio público do Brasil enganaria (o Congresso de lá não é o nosso). Puro, testável.
const FORA = /\b(eua|estados unidos|trump|casa branca|washington|argentina|milei|venezuela|cuba|china|russia|ucrania|israel|gaza|iran|franca|alemanha|reino unido|inglaterra|portugal|espanha|italia|mexico|chile|colombia|peru|japao|india|uniao europeia|onu|otan)\b/;

// Temas que combinam com a cena, do mais específico para o mais geral (a ordem do arquivo). Puro, testável.
function temasDaCena(cena, noticia, temas = lerTemas()) {
  const n = noticia || {}, x = cena || {};
  const texto = norm([x.tela, x.destaque, x.contexto, x.fala, n.manchete, n.assunto].join(' ')).replace(/\*/g, '');
  const fora = norm(x.editoria || n.editoria) === 'mundo' || FORA.test(texto);
  return temas.filter(t => !(t.so_brasil && fora) && (t.palavras || []).some(p => new RegExp('(^|[^a-z0-9])' + norm(p).replace(/[$.*+?()[\]{}|^\\]/g, '\\$&') + '([^a-z0-9]|$)').test(texto)));
}

// Dia em que cada imagem saiu pela última vez e o conjunto das que não podem voltar agora. Puro, testável.
// Foto da própria matéria (agencia:) não descansa: ela é daquela notícia.
function memoria(pautas, dias, menosEsta, agora = Date.now()) {
  const ultima = new Map(), recusas = new Map();
  for (const p of pautas || []) {
    if (!p) continue;
    if (p.id !== menosEsta) for (const id of new Set(p.imagens_recusadas || [])) recusas.set(id, (recusas.get(id) || 0) + 1);
    const quando = Date.parse((p.video || {}).produzido_em);
    if (p.id === menosEsta || !Number.isFinite(quando)) continue;
    for (const f of [].concat(...((p.video || {}).imagens || []))) if (f && f.id) ultima.set(f.id, Math.max(ultima.get(f.id) || 0, quando));
  }
  // foto do acervo foi escolhida a olho: uma recusa pode ser só daquela notícia; duas tiram de vez
  const recusadas = new Set([...recusas].filter(([id, n]) => n >= (id.startsWith('tema:') ? 2 : 1)).map(([id]) => id));
  const descansando = new Set([...ultima].filter(([id, t]) => !id.startsWith('agencia:') && agora - t < dias * 86400000).map(([id]) => id));
  return { recusadas, descansando, ultima };
}

// As fotos do acervo que servem para a cena, as que estão há mais tempo sem sair primeiro. Puro, testável.
function candidatas(cena, noticia, evitar = new Set(), ultima = new Map(), temas = lerTemas()) {
  const lista = [];
  for (const t of temasDaCena(cena, noticia, temas)) {
    lista.push(...(t.imagens || []).map(i => Object.assign({ tema: t.tema }, i, { id: 'tema:' + i.id })).filter(i => !evitar.has(i.id))
      .sort((a, b) => (ultima.get(a.id) || 0) - (ultima.get(b.id) || 0)));
  }
  return lista;
}

// Recorta a foto em pé (9:16) em volta do assunto: "foco" = posição dele na largura, de 0 (esquerda) a 100 (direita).
// Sem isso o corte pega o meio da foto e o prédio pode ficar de fora. Falhou: fica a foto inteira.
function recortar(arquivo, foco) {
  if (foco == null) return arquivo;
  const saida = arquivo.replace(/\.\w+$/, '-foco.jpg');
  try {
    require('child_process').execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', arquivo, '-vf',
      "crop='min(iw,ih*9/16)':ih:'max(0,min(iw-ow,iw*" + (Number(foco) / 100) + "-ow/2))':0,scale=1080:-2", '-q:v', '3', saida], { timeout: 60000 });
    fs.renameSync(saida, arquivo);
  } catch (e) { c.log('acervo por tema: não recortei a foto (' + String(e.message).slice(0, 80) + ')'); }
  return arquivo;
}

// Baixa a primeira foto do acervo que servir. conferir (opcional): a IA ainda olha se combina com ESTA notícia; se ela
// estiver fora do ar, a foto vale mesmo assim, porque já foi aprovada a olho. Devolve o mesmo formato do fotos.js ou null.
async function buscar({ cena, noticia, destino, evitar = new Set(), ultima, conferir, baixar = require('./fotos').baixar, temas, max = 2 }) {
  let olhadas = 0;
  for (const i of candidatas(cena, noticia, evitar, ultima, temas)) {
    if (olhadas >= max) return null;
    const arquivo = destino.replace(/\.\w+$/, '.jpg');
    if (!(await baixar(i.url, arquivo, 25))) { c.log('acervo por tema: não baixou ' + i.id); continue; }
    recortar(arquivo, i.foco);
    if (conferir) {
      olhadas++;
      const v = await conferir(arquivo, { tipo: 'foto', credito: i.credito, id: i.id });
      if (!v.aprovada) { evitar.add(i.id); c.log('acervo por tema: ' + i.id + ' não combina: ' + (v.problemas || []).join('; ').slice(0, 120)); continue; }
    }
    evitar.add(i.id);
    c.log('acervo por tema "' + i.tema + '": ' + i.id);
    return { arquivo, credito: i.credito, id: i.id, banco: 'temas', video: false, conferida: true, licenca: i.licenca || '' };
  }
  return null;
}

module.exports = { ARQUIVO, lerTemas, temasDaCena, memoria, candidatas, recortar, buscar };
