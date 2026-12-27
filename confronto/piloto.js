// 🎬 Monta o vídeo do duelo tático. Uso: node confronto/piloto.js [pt|en] [--quadros] · sai em saida/confronto/ (nunca vai para o repo)
// Não publica nada, não usa IA nem cota: a voz é o Kokoro, que roda aqui mesmo.
const fs = require('fs'), path = require('path');
const { execFileSync, spawn } = require('child_process');
const { once } = require('events');
const c = require('../robo/comum'), voz = require('../robo/voz');
const { blocos: ROTEIRO, TELA, INICIO, naLegenda } = require('./duelo'), TIMES = require('./times.json');

const FPS = 30;
const VOZES = { pt: { voz: 'pm_santa', idioma: 'pt-br', velocidade: 1.12 }, en: { voz: 'am_michael', idioma: 'en-us', velocidade: 1.18 } };
const JOGO = { a: 'brasil70', b: 'barcelona11' };

// legenda não termina com 1 ou 2 palavras soltas: elas voltam para o pedaço anterior
const semSobra = l => (l.length > 1 && l[l.length - 1].split(' ').length < 3 ? l.slice(0, -2).concat(l.slice(-2).join(' ')) : l);

async function main() {
  const idioma = process.argv[2] === 'en' ? 'en' : 'pt', soQuadros = process.argv.includes('--quadros');
  const a = TIMES[JOGO.a], b = TIMES[JOGO.b];
  let ultimo = INICIO, dueloAntes = 0;   // cada quadro começa onde o anterior terminou
  const blocos = ROTEIRO.map(x => {
    const y = { ...x, fala: x[idioma], titulo: x.titulo && x.titulo[idioma], conta: x.conta && [x.conta[0][idioma], x.conta[1]], antes: x.antes || ultimo, novo: x.titulo && x.titulo[idioma] !== dueloAntes };
    if (x.estado) { ultimo = x.estado; dueloAntes = y.titulo; } return y;
  });
  const pasta = path.join(c.RAIZ, 'saida', 'confronto', idioma); fs.mkdirSync(pasta, { recursive: true });

  // 1. voz: um arquivo por bloco
  await voz.baixarModelo();
  const pedido = path.join(pasta, 'voz.json'), trechos = blocos.map((x, i) => ({ texto: x.fala, destino: path.join(pasta, `voz${i}.wav`) }));
  fs.writeFileSync(pedido, JSON.stringify({ ...voz.caminhos(), ...VOZES[idioma], trechos }));
  const audios = JSON.parse(execFileSync('python3', [path.join(c.RAIZ, 'ferramentas', 'voz.py'), pedido], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim().split('\n').pop());

  // 2. linha do tempo: cada cena dura o que a voz dura
  let t = 0; const legendas = [], eventos = [{ t: 0.05, tipo: 'apito' }];
  blocos.forEach((x, i) => {
    x.de = t; x.voz = t + 0.05; x.ate = x.voz + audios[i].duracao + (x.tipo === 'cta' ? 0.7 : x.resposta ? 0.25 : 0.05);
    const frases = voz.frases(naLegenda(x.fala)).flatMap(f => semSobra(voz.dividirLegenda(f))); let u = x.voz;
    voz.repartirDuracao(frases, audios[i].duracao - 0.25).forEach((d, k) => { legendas.push({ de: u, ate: u + d, texto: frases[k] }); u += d; });
    const d = x.ate - x.de;
    if (x.passe) eventos.push({ t: t + d * .4, tipo: 'chute' });
    if (x.conta) eventos.push({ t: t + d * .5, tipo: 'bipe' });
    if (x.resposta || (x.duelo && x.novo)) eventos.push({ t: t + .05, tipo: 'bipe' });
    if (x.tipo === 'cta') eventos.push(...[.22, .42, .68].map(k => ({ t: t + d * k, tipo: 'bipe' })));
    t = x.ate;
  });
  const dados = { times: [a, b].map(x => ({ nome: x.nome[idioma], cor: x.cor, sombra: x.sombra, texto: x.texto })), blocos, legendas, tela: TELA[idioma] };

  // 3. desenho quadro a quadro
  const { chromium } = require('playwright-core');
  const nav = await chromium.launch({ executablePath: process.env.CHROME_PATH || ['/usr/bin/google-chrome', '/opt/pw-browsers/chromium'].find(p => fs.existsSync(p)) });
  const mudo = path.join(pasta, 'mudo.mp4');
  try {
    const pag = await nav.newPage({ viewport: { width: 1080, height: 1920 } });
    pag.on('pageerror', e => { throw e; });
    await pag.setContent(fs.readFileSync(path.join(__dirname, 'cena.html'), 'utf8'));
    const fonte = fs.readFileSync(path.join(__dirname, 'fontes', 'jersey-10-latin-400-normal.woff2')).toString('base64');
    await pag.evaluate(async ({ dados, fonte }) => { window.D = dados; document.fonts.add(await new FontFace('Pixel', `url(data:font/woff2;base64,${fonte})`).load()); }, { dados, fonte });
    const quadro = async s => Buffer.from(await pag.evaluate(s => { desenhar(s); return document.getElementById('c').toDataURL('image/jpeg', .93).split(',')[1]; }, s), 'base64');
    for (const [i, x] of blocos.entries()) for (const k of [0.45, 0.9]) fs.writeFileSync(path.join(pasta, `q${String(i).padStart(2, '0')}-${k * 10}.jpg`), await quadro(x.de + (x.ate - x.de) * k));
    if (soQuadros) return console.log(blocos.map(x => `${x.de.toFixed(1)}s ${x.tipo}: ${x.fala}`).join('\n'), '\nduração', t.toFixed(1));
    const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-crf', '19', '-preset', 'medium', '-pix_fmt', 'yuv420p', mudo], { stdio: ['pipe', 'inherit', 'inherit'] });
    const fechou = once(ff, 'close');
    for (let i = 0; i < Math.round(t * FPS); i++) if (!ff.stdin.write(await quadro(i / FPS))) await once(ff.stdin, 'drain');
    ff.stdin.end(); if ((await fechou)[0]) throw new Error('o FFmpeg falhou no vídeo');
  } finally { await nav.close(); }

  // 4. som: voz + estádio + trilha própria baixinha
  const pe = path.join(pasta, 'efeitos.json'), efeitos = path.join(pasta, 'efeitos.wav');
  fs.writeFileSync(pe, JSON.stringify({ duracao: t, destino: efeitos, eventos })); execFileSync('python3', [path.join(__dirname, 'efeitos.py'), pe], { stdio: 'inherit' });
  const entradas = ['-i', mudo, '-i', efeitos, '-stream_loop', '-1', '-i', path.join(c.RAIZ, 'assets', 'trilhas', 'propria-pulso.mp3')].concat(audios.flatMap(x => ['-i', x.destino]));
  const n = blocos.length, vozes = blocos.map((x, i) => `[${i + 3}:a]adelay=${Math.round(x.voz * 1000)}:all=1[v${i}]`).join(';');
  const filtro = `${vozes};${blocos.map((_, i) => `[v${i}]`).join('')}amix=inputs=${n}:normalize=0:duration=longest,volume=1.7,apad[voz];[1:a]volume=0.35[ef];[2:a]volume=0.14[tr];[voz][ef][tr]amix=inputs=3:normalize=0:duration=longest,loudnorm=I=-14:TP=-1.5,atrim=0:${t.toFixed(3)}[s]`;
  const final = path.join(pasta, `${JOGO.a}-x-${JOGO.b}-${idioma}.mp4`);
  execFileSync('ffmpeg', ['-y', '-v', 'error', ...entradas, '-filter_complex', filtro, '-map', '0:v', '-map', '[s]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-ar', '48000', '-movflags', '+faststart', '-t', t.toFixed(3), final]);
  console.log('pronto:', final, t.toFixed(1) + 's');
}
main().catch(e => { console.error('❌ confronto:', e.message); process.exit(1); });
