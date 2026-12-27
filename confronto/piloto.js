// 🎬 Monta os vídeos de tática. Uso: node confronto/piloto.js <nome do vídeo> [--quadros] [--en | --dois] · sai em saida/confronto/ (nunca vai para o repo)
// Padrão (27/12/2026): só português, com a legenda na tela. O inglês já está pronto em cada roteiro ("en"):
//   --en   = o mesmo vídeo em inglês, com legenda em inglês
//   --dois = uma imagem só, sem legenda, e as duas narrações com a mesma duração (faixa extra .m4a para o YouTube Studio)
// Não publica nada, não usa IA nem cota: a voz é o Kokoro, que roda aqui mesmo.
const fs = require('fs'), path = require('path');
const { execFileSync, spawn } = require('child_process');
const { once } = require('events');
const c = require('../robo/comum'), voz = require('../robo/voz');
const { VIDEOS, ELENCO } = require('./duelo'), TIMES = require('./times.json'), { linhasDe } = require('./movimentos');

const FPS = 30;
const VOZES = { pt: { voz: 'pm_santa', idioma: 'pt-br', velocidade: 1.12 }, en: { voz: 'am_michael', idioma: 'en-us', velocidade: 1.18 } };
// a voz lê do jeito que se fala; a legenda mostra o nome certo
const PRONUNCIA = { pt: [['Messi', 'Méssi'], ['Busquets', 'Busquéts'], ['Villa', 'Vília'], ['Mascherano', 'Mastcherano'], ['Raphinha', 'Rafinha'], ['Cruyff', 'Cráif'], ['Neeskens', 'Nêskens'], ['Krol', 'Cról']],
  en: [['1970', 'nineteen seventy'], ['2011', 'twenty eleven'], ['Busquets', 'Booskets'], ['Villa', 'Veeya'], ['Gérson', 'Zherson'], ['Jairzinho', 'Zhair-zeenyo'], ['Tostão', 'Tostown'], ['Piazza', 'Pee-ahtsa'], ['Mascherano', 'Mastcherahno'], ['Alves', 'Alvess']] };
const falar = (f, id) => PRONUNCIA[id].reduce((s, [de, para]) => s.replaceAll(de, para), f);
const naLegenda = f => f.replace(/quatro três três|four three three/, '4-3-3').replace('setenta e quatro', '1974').replace('Dezoito jogos, dezessete vitórias', '18 jogos, 17 vitórias').replace('Eighteen games, seventeen wins', '18 games, 17 wins').replace('quatro contra três', '4 contra 3').replace('four against three', '4 against 3').replace('Quarenta e um', '41').replace('setenta e um', '71').replace('seventy one', '71').replace('Forty one', '41');
const semSobra = l => (l.length > 1 && l[l.length - 1].split(' ').length < 3 ? l.slice(0, -2).concat(l.slice(-2).join(' ')) : l);   // legenda não termina com 1 ou 2 palavras soltas
const hora = s => { const m = Math.round(s * 1000), d = (n, k = 2) => String(n).padStart(k, '0'); return `${d(Math.floor(m / 3600000))}:${d(Math.floor(m / 60000) % 60)}:${d(Math.floor(m / 1000) % 60)},${d(m % 1000, 3)}`; };

async function main() {
  const nome = process.argv[2], soQuadros = process.argv.includes('--quadros'), dois = process.argv.includes('--dois');
  const idiomas = dois ? ['pt', 'en'] : [process.argv.includes('--en') ? 'en' : 'pt'];
  if (!VIDEOS[nome]) throw new Error('escolha o vídeo: ' + Object.keys(VIDEOS).join(' ou '));
  let ultimo = null, camAntes = [50, 50, 1];
  const blocos = VIDEOS[nome].map(x => { const y = { ...x, tipo: x.tipo || 'quadro', antes: x.antes || ultimo || x.estado, camAntes }; if (x.estado) { ultimo = x.estado; camAntes = x.cam; } return y; });
  const pasta = path.join(c.RAIZ, 'saida', 'confronto', nome); fs.mkdirSync(pasta, { recursive: true });

  // 1. as duas narrações, um arquivo por bloco
  await voz.baixarModelo(); const audios = {};
  for (const id of idiomas) {
    const pedido = path.join(pasta, `voz-${id}.json`);
    fs.writeFileSync(pedido, JSON.stringify({ ...voz.caminhos(), ...VOZES[id], trechos: blocos.map((x, i) => ({ texto: falar(x[id], id), destino: path.join(pasta, `voz-${id}${i}.wav`) })) }));
    audios[id] = JSON.parse(execFileSync('python3', [path.join(c.RAIZ, 'ferramentas', 'voz.py'), pedido], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim().split('\n').pop());
  }

  // 2. linha do tempo única: cada cena dura o idioma mais comprido
  let t = 0; const eventos = [{ t: 0.05, tipo: 'apito' }], srt = { pt: [], en: [] }, legendas = [];
  blocos.forEach((x, i) => {
    x.de = t; x.voz = t + 0.05; x.ate = x.voz + Math.max(...idiomas.map(id => audios[id][i].duracao)) + (x.tipo === 'voto' ? 0.6 : 0.05);
    for (const id of idiomas) { const f = voz.frases(naLegenda(x[id])).flatMap(s => semSobra(voz.dividirLegenda(s))); let u = x.voz; voz.repartirDuracao(f, audios[id][i].duracao - 0.25).forEach((d, k) => { if (!dois) legendas.push({ de: u, ate: u + d, texto: f[k] }); srt[id].push(`${srt[id].length + 1}\n${hora(u)} --> ${hora(u + d)}\n${f[k]}\n`); u += d; }); }
    if (legendas.length) legendas[legendas.length - 1].ate = x.ate;   // a legenda fica até a cena acabar
    const d = x.ate - x.de;
    if (x.passe) eventos.push({ t: t + d * .35, tipo: 'chute' });
    if (x.nota) eventos.push({ t: t + .7, tipo: 'bipe' });
    if (x.tipo === 'compara') eventos.push({ t: t + .05, tipo: 'bipe' }, { t: t + d * .4, tipo: 'bipe' });
    if (x.tipo === 'voto') eventos.push(...[.15, .5, .85].map(k => ({ t: t + k, tipo: 'bipe' })));
    t = x.ate;
  });
  for (const id of idiomas) fs.writeFileSync(path.join(pasta, `${nome}-${id}.srt`), srt[id].join('\n'));
  const [a, b] = ELENCO[nome] || ['brasil70', 'barcelona11'], pronto = (n, l) => n && Object.assign({}, TIMES[n], TIMES[n].lugares ? { linhas: linhasDe(TIMES[n], l) } : {});
  const dados = { times: { A: pronto(a, 'A'), B: pronto(b, 'B') }, blocos, legendas, idioma: idiomas[0] };

  // 3. a imagem, uma vez só
  const { chromium } = require('playwright-core');
  const nav = await chromium.launch({ executablePath: process.env.CHROME_PATH || ['/usr/bin/google-chrome', '/opt/pw-browsers/chromium'].find(p => fs.existsSync(p)) });
  const mudo = path.join(pasta, 'mudo.mp4');
  try {
    const pag = await nav.newPage({ viewport: { width: 1080, height: 1920 } }); pag.on('pageerror', e => { throw e; });
    await pag.setContent(fs.readFileSync(path.join(__dirname, 'cena.html'), 'utf8'));
    const fonte = fs.readFileSync(path.join(__dirname, 'fontes', 'jersey-10-latin-400-normal.woff2')).toString('base64');
    await pag.evaluate(async ({ dados, fonte }) => { window.D = dados; document.fonts.add(await new FontFace('Pixel', `url(data:font/woff2;base64,${fonte})`).load()); }, { dados, fonte });
    const quadro = async s => Buffer.from(await pag.evaluate(s => { desenhar(s); return document.getElementById('c').toDataURL('image/jpeg', .93).split(',')[1]; }, s), 'base64');
    for (const [i, x] of blocos.entries()) for (const k of [0.35, 0.9]) fs.writeFileSync(path.join(pasta, `q${String(i).padStart(2, '0')}-${k * 100}.jpg`), await quadro(x.de + (x.ate - x.de) * k));
    console.log(blocos.map((x, i) => `${x.de.toFixed(1)}s ${x.tipo} (${idiomas.map(id => id + ' ' + audios[id][i].duracao.toFixed(1)).join(' · ')})`).join('\n'), '\nduração', t.toFixed(1));
    if (soQuadros) return;
    const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-crf', '20', '-preset', 'medium', '-pix_fmt', 'yuv420p', mudo], { stdio: ['pipe', 'inherit', 'inherit'] });
    const fechou = once(ff, 'close');
    for (let i = 0; i < Math.round(t * FPS); i++) if (!ff.stdin.write(await quadro(i / FPS))) await once(ff.stdin, 'drain');
    ff.stdin.end(); if ((await fechou)[0]) throw new Error('o FFmpeg falhou no vídeo');
  } finally { await nav.close(); }

  // 4. o som de cada idioma: voz + estádio + trilha própria baixinha
  const pe = path.join(pasta, 'efeitos.json'), efeitos = path.join(pasta, 'efeitos.wav');
  fs.writeFileSync(pe, JSON.stringify({ duracao: t, destino: efeitos, eventos })); execFileSync('python3', [path.join(__dirname, 'efeitos.py'), pe], { stdio: 'inherit' });
  for (const id of idiomas) {
    const entradas = ['-i', efeitos, '-stream_loop', '-1', '-i', path.join(c.RAIZ, 'assets', 'trilhas', 'propria-pulso.mp3')].concat(audios[id].flatMap(x => ['-i', x.destino]));
    const filtro = `${blocos.map((x, i) => `[${i + 2}:a]adelay=${Math.round(x.voz * 1000)}:all=1[v${i}]`).join(';')};${blocos.map((_, i) => `[v${i}]`).join('')}amix=inputs=${blocos.length}:normalize=0:duration=longest,volume=1.7,apad[voz];[0:a]volume=0.35[ef];[1:a]volume=0.14[tr];[voz][ef][tr]amix=inputs=3:normalize=0:duration=longest,loudnorm=I=-14:TP=-1.5,atrim=0:${t.toFixed(3)}[s]`;
    const som = path.join(pasta, `${nome}-${id}.m4a`), final = path.join(pasta, `${nome}-${id}.mp4`);
    execFileSync('ffmpeg', ['-y', '-v', 'error', ...entradas, '-filter_complex', filtro, '-map', '[s]', '-c:a', 'aac', '-b:a', '160k', '-ar', '48000', '-t', t.toFixed(3), som]);
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', mudo, '-i', som, '-map', '0:v', '-map', '1:a', '-c', 'copy', '-movflags', '+faststart', final]);
    console.log('pronto:', final);
  }
}
main().catch(e => { console.error('❌ confronto:', e.message); process.exit(1); });
