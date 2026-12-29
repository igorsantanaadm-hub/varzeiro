// 🎬 Vídeos de tática feitos à mão (confronto/duelo.js). Uso: node confronto/piloto.js <nome> [--en | --dois] [--quadros]
//   padrão: português com legenda na tela · --en: inglês com legenda · --dois: uma imagem sem legenda + duas narrações · --quadros: só fotos das cenas
const path = require('path');
const c = require('../robo/comum'), { VIDEOS, ELENCO } = require('./duelo'), TIMES = require('./times.json'), { renderizar } = require('./render');
const nome = process.argv[2], tem = x => process.argv.includes(x);
if (!VIDEOS[nome]) { console.error('❌ escolha o vídeo: ' + Object.keys(VIDEOS).join(' ou ')); process.exit(1); }
renderizar({ nome, blocos: VIDEOS[nome], times: ELENCO[nome].map(n => TIMES[n]), idiomas: tem('--dois') ? ['pt', 'en'] : [tem('--en') ? 'en' : 'pt'],
  pasta: path.join(c.RAIZ, 'saida', 'confronto', nome), soQuadros: tem('--quadros') }).catch(e => { console.error('❌ confronto:', e.message); process.exit(1); });
