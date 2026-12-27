// 🧠 Os roteiros dos vídeos de tática: onde cada jogador fica, o que aparece riscado no quadro e o que a voz diz.
// Sem placar, sem notas e sem lance inventado. A IMAGEM serve para os dois idiomas: na tela, só nomes, números e A/B/C.
// Campo: x de 0 (esquerda) a 100; y de 0 (embaixo) a 100 (em cima). A = Brasil, B = Barcelona.
const junta = (base, muda) => Object.fromEntries(['A', 'B'].filter(l => base[l]).map(l => [l, { ...base[l], ...(muda[l] || {}) }]));
const TUDO = [50, 50, 1];   // câmera: [x, y, aproximação]

// ---------------------------------------------------------------- vídeo 1: como cada time jogava (um time por vez, atacando para cima)
const BRA = { A: { 1: [50, 6], 4: [86, 36], 2: [62, 22], 3: [38, 22], 16: [14, 32], 5: [61, 43], 8: [39, 45], 11: [14, 72], 7: [85, 70], 9: [57, 79], 10: [45, 62] } };
const BRA_MEIO = junta(BRA, { A: { 11: [22, 54] } });
const BRA_ATRAS = { A: { 1: [50, 5], 4: [86, 19], 2: [62, 16], 3: [38, 16], 16: [14, 19], 7: [85, 36], 5: [67, 32], 10: [50, 36], 8: [33, 32], 11: [15, 36], 9: [50, 64] } };
const BRA_DENTRO = junta(BRA_MEIO, { A: { 7: [66, 72], 9: [44, 80], 10: [48, 61] } });
const BRA_CORREDOR = junta(BRA_DENTRO, { A: { 4: [87, 76] } });
const BAR = { B: { 1: [50, 6], 2: [85, 31], 14: [62, 21], 3: [38, 21], 22: [15, 29], 16: [50, 36], 6: [66, 49], 8: [34, 49], 17: [85, 72], 10: [50, 80], 7: [15, 72] } };
const BAR_MESSI = junta(BAR, { B: { 10: [50, 57] } });
const BAR_PONTAS = junta(BAR_MESSI, { B: { 17: [66, 80], 7: [34, 80] } });
const BAR_BUSQUETS = junta(BAR_PONTAS, { B: { 16: [50, 21], 14: [71, 22], 3: [29, 22], 2: [89, 60], 22: [11, 58] } });

// ---------------------------------------------------------------- vídeo 2: os dois times em campo (Brasil ataca para cima)
const MESSI_AREA = { A: { 1: [50, 4], 4: [87, 16], 2: [61, 14], 3: [39, 14], 16: [13, 16], 5: [61, 31], 8: [38, 31], 11: [20, 38], 7: [86, 52], 9: [50, 70], 10: [35, 62] },
  B: { 1: [50, 94], 14: [30, 76], 3: [69, 76], 22: [91, 66], 2: [8, 52], 16: [50, 56], 6: [31, 47], 8: [69, 46], 10: [50, 22], 17: [25, 22], 7: [75, 22] } };
const MESSI_SAI = junta(MESSI_AREA, { B: { 10: [50, 41] } });
const PIAZZA_SEGUE = junta(MESSI_SAI, { A: { 3: [48, 31] } });
const BLOCO = junta(MESSI_SAI, { A: { 7: [84, 33], 5: [63, 31], 10: [50, 30], 8: [37, 31], 11: [17, 33] } });
const ALVES_SOBE = junta(BLOCO, { B: { 2: [9, 45] } });
const LANCAMENTO = junta(ALVES_SOBE, { A: { 11: [14, 74], 10: [38, 61], 7: [80, 52] }, B: { 2: [9, 57] } });
const COBERTURA = junta(LANCAMENTO, { B: { 16: [50, 79], 14: [25, 82], 3: [70, 80] } });

// Votação (27/12/2026, Igor): cada modelo pergunta sobre o próprio tipo. Duelo oferece duelos; time em alta, outros times em alta; histórico, outros históricos.
// Votação do duelo: siglas e anos servem nos dois idiomas. Cores = camisa (e listra) de cada boneco.
const OPCOES = [
  { letra: 'A', times: [[{ pt: 'HOL 74', en: 'NED 74' }, { camisa: '#FF7A1A', calcao: '#FFFFFF', meia: '#FF7A1A', detalhe: '#17120F' }], ['ESP 2010', { camisa: '#D5202E', calcao: '#1D2F66', meia: '#1D2F66', detalhe: '#FFD21F' }]] },
  { letra: 'B', times: [['SANTOS 62', { camisa: '#FFFFFF', calcao: '#FFFFFF', meia: '#FFFFFF', detalhe: '#D8DCE2' }], ['MILAN 89', { camisa: '#C8102E', listra: '#17120F', calcao: '#FFFFFF', meia: '#FFFFFF', detalhe: '#17120F' }]] },
  { letra: 'C', times: [['BRA 2002', { camisa: '#FFD21F', calcao: '#1F5FD0', meia: '#FFFFFF', detalhe: '#0B8F47' }], ['FRA 98', { camisa: '#2348A8', calcao: '#FFFFFF', meia: '#D5202E', detalhe: '#FFFFFF' }]] },
];
const VOTO = { tipo: 'voto', opcoes: OPCOES, pt: 'Qual você quer ver agora: A, B ou C? Comenta a letra! A mais votada vira o próximo vídeo.', en: 'Which one is next: A, B or C? Comment the letter! The top pick becomes our next video.' };

const votoDeTime = times => ({ tipo: 'voto', opcoes: times.map((t, i) => ({ letra: 'ABC'[i], times: [t] })),
  pt: 'Qual time você quer ver agora: A, B ou C? Comenta a letra! O mais votado vira o próximo vídeo.', en: 'Which team is next: A, B or C? Comment the letter! The top pick becomes our next video.' });
const VOTO_HISTORICO = votoDeTime([
  [{ pt: 'BRASIL 82', en: 'BRAZIL 82' }, { camisa: '#FFD21F', calcao: '#1F5FD0', meia: '#FFFFFF', detalhe: '#0B8F47' }],
  ['SANTOS 62', { camisa: '#FFFFFF', calcao: '#FFFFFF', meia: '#FFFFFF', detalhe: '#D8DCE2' }],
  ['MILAN 89', { camisa: '#C8102E', listra: '#17120F', calcao: '#FFFFFF', meia: '#FFFFFF', detalhe: '#17120F' }]]);
// ESPN em 27/12/2026: Flamengo terminou o Brasileirão em 1º; Arsenal e PSG lideram o Inglês e o Francês
const VOTO_EM_ALTA = votoDeTime([
  ['FLAMENGO', { camisa: '#C8102E', faixa: '#17120F', calcao: '#FFFFFF', meia: '#C8102E', detalhe: '#17120F' }],
  ['ARSENAL', { camisa: '#DB1A2B', manga: '#FFFFFF', calcao: '#FFFFFF', meia: '#DB1A2B', detalhe: '#FFFFFF' }],
  ['PSG', { camisa: '#12224F', calcao: '#12224F', meia: '#12224F', detalhe: '#D5202E' }]]);

// olha = em destaque, com nome · corre = deixa rastro · zona [x, y, largura, altura] · nota = etiqueta grande · passe [de, para]
const VIDEOS = {
  'como-jogavam': [
    { tipo: 'capa', capa: [['A', 10], ['B', 10]], pt: 'Brasil de 70 e Barcelona de 2011. Como eles jogavam de verdade?', en: 'Brazil 1970 and Barcelona 2011. How did they really play?' },
    { estado: BRA_MEIO, antes: BRA, dono: 'A', nota: '4-3-3', linhas: 1, olha: ['A11'], corre: ['A11'], cam: TUDO,
      pt: 'O Brasil, no quatro três três. O Rivellino era ponta no papel, mas vinha para o meio.', en: 'Brazil, in a four three three. Rivellino was a winger on paper, but moved into midfield.' },
    { estado: BRA_ATRAS, dono: 'A', nota: '4-5-1', olha: ['A9'], corre: ['A7', 'A10', 'A11'], zona: [8, 29, 84, 15], cam: [50, 38, 1.15],
      pt: 'Sem a bola, todo mundo voltava. Só o Tostão ficava na frente.', en: 'Without the ball, everyone dropped back. Only Tostão stayed up.' },
    { estado: BRA_DENTRO, antes: BRA_MEIO, dono: 'A', olha: ['A7'], corre: ['A7'], zona: [77, 54, 21, 34], bola: 'A10', cam: [70, 64, 1.5],
      pt: 'E tinha a jogada da final. O Jairzinho saía da ponta, e levava o marcador.', en: 'And the move from the final. Jairzinho left the wing, taking his marker with him.' },
    { estado: BRA_CORREDOR, dono: 'A', olha: ['A10', 'A4'], corre: ['A4'], passe: ['A10', 'A4'], cam: [70, 62, 1.5],
      pt: 'O Pelé tocava, e o Carlos Alberto chegava livre.', en: 'Pelé rolled the pass, and Carlos Alberto arrived free.' },
    { estado: BAR_MESSI, antes: BAR, dono: 'B', nota: '4-3-3', linhas: 1, olha: ['B10'], corre: ['B10'], zona: [36, 72, 28, 17], cam: TUDO,
      pt: 'O Barcelona também era quatro três três. Só que o Messi saía da área.', en: 'Barcelona was a four three three too. But Messi walked out of the box.' },
    { estado: BAR_PONTAS, dono: 'B', olha: ['B7', 'B17'], corre: ['B7', 'B17'], cam: [50, 70, 1.35],
      pt: 'O espaço ficava para o Villa e o Pedro.', en: 'That left the space for Villa and Pedro.' },
    { estado: BAR_BUSQUETS, dono: 'B', olha: ['B16', 'B2', 'B22'], corre: ['B16', 'B2', 'B22'], ligar: ['B3', 'B16', 'B14'], cam: [50, 38, 1.05],
      pt: 'Atrás, o Busquets entrava entre os zagueiros, e os laterais subiam.', en: 'At the back, Busquets dropped between the centre backs, and the full backs flew forward.' },
    { tipo: 'compara', quadros: [{ estado: BRA_CORREDOR, dono: 'A', olha: ['A7', 'A4'], zona: [77, 54, 21, 34], bom: 1, cam: [70, 72, 1.4] }, { estado: BAR_PONTAS, dono: 'B', olha: ['B10', 'B7', 'B17'], zona: [36, 72, 28, 17], bom: 1, cam: [50, 75, 1.4] }],
      pt: 'Quarenta e um anos de diferença, e a mesma ideia: sair do lugar para abrir espaço.', en: 'Forty one years apart, and the same idea: leave your spot to open up space.' },
    VOTO_HISTORICO,
  ],
  'dois-duelos': [
    { tipo: 'capa', capa: [['B', 10], ['A', 3]], pergunta: 1, pt: 'Quem marca o Messi, se ele sai da área?', en: 'Who marks Messi, if he leaves the box?' },
    { estado: MESSI_SAI, antes: MESSI_AREA, dono: 'B', nota: '4 vs 3', olha: ['B10', 'B16', 'B6', 'B8'], corre: ['B10'], zona: [14, 27, 63, 34], cam: [50, 40, 1.25],
      pt: 'Brasil de 70 contra Barcelona de 2011. O Messi recua, e o meio vira quatro contra três.', en: 'Brazil 1970, Barcelona 2011. Messi drops, and midfield is four against three.' },
    { estado: PIAZZA_SEGUE, dono: 'B', olha: ['A3', 'B17'], corre: ['A3'], zona: [29, 7, 21, 16], alerta: 1, seta: ['B17', [42, 12]], cam: [46, 24, 1.7],
      pt: 'Se o Piazza vai atrás, abre um buraco nas costas dele. E o Pedro agradece.', en: 'If Piazza follows him, a hole opens up behind. And Pedro says thank you.' },
    { estado: BLOCO, dono: 'A', nota: '4-5-1', olha: ['A7', 'A10', 'A8', 'A5', 'A11'], corre: ['A7', 'A10', 'A3'], zona: [8, 26, 84, 14], cam: [50, 32, 1.15],
      pt: 'O Brasil responderia assim: Pelé e Jairzinho voltam. Cinco no meio, e o Piazza não sai.', en: "Brazil's answer: Pelé and Jairzinho drop back. Five in midfield, and Piazza stays home." },
    { tipo: 'compara', quadros: [{ estado: PIAZZA_SEGUE, dono: 'B', olha: ['A3'], zona: [29, 7, 21, 16], alerta: 1, cam: [50, 23, 1.4] }, { estado: BLOCO, dono: 'A', olha: ['A3', 'A10'], zona: [29, 7, 21, 16], bom: 1, cam: [50, 23, 1.4] }],
      pt: 'Antes, o buraco. Depois, a porta fechada.', en: 'Before, the hole. After, the door is shut.' },
    { estado: ALVES_SOBE, dono: 'B', olha: ['B2'], zona: [2, 58, 22, 32], alerta: 1, cam: [26, 58, 1.5],
      pt: 'Agora é a vez do Barcelona sofrer. O Daniel Alves sobe, e deixa um campo aberto atrás.', en: 'Now Barcelona has a problem. Dani Alves goes forward, and leaves open grass behind.' },
    { estado: LANCAMENTO, dono: 'A', olha: ['A8', 'A11'], corre: ['A11'], passe: ['A8', 'A11'], cam: [30, 54, 1.4],
      pt: 'O Gérson lança, e o Rivellino dispara.', en: 'Gérson goes long, and Rivellino takes off.' },
    { estado: COBERTURA, dono: 'B', olha: ['B16', 'B14', 'B3'], corre: ['B16', 'B14'], ligar: ['B14', 'B16', 'B3'], bola: 'A11', cam: [42, 74, 1.35],
      pt: 'A saída: o Busquets recua entre os zagueiros, e o Mascherano cobre o lado.', en: 'The way out: Busquets drops between the centre backs, and Mascherano covers the side.' },
    { tipo: 'compara', quadros: [{ estado: LANCAMENTO, dono: 'A', olha: ['A11'], zona: [2, 62, 22, 28], alerta: 1, cam: [35, 76, 1.4] }, { estado: COBERTURA, dono: 'B', olha: ['B14', 'B16'], zona: [2, 62, 22, 28], bom: 1, cam: [35, 76, 1.4] }],
      pt: 'De campo aberto, para três na cobertura.', en: 'From open grass, to three men covering.' },
    VOTO,
  ],
};
// ---------------------------------------------------------------- um time só, com os movimentos prontos (confronto/movimentos.js)
const T = require('./times.json'), { montarApresentacao } = require('./movimentos');
VIDEOS['holanda-74'] = montarApresentacao(T.holanda74, [   // modelo "time histórico"
  { tipo: 'capa', capa: [['A', 14], ['A', 13]], rotulo: { pt: 'COMO JOGAVA?', en: 'HOW THEY PLAYED' }, pt: 'Um time em que ninguém guardava posição. Como jogava a Holanda de setenta e quatro?', en: 'A team where nobody held a position. How did Holland seventy four play?' },
  { movimento: 'formacao', destaca: ['centroavante'], pt: 'No papel, era um quatro três três. Na prática, todo mundo trocava de lugar.', en: 'On paper, a four three three. In practice, everyone swapped places.' },
  { movimento: 'centroavante_circula', lado: 'dir', pt: 'O Cruyff era o centroavante, mas aparecia no ataque inteiro.', en: 'Cruyff was the centre forward, but showed up all over the attack.' },
  { movimento: 'ponta_abre_lateral', lado: 'esq', pt: 'Na esquerda, o Rensenbrink vinha para dentro, e soltava o Krol no corredor.', en: 'On the left, Rensenbrink cut inside, and released Krol down the flank.' },
  { movimento: 'meia_persegue', lado: 'dir', pt: 'Sem a bola, o Neeskens perseguia o armador rival, até dentro do campo dele.', en: "Without the ball, Neeskens chased the other team's playmaker, deep into his own half." },
  { movimento: 'linha_alta', pt: 'E o time subia junto: a defesa ficava quase no meio de campo. O risco era a bola nas costas.', en: 'And they moved up together: the defence sat near the halfway line. The risk was the ball in behind.' },
  VOTO_HISTORICO,
]);
VIDEOS['barcelona-hoje'] = montarApresentacao(T.barcelona26, [   // modelo "time em alta" (dados da ESPN de 27/12/2026)
  { tipo: 'capa', capa: [['A', 11], ['A', 17]], rotulo: { pt: 'COMO JOGA?', en: 'HOW THEY PLAY' }, pt: 'Dezoito jogos, dezessete vitórias. Por que ninguém segura esse Barcelona?', en: 'Eighteen games, seventeen wins. Why can nobody stop this Barcelona?' },
  { tipo: 'numeros', dono: 'A', itens: [[17, { pt: 'vitórias', en: 'wins' }], [1, { pt: 'derrota', en: 'loss' }], [71, { pt: 'gols', en: 'goals' }]], pt: 'No Campeonato Espanhol, só uma derrota, e setenta e um gols marcados.', en: 'In the Spanish league, just one loss, and seventy one goals scored.' },
  { movimento: 'formacao', destaca: ['centroavante'], pt: 'É um quatro três três. E o Raphinha, que era ponta, virou centroavante.', en: 'It is a four three three. And Raphinha, once a winger, is now the centre forward.' },
  { movimento: 'centroavante_recua', pt: 'Só que ele não fica na área. Ele recua para buscar a bola, e puxa o zagueiro junto.', en: 'But he does not stay in the box. He drops to get the ball, and drags the centre back with him.' },
  { movimento: 'ponta_ataca_espaco', lado: 'esq', continua: true, pt: 'Aí abre o espaço. O Gordon arranca, e a bola chega na frente dele.', en: 'That opens the space. Gordon takes off, and the ball lands in front of him.' },
  { movimento: 'volante_na_saida', pt: 'Quem começa a jogada é o Rodri. Ele encosta nos zagueiros, e os dois meias sobem.', en: 'Rodri starts the move. He sits next to the centre backs, and both midfielders push up.' },
  { movimento: 'linha_alta', pt: 'O ponto fraco? A defesa joga adiantada, e sobra campo nas costas.', en: 'The weak spot? The defence plays high, and leaves grass behind.' },
  VOTO_EM_ALTA,
]);
// que times entram em cada vídeo: [A, B]
const ELENCO = { 'como-jogavam': ['brasil70', 'barcelona11'], 'dois-duelos': ['brasil70', 'barcelona11'], 'holanda-74': ['holanda74'], 'barcelona-hoje': ['barcelona26'] };
module.exports = { VIDEOS, ELENCO };
