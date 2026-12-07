// 🗄️ Acervo das imagens APROVADAS (07/12/2026). [motor] Igual no Varzeiro.
// Por quê: cada "refazer vídeo" do revisor regerava TODAS as imagens (cota da Cloudflare, do Gemini e minutos), e às vezes
// trocava uma imagem boa por uma ruim. Agora a imagem (ou vídeo de fundo) que passou na conferência fica guardada por
// pauta + notícia + foto + termos de busca; o refazer reaproveita e só troca o que o revisor reclamou
// (pauta.imagens_refazer = notícias cuja imagem foi reclamada; trocar os termos da cena também muda a chave).
//
// Onde fica: na pasta .acervo/ (fora do git), que o workflow "Produzir vídeo" traz e leva com o actions/cache
// (grátis, até 10 GB por repositório, some sozinho se ficar 7 dias sem uso). Escolhido porque:
//   - commitar imagem no repositório incha o histórico para sempre;
//   - o Durable Object da Cloudflare (onde o Worker guarda o MP4 em /midia) exigiria reinstalar o Worker, mandar cada
//     imagem pela internet a cada execução e dividir o espaço com os vídeos que o Buffer busca;
//   - o cache do Actions já é usado para o modelo de voz, roda na mesma máquina e não tem custo nem conta nova.
// O acervo guarda só os giros dos últimos acervo_dias (config, padrão 2): giro de notícia vence em horas.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const c = require('./comum');

const PASTA = path.join(c.RAIZ, '.acervo');

// Chave de uma imagem (puro, testável): muda quando mudam os termos, a descrição da IA ou a notícia da cena.
function chave(cena, n) {
  const base = JSON.stringify({ noticia: cena.noticia, termos: cena.imagens || [cena.imagem_prompt], ia: cena.imagem_ia || '', editoria: cena.editoria || '' });
  return 'n' + cena.noticia + '-f' + n + '-' + crypto.createHash('sha1').update(base).digest('hex').slice(0, 12);
}

// Imagem guardada: copia para "destino" (com a extensão certa) e devolve os dados dela, ou null.
function ler(pautaId, k, destino, pasta = PASTA) {
  const meta = c.lerJson(path.join(pasta, pautaId, k + '.json'), null);
  if (!meta || !meta.arquivo) return null;
  const origem = path.join(pasta, pautaId, meta.arquivo);
  if (!fs.existsSync(origem)) return null;
  const final = destino.replace(/\.\w+$/, path.extname(meta.arquivo));
  fs.mkdirSync(path.dirname(final), { recursive: true });
  fs.copyFileSync(origem, final);
  return Object.assign({}, meta.dados, { arquivo: final, do_acervo: true });
}

// Guarda uma imagem aprovada (img = { arquivo, credito, id, banco, video, ia, licenca, conferida }).
function guardar(pautaId, k, img, pasta = PASTA) {
  if (!img || !img.arquivo || !fs.existsSync(img.arquivo)) return false;
  const dir = path.join(pasta, pautaId);
  fs.mkdirSync(dir, { recursive: true });
  const arquivo = k + path.extname(img.arquivo);
  fs.copyFileSync(img.arquivo, path.join(dir, arquivo));
  const dados = {};
  for (const campo of ['credito', 'id', 'banco', 'video', 'ia', 'licenca', 'conferida']) if (img[campo] !== undefined) dados[campo] = img[campo];
  c.salvarJson(path.join(dir, k + '.json'), { arquivo, dados, guardada_em: new Date().toISOString() });
  return true;
}

// Apaga os giros guardados há mais de "dias" (pela data da pasta). Devolve quantos apagou.
function limpar(dias = 2, agora = Date.now(), pasta = PASTA) {
  if (!fs.existsSync(pasta)) return 0;
  let apagados = 0;
  for (const nome of fs.readdirSync(pasta)) {
    const dir = path.join(pasta, nome);
    const st = fs.statSync(dir);
    if (st.isDirectory() && agora - st.mtimeMs > dias * 86400000) { fs.rmSync(dir, { recursive: true, force: true }); apagados++; }
  }
  return apagados;
}

module.exports = { PASTA, chave, ler, guardar, limpar };
