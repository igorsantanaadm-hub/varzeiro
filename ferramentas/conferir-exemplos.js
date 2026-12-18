// 🧪 PROVA DA CONFERÊNCIA DE IMAGENS (18/12/2026, auditoria de 12/12)
// Roda a conferência NOVA (prompt mais rígido + 3 quadros do vídeo) nas imagens que foram ao ar sem combinar com a notícia
// e em algumas que combinam. Meta: reprovar todas as RUINS e aprovar as BOAS. Não publica nada; manda o resultado no Telegram.
// Uso: workflow "Conferir imagens de teste" (botão Run workflow). Precisa de GEMINI_API_KEY e PIXABAY_API_KEY.
const fs = require('fs');
const os = require('os');
const path = require('path');
const c = require('../robo/comum');
const fotos = require('../robo/fotos');
const imagens = require('../robo/imagens');

// esperado: false = tem de reprovar · true = tem de aprovar
const CASOS = [
  { nome: 'partitura no deserto (V261205-1)', banco: 'pixabayv', id: '133080', esperado: false,
    noticia: { manchete: 'Palmeiras e Grêmio decidem a Copa do Brasil', fato: 'Final da Copa do Brasil é neste domingo', editoria: 'copas' } },
  { nome: 'jornais (V261205-1, saída do Tite)', banco: 'pixabay_busca', termo: 'newspaper', esperado: false,
    noticia: { manchete: 'Tite deixa o Botafogo', fato: 'O técnico Tite deixou o comando do Botafogo', editoria: 'mercado da bola' } },
  { nome: 'xícara de café (V261210-1)', banco: 'pixabay', id: '595478', esperado: false,
    noticia: { manchete: 'Corinthians capta R$ 65 milhões', fato: 'O Corinthians captou R$ 65 milhões', editoria: 'Brasileirão' } },
  { nome: 'boneco de velho (V261208-1, Ricardinho)', banco: 'pixabay', id: '1015988', esperado: false,
    noticia: { manchete: 'Ricardinho é executivo no Corinthians', fato: 'Ricardinho foi anunciado executivo de futebol do Corinthians', editoria: 'mercado da bola' } },
  { nome: 'pernas de criança (V261208-1, Messi)', banco: 'pixabayv', id: '147704', esperado: false,
    noticia: { manchete: 'Messi fica no Inter Miami até 2027', fato: 'Messi renovou com o Inter Miami até 2027', editoria: 'futebol internacional' } },
  { nome: 'BOA: estádio (controle)', banco: 'pixabay_busca', termo: 'soccer stadium', esperado: true,
    noticia: { manchete: 'Palmeiras e Grêmio decidem a Copa do Brasil', fato: 'Final da Copa do Brasil é neste domingo', editoria: 'copas' } },
  { nome: 'BOA: bola no gramado (controle)', banco: 'pixabay_busca', termo: 'soccer ball grass', esperado: true,
    noticia: { manchete: 'Messi fica no Inter Miami até 2027', fato: 'Messi renovou com o Inter Miami até 2027', editoria: 'futebol internacional' } },
];

async function pixabay(caminho, params) {
  const q = new URLSearchParams(Object.assign({ key: process.env.PIXABAY_API_KEY }, params));
  const r = await c.buscar('https://pixabay.com/api/' + caminho + '?' + q, {}, 30000);   // a URL leva a chave: nunca vai para o log
  if (!r.ok) throw new Error('Pixabay HTTP ' + r.status);
  return ((await r.json()).hits || []);
}
async function baixar(url, destino) {
  const r = await c.buscar(url, {}, 120000);
  if (!r.ok) throw new Error('download HTTP ' + r.status);
  fs.writeFileSync(destino, Buffer.from(await r.arrayBuffer()));
}

// devolve a lista de arquivos a conferir: [{ arquivo, tipo }] (vídeo: a amostra e os 3 quadros)
async function arquivosDoCaso(caso, pasta) {
  const base = path.join(pasta, caso.banco + '-' + (caso.id || caso.termo).replace(/\W+/g, '_'));
  if (caso.banco === 'pixabay' || caso.banco === 'pixabay_busca') {
    const h = caso.id ? (await pixabay('', { id: caso.id }))[0] : (await pixabay('', { q: caso.termo, image_type: 'photo', safesearch: 'true', per_page: '3' }))[0];
    if (!h) throw new Error('imagem não encontrada no Pixabay');
    await baixar(h.webformatURL || h.largeImageURL, base + '.jpg');
    return [{ arquivo: base + '.jpg', tipo: 'foto' }];
  }
  const h = (await pixabay('videos/', { id: caso.id }))[0];
  if (!h) throw new Error('vídeo não encontrado no Pixabay');
  const tam = Object.values(h.videos || {});
  const arq = fotos.escolherArquivoDeVideo(tam.map(v => ({ url: v.url, altura: v.height, bytes: v.size, miniatura: v.thumbnail }))) || { url: (tam[0] || {}).url };
  const lista = [];
  const amostra = arq.miniatura || (tam.find(v => v.thumbnail) || {}).thumbnail;
  if (amostra) { await baixar(amostra, base + '-amostra.jpg'); lista.push({ arquivo: base + '-amostra.jpg', tipo: 'video' }); }
  await baixar(arq.url, base + '.mp4');
  if (fotos.quadrosDoVideo(base + '.mp4', base + '-quadros.jpg')) lista.push({ arquivo: base + '-quadros.jpg', tipo: 'quadros' });
  return lista;
}

async function principal() {
  const cfg = c.lerConfig();
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'conferir-'));
  const linhas = ['🧪 Conferência de imagens — prova (nada foi publicado)'];
  let certos = 0;
  for (const caso of CASOS) {
    try {
      const arquivos = await arquivosDoCaso(caso, pasta);
      // o caso aprova só se TODAS as partes aprovarem (no robô, o vídeo precisa passar na amostra e nos 3 quadros)
      const vereditos = [];
      for (const a of arquivos) vereditos.push(await imagens.conferirImagem(a.arquivo, { tipo: a.tipo, descricao: caso.termo || '', noticia: caso.noticia }, cfg));
      const aprovada = vereditos.every(v => v.aprovada);
      const ok = aprovada === caso.esperado;
      if (ok) certos++;
      const motivo = vereditos.flatMap(v => v.problemas).join('; ').slice(0, 140);
      linhas.push((ok ? '✅ ' : '❌ ') + caso.nome + ': ' + (aprovada ? 'APROVADA' : 'reprovada') + (motivo ? ' (' + motivo + ')' : ''));
    } catch (e) { linhas.push('⚠️ ' + caso.nome + ': ' + String(e.message).slice(0, 140)); }
  }
  linhas.push('', certos + ' de ' + CASOS.length + ' como esperado.');
  fs.rmSync(pasta, { recursive: true, force: true });
  const msg = linhas.join('\n');
  console.log(msg);
  await c.telegram(msg).catch(e => console.log('Telegram: ' + e.message));
  if (certos < CASOS.length) process.exitCode = 1;
}

principal().catch(async e => { await c.avisarErro('conferir imagens (prova)', e); process.exit(1); });
