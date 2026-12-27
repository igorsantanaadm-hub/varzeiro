// 🧠 O duelo tático Brasil 70 x Barcelona 2011: onde cada jogador fica, o que aparece riscado no quadro e o que a voz diz.
// Não há placar nem lance inventado: cada time mostra o ponto forte e o outro mostra como poderia lidar com ele.
// Campo: x de 0 (esquerda) a 100; y de 0 (gol do Brasil, embaixo) a 100 (gol do Barcelona). A = Brasil, B = Barcelona.
const junta = (base, muda) => ({ A: { ...base.A, ...(muda.A || {}) }, B: { ...base.B, ...(muda.B || {}) } });

const INICIO = {
  A: { 1: [50, 4], 4: [86, 24], 2: [62, 16], 3: [38, 16], 16: [14, 22], 5: [62, 31], 8: [40, 31], 7: [84, 45], 9: [58, 46], 10: [42, 44], 11: [16, 44] },
  B: { 1: [50, 96], 2: [14, 77], 14: [38, 85], 3: [62, 85], 22: [86, 79], 16: [50, 73], 6: [34, 66], 8: [66, 66], 17: [16, 56], 10: [50, 57], 7: [84, 56] },
};
const FORMA_A = junta(INICIO, { A: { 11: [24, 35] } });                       // o 11 fecha no meio
const FORMA_B = junta(FORMA_A, { B: { 10: [50, 63], 2: [12, 66] } });         // o 10 sai da área, o lateral 2 sobe
// Barcelona com a bola no campo do Brasil: 16, 6, 8 e 10 contra 5, 8 e 11
const MEIO_4x3 = { A: { 1: [50, 3], 4: [88, 15], 2: [62, 14], 3: [38, 14], 16: [14, 14], 5: [61, 30], 8: [39, 30], 11: [22, 36], 7: [86, 50], 9: [50, 67], 10: [34, 61] },
  B: { 1: [50, 93], 14: [30, 73], 3: [68, 73], 22: [92, 64], 2: [8, 49], 16: [50, 53], 6: [31, 46], 8: [69, 45], 10: [50, 40], 17: [25, 21], 7: [76, 21] } };
const ZAGUEIRO_SAI = junta(MEIO_4x3, { A: { 3: [50, 30] } });
const BLOCO = junta(MEIO_4x3, { A: { 7: [84, 32], 5: [62, 30], 10: [50, 29], 8: [38, 30], 11: [18, 32] } });
const LATERAL_ALTO = junta(BLOCO, { B: { 2: [9, 44], 10: [50, 42] } });
const CONTRA = junta(LATERAL_ALTO, { A: { 11: [15, 72], 10: [38, 60], 9: [52, 65], 7: [80, 52] }, B: { 2: [9, 56], 17: [25, 30] } });
const COBERTURA = junta(CONTRA, { B: { 16: [50, 77], 14: [26, 80], 3: [70, 78], 6: [28, 57] } });
const ATAQUE_DIR = { A: { 1: [50, 6], 2: [60, 26], 3: [38, 26], 16: [16, 36], 4: [87, 36], 5: [63, 43], 8: [38, 50], 11: [22, 63], 10: [50, 63], 9: [40, 74], 7: [84, 63] },
  B: { 1: [50, 95], 2: [14, 77], 14: [38, 85], 3: [60, 87], 22: [84, 75], 16: [51, 74], 6: [34, 63], 8: [67, 58], 17: [9, 54], 10: [50, 50], 7: [78, 48] } };
const SETE_ENTRA = junta(ATAQUE_DIR, { A: { 7: [63, 74], 4: [87, 46] }, B: { 22: [73, 79] } });
const CORREDOR = junta(SETE_ENTRA, { A: { 4: [87, 72] } });
const PONTA_VOLTA = junta(CORREDOR, { B: { 7: [79, 66] } });

// marcas: zona [x, y, largura, altura] · conta [texto da bolha] · seta [de, até] · corre (quem deixa rastro) · gente em destaque
const blocos = [
  { tipo: 'gancho', pt: 'Como o Brasil de 70 lidaria com o Barcelona de 2011?', en: 'How would Brazil 70 handle Barcelona 2011?' },
  { tipo: 'quadro', estado: FORMA_A, dono: 0, olha: ['A11'], corre: ['A11'], linhas: ['A'], titulo: { pt: 'BRASIL: 4-3-3', en: 'BRAZIL: 4-3-3' },
    pt: 'O Brasil jogava no quatro três três. O 11 era ponta no papel, mas fechava no meio.', en: 'Brazil played a four three three. Number 11 was a winger on paper, but he tucked into midfield.' },
  { tipo: 'quadro', estado: FORMA_B, dono: 1, olha: ['B10'], corre: ['B10'], linhas: ['B'], titulo: { pt: 'BARCELONA: 4-3-3', en: 'BARCELONA: 4-3-3' },
    pt: 'O Barcelona também. Só que o 10, que seria o centroavante, sai da área.', en: 'So did Barcelona. But number 10, the centre forward on paper, leaves the box.' },
  { tipo: 'quadro', estado: MEIO_4x3, duelo: 1, dono: 1, olha: ['B16', 'B6', 'B8', 'B10'], zona: [15, 25, 63, 34], conta: [{ pt: '4 contra 3', en: '4 against 3' }, 1], titulo: { pt: 'O 10 QUE SOME', en: 'THE VANISHING 10' },
    pt: 'Primeiro duelo. Ele recua, e o meio vira quatro contra três.', en: 'First duel. He drops deep, and midfield becomes four against three.' },
  { tipo: 'quadro', estado: ZAGUEIRO_SAI, duelo: 1, dono: 1, olha: ['A3', 'B10'], corre: ['A3'], zona: [28, 6, 20, 15], alerta: 1, setas: [['B17', [38, 12]]], titulo: { pt: 'SE O ZAGUEIRO SEGUE...', en: 'IF THE DEFENDER FOLLOWS...' },
    pt: 'Se o zagueiro vai atrás, abre um buraco nas costas dele.', en: 'If a centre back follows him, a hole opens up behind.' },
  { tipo: 'quadro', estado: BLOCO, duelo: 1, dono: 0, resposta: 1, olha: ['A7', 'A5', 'A10', 'A8', 'A11'], corre: ['A7', 'A10'], zona: [11, 24, 80, 13], conta: [{ pt: '4-5-1', en: '4-5-1' }, 0], titulo: { pt: 'RESPOSTA DO BRASIL', en: "BRAZIL'S ANSWER" },
    pt: 'A resposta do Brasil: todo mundo volta, e só o 9 fica na frente. Agora são cinco no meio.', en: "Brazil's answer: everyone drops back, and only number 9 stays up. Now it is five in midfield." },
  { tipo: 'quadro', estado: LATERAL_ALTO, duelo: 2, dono: 0, olha: ['B2'], zona: [3, 58, 23, 32], alerta: 1, titulo: { pt: 'AS COSTAS DO LATERAL', en: 'BEHIND THE FULL BACK' },
    pt: 'Segundo duelo. O lateral 2 ataca o tempo todo, e deixa espaço atrás.', en: "Second duel. Right back number 2 is always attacking, and leaves space behind." },
  { tipo: 'quadro', estado: CONTRA, duelo: 2, dono: 0, olha: ['A8', 'A11'], corre: ['A11'], passe: ['A8', 'A11'], titulo: { pt: 'AS COSTAS DO LATERAL', en: 'BEHIND THE FULL BACK' },
    pt: 'Roubou a bola? O 8 lança, e o 11 corre bem ali.', en: 'Win the ball, and number 8 goes long, with 11 running right there.' },
  { tipo: 'quadro', estado: COBERTURA, duelo: 2, dono: 1, resposta: 1, bola: 'A11', olha: ['B16', 'B14', 'B3'], corre: ['B16', 'B14'], ligar: ['B14', 'B16', 'B3'], titulo: { pt: 'RESPOSTA DO BARCELONA', en: "BARCELONA'S ANSWER" },
    pt: 'A resposta do Barcelona: o 16 recua entre os zagueiros, e o 14 sai para cobrir o lado.', en: "Barcelona's answer: 16 drops between the centre backs, and 14 slides out to cover." },
  { tipo: 'quadro', estado: SETE_ENTRA, antes: ATAQUE_DIR, duelo: 3, dono: 0, bola: 'A10', olha: ['A7', 'B22'], corre: ['A7', 'B22'], titulo: { pt: 'A JOGADA DA FINAL DE 70', en: 'THE 1970 FINAL MOVE' },
    pt: 'Terceiro duelo: a jogada da final de 70. O 7 vem para dentro e puxa o marcador.', en: 'Third duel: the move from the 1970 final. Number 7 comes inside and drags his marker.' },
  { tipo: 'quadro', estado: CORREDOR, duelo: 3, dono: 0, olha: ['A4'], corre: ['A4'], passe: ['A10', 'A4'], titulo: { pt: 'A JOGADA DA FINAL DE 70', en: 'THE 1970 FINAL MOVE' },
    pt: 'E o lateral 4 chega livre no corredor.', en: 'And the right back, number 4, arrives free on the outside.' },
  { tipo: 'quadro', estado: PONTA_VOLTA, duelo: 3, dono: 1, resposta: 1, bola: 'A4', olha: ['B7'], corre: ['B7'], titulo: { pt: 'RESPOSTA DO BARCELONA', en: "BARCELONA'S ANSWER" },
    pt: 'O Barcelona só fecha essa porta se o ponta, o 7, voltar até o fim.', en: 'Barcelona only shuts that door if their winger, number 7, tracks all the way back.' },
  { tipo: 'cta', pt: 'Agora o técnico do Brasil é você. O zagueiro segue o 10, ou o time todo recua? Comenta A ou B, e diz por quê!', en: 'Now you coach Brazil. Follow number 10, or drop the whole team? Comment A or B, and tell us why!' },
];
const TELA = {
  pt: { como: 'COMO LIDARIA COM O', duelo: 'DUELO', tecnico: 'VOCÊ É O TÉCNICO', como10: 'Como parar o 10?', a: 'O ZAGUEIRO SEGUE', a2: 'aperta, mas abre buraco', b: 'O TIME TODO RECUA', b2: 'protege, mas ataca menos', comente: 'COMENTE A ou B', aviso: 'duelo imaginário' },
  en: { como: 'HOW WOULD THEY HANDLE', duelo: 'DUEL', tecnico: 'YOU ARE THE COACH', como10: 'How do you stop the 10?', a: 'DEFENDER FOLLOWS', a2: 'tight, but leaves a hole', b: 'WHOLE TEAM DROPS', b2: 'safe, but less attack', comente: 'COMMENT A or B', aviso: 'imaginary match-up' },
};
// a voz lê por extenso; a legenda mostra em algarismos
const naLegenda = f => f.replace(/quatro três três|four three three/, '4-3-3').replace('quatro contra três', '4 contra 3').replace('four against three', '4 against 3');
module.exports = { blocos, TELA, INICIO, naLegenda };
