// 📐 Movimentos prontos do quadro tático (puro, sem internet). Quem escolhe o movimento é o roteiro (ou a IA); quem desenha é o código:
// assim ninguém inventa posição. Campo: x de 0 (esquerda) a 100; y de 0 (embaixo, o gol do time) a 100. O time ataca para cima.
// Lugares de 1 a 11 = "formationPlace" da ESPN: cada formação sempre vem na mesma ordem (conferido em 100 escalações, 27/12/2026).
const LINHA4 = { 1: [50, 6], 2: [86, 30], 3: [14, 30], 5: [62, 20], 6: [38, 20] }, LINHA3 = { 1: [50, 6], 2: [87, 48], 3: [13, 48], 4: [28, 20], 5: [50, 17], 6: [72, 20], 7: [62, 42], 8: [38, 42] };
const BASES = {
  '4-3-3': { ...LINHA4, 4: [50, 38], 7: [66, 50], 8: [34, 50], 9: [50, 79], 10: [84, 72], 11: [16, 72] },
  '4-2-3-1': { ...LINHA4, 4: [38, 41], 8: [62, 41], 7: [84, 64], 10: [50, 60], 11: [16, 64], 9: [50, 80] },
  '4-1-4-1': { ...LINHA4, 4: [50, 36], 7: [85, 58], 8: [62, 52], 10: [38, 52], 11: [15, 58], 9: [50, 80] },
  '4-4-2': { ...LINHA4, 4: [61, 43], 8: [39, 43], 7: [85, 49], 11: [15, 49], 9: [40, 77], 10: [60, 77] },
  '4-2-4': { ...LINHA4, 4: [60, 42], 8: [40, 42], 7: [86, 70], 11: [14, 70], 9: [60, 80], 10: [40, 76] },
  '3-4-2-1': { ...LINHA3, 9: [50, 81], 10: [67, 65], 11: [33, 65] },
  '3-4-3': { ...LINHA3, 9: [50, 81], 10: [80, 70], 11: [20, 70] },
  '3-5-2': { ...LINHA3, 9: [40, 78], 10: [60, 78], 11: [50, 57] },
  '3-4-1-2': { ...LINHA3, 9: [50, 62], 10: [67, 80], 11: [33, 80] },
  '3-1-4-2': { ...LINHA3, 2: [87, 52], 3: [13, 52], 4: [50, 17], 5: [72, 20], 6: [28, 20], 8: [50, 36], 7: [63, 55], 11: [37, 55], 9: [68, 80], 10: [32, 80] },
};
// papel → lugar, em cada família de formação
const COMUM = { goleiro: 1, lateral_dir: 2, lateral_esq: 3, centroavante: 9 };
const PAPEIS = {
  '4-3-3': { ...COMUM, zagueiro_dir: 5, zagueiro_esq: 6, volante: 4, meia_dir: 7, meia_esq: 8, ponta_dir: 10, ponta_esq: 11 },
  '4-2-3-1': { ...COMUM, zagueiro_dir: 5, zagueiro_esq: 6, volante: 4, meia_dir: 8, meia_esq: 10, ponta_dir: 7, ponta_esq: 11 },
  '4-1-4-1': { ...COMUM, zagueiro_dir: 5, zagueiro_esq: 6, volante: 4, meia_dir: 8, meia_esq: 10, ponta_dir: 7, ponta_esq: 11 },
  '4-4-2': { ...COMUM, zagueiro_dir: 5, zagueiro_esq: 6, volante: 4, meia_dir: 4, meia_esq: 8, ponta_dir: 7, ponta_esq: 11 },
  '4-2-4': { ...COMUM, zagueiro_dir: 5, zagueiro_esq: 6, volante: 4, meia_dir: 4, meia_esq: 8, ponta_dir: 7, ponta_esq: 11 },
  '3-4-2-1': { ...COMUM, zagueiro_dir: 6, zagueiro_esq: 4, volante: 8, meia_dir: 7, meia_esq: 8, ponta_dir: 10, ponta_esq: 11 },
  '3-4-3': { ...COMUM, zagueiro_dir: 6, zagueiro_esq: 4, volante: 8, meia_dir: 7, meia_esq: 8, ponta_dir: 10, ponta_esq: 11 },
  '3-5-2': { ...COMUM, zagueiro_dir: 6, zagueiro_esq: 4, volante: 8, meia_dir: 7, meia_esq: 8, ponta_dir: 10, ponta_esq: 9 },
  '3-4-1-2': { ...COMUM, centroavante: 10, zagueiro_dir: 6, zagueiro_esq: 4, volante: 8, meia_dir: 7, meia_esq: 9, ponta_dir: 10, ponta_esq: 11 },
  '3-1-4-2': { ...COMUM, zagueiro_dir: 5, zagueiro_esq: 6, volante: 8, meia_dir: 7, meia_esq: 11, ponta_dir: 9, ponta_esq: 10 },
};
const TUDO = [50, 50, 1], outro = l => (l === 'dir' ? 'esq' : 'dir');

// Cada movimento devolve { vai: { papel: [x, y] }, ... } e o que riscar no quadro. "lado" = dir ou esq (visto de trás do time).
const X = (lado, x) => (lado === 'dir' ? 100 - x : x);   // escrito para a esquerda, espelhado para a direita
const MOVIMENTOS = {
  formacao: { diz: 'mostra a formação, com as linhas', faz: () => ({ vai: {}, linhas: 1, nota: 'formacao', cam: TUDO }) },
  centroavante_recua: { diz: 'o centroavante sai da área e busca a bola no meio (falso 9)', faz: () => ({ vai: { centroavante: [50, 59] }, olha: ['centroavante'], zona: [36, 72, 28, 17], bola: 'centroavante', cam: [50, 62, 1.2] }) },
  centroavante_circula: { diz: 'o centroavante cai para um dos lados do ataque', faz: l => ({ vai: { centroavante: [X(l, 29), 63] }, olha: ['centroavante'], zona: [36, 72, 28, 17], bola: 'centroavante', cam: [50, 64, 1.2] }) },
  ponta_ataca_espaco: { diz: 'o ponta corre nas costas da defesa e recebe o passe do centroavante', faz: l => ({ vai: { ['ponta_' + l]: [X(l, 30), 88] }, olha: ['centroavante', 'ponta_' + l], passe: ['centroavante', 'ponta_' + l], cam: [X(l, 42), 72, 1.35] }) },
  pontas_por_dentro: { diz: 'os dois pontas entram para o meio do ataque', faz: () => ({ vai: { ponta_dir: [66, 81], ponta_esq: [34, 81] }, olha: ['ponta_dir', 'ponta_esq'], cam: [50, 68, 1.25] }) },
  ponta_abre_lateral: { diz: 'o ponta vem para dentro e solta o lateral no corredor', faz: l => ({ vai: { ['ponta_' + l]: [X(l, 33), 73], ['lateral_' + l]: [X(l, 12), 80] }, olha: ['ponta_' + l, 'lateral_' + l], passe: ['ponta_' + l, 'lateral_' + l], cam: [X(l, 36), 64, 1.3] }) },
  laterais_sobem: { diz: 'os dois laterais sobem juntos', faz: () => ({ vai: { lateral_dir: [89, 61], lateral_esq: [11, 61] }, olha: ['lateral_dir', 'lateral_esq'], cam: [50, 52, 1.05] }) },
  volante_na_saida: { diz: 'o volante encosta nos zagueiros para começar a jogada, e os meias sobem', faz: () => ({ vai: { volante: [50, 26], zagueiro_dir: [68, 21], zagueiro_esq: [32, 21], meia_dir: [66, 57], meia_esq: [34, 57] }, olha: ['volante', 'meia_dir', 'meia_esq'], ligar: ['zagueiro_esq', 'volante', 'zagueiro_dir'], bola: 'volante', cam: [50, 38, 1.15] }) },
  meia_persegue: { diz: 'um meia marca o craque adversário no campo dele', faz: l => ({ vai: { ['meia_' + l]: [X(l, 30), 85] }, olha: ['meia_' + l], cam: [50, 68, 1.2] }) },
  linha_alta: { diz: 'o time todo sobe e a defesa fica perto do meio-campo; sobra campo nas costas', faz: () => ({ vai: { zagueiro_dir: [61, 44], zagueiro_esq: [39, 44], lateral_dir: [86, 47], lateral_esq: [14, 47], volante: [50, 57], meia_dir: [66, 65], meia_esq: [34, 65], goleiro: [50, 15] }, olha: ['zagueiro_dir', 'zagueiro_esq', 'lateral_dir', 'lateral_esq'], zona: [12, 20, 76, 18], alerta: 1, cam: [50, 40, 1.05] }) },
  pressao_alta: { diz: 'sem a bola, o time aperta lá na frente, no campo do adversário, para roubar a bola', faz: () => ({ vai: { centroavante: [50, 86], ponta_dir: [76, 83], ponta_esq: [24, 83], meia_dir: [64, 68], meia_esq: [36, 68], volante: [50, 56] }, olha: ['centroavante', 'ponta_dir', 'ponta_esq'], zona: [14, 62, 72, 26], cam: [50, 70, 1.15] }) },
  ponta_por_dentro: { diz: 'o ponta sai da beirada e vem jogar pelo meio, perto da área', faz: l => ({ vai: { ['ponta_' + l]: [X(l, 34), 71] }, olha: ['ponta_' + l], bola: 'ponta_' + l, cam: [X(l, 38), 66, 1.3] }) },
  lateral_por_dentro: { diz: 'o lateral sai da beirada e vira meio-campista na hora de atacar', faz: l => ({ vai: { ['lateral_' + l]: [X(l, 30), 57] }, olha: ['lateral_' + l], bola: 'lateral_' + l, cam: [X(l, 38), 50, 1.25] }) },
  lateral_sobe: { diz: 'só um dos laterais sobe até a linha de fundo, por fora', faz: l => ({ vai: { ['lateral_' + l]: [X(l, 9), 84] }, olha: ['lateral_' + l], bola: 'lateral_' + l, cam: [X(l, 34), 66, 1.25] }) },
  meia_chega_na_area: { diz: 'um meia chega de trás e aparece dentro da área para finalizar', faz: l => ({ vai: { ['meia_' + l]: [X(l, 38), 89] }, olha: ['meia_' + l], cam: [50, 72, 1.25] }) },
  recua_em_bloco: { diz: 'sem a bola, o time RECUA para o próprio campo, fecha os espaços atrás e só o centroavante fica na frente', faz: () => ({ vai: { ponta_dir: [84, 40], ponta_esq: [16, 40], meia_dir: [66, 36], meia_esq: [34, 36], volante: [50, 33], lateral_dir: [84, 21], lateral_esq: [16, 21], zagueiro_dir: [61, 16], zagueiro_esq: [39, 16], centroavante: [50, 62] }, olha: ['ponta_dir', 'ponta_esq'], zona: [8, 28, 84, 17], cam: [50, 38, 1.1] }) },
};

// time = { formacao, lugares: { 1: camisa, ... 11: camisa } }
const camisaDe = (time, papel) => time.lugares[PAPEIS[time.formacao][papel]];
const estadoBase = time => Object.fromEntries(Object.entries(BASES[time.formacao]).map(([lugar, p]) => [time.lugares[lugar], p.slice()]));
// quem não foi movido sai de lado se alguém chegou em cima dele
function separar(estado, fixos) {
  for (let v = 0; v < 12; v++) for (const n in estado) for (const m in estado) {
    if (n === m || fixos.has(n)) continue;
    const [a, b] = [estado[n], estado[m]];
    if (Math.abs(a[0] - b[0]) < 9 && Math.abs(a[1] - b[1]) < 9) a[0] = Math.min(94, Math.max(6, a[0] + (a[0] >= b[0] ? 3 : -3)));
  }
  return estado;
}
// linhas da formação (defesa, meio, ataque), pelo y da base; o vídeo liga cada linha da esquerda para a direita
function linhasDe(time, l = 'A') {
  const base = estadoBase(time), faixas = time.formacao.split('-').map(Number), ordem = Object.keys(base).filter(n => n !== String(time.lugares[1])).sort((a, b) => base[a][1] - base[b][1]);
  // no 4-3-3 os 3 do meio têm alturas diferentes: por isso corta pela quantidade de cada faixa, não pela altura
  return faixas.map(q => ordem.splice(0, q).sort((a, b) => base[a][0] - base[b][0]).map(n => l + n));
}

// passo = { movimento, lado?, continua?, pt, en } → bloco do vídeo. "continua": parte de onde o passo anterior terminou.
function montarBloco(time, passo, anterior, l = 'A') {
  const m = MOVIMENTOS[passo.movimento];
  if (!m) throw new Error('movimento que não existe: ' + passo.movimento);
  const d = m.faz(passo.lado || 'esq'), estado = passo.continua && anterior ? Object.fromEntries(Object.entries(anterior[l]).map(([n, p]) => [n, p.slice()])) : estadoBase(time);
  const f = papel => l + camisaDe(time, papel), fixos = new Set();
  for (const [papel, p] of Object.entries(d.vai)) { const n = String(camisaDe(time, papel)); if (!fixos.has(n)) { estado[n] = p.slice(); fixos.add(n); } }
  separar(estado, fixos);
  const nomes = lista => [...new Set((lista || []).map(f))];
  return { tipo: 'quadro', estado: { [l]: estado }, dono: l, cam: d.cam, zona: d.zona, alerta: d.alerta, linhas: d.linhas, nota: d.nota === 'formacao' ? time.formacao : passo.nota,
    olha: nomes((d.olha || []).concat((passo.destaca || []))), corre: Object.keys(d.vai).length <= 5 ? nomes(Object.keys(d.vai)) : [], passe: d.passe && nomes(d.passe), ligar: d.ligar && nomes(d.ligar), bola: d.bola && f(d.bola), pt: passo.pt, en: passo.en };
}
// roteiro inteiro de um time só: [capa ou bloco pronto | passo] → blocos
function montarApresentacao(time, passos) {
  let ultimo = null;
  return passos.map(p => { if (!p.movimento) return p; const b = montarBloco(time, p, ultimo); ultimo = b.estado; return b; });
}
module.exports = { BASES, PAPEIS, MOVIMENTOS, montarBloco, montarApresentacao, linhasDe, camisaDe, estadoBase, outro };
