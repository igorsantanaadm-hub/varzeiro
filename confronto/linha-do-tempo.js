// 🕰️ "Mesmo técnico, vários desenhos" (31/12/2026, ideia do Igor): um jogo por ano, e o quadro se remonta a cada ano (puro, sem internet).
// Só afirma o que a ESPN dá: escalação e lugar de cada um naquele jogo. Nada sobre como o time se movia.
const { estadoBase, montarBloco } = require('./movimentos');
const letra = i => 'ABCDEFG'[i];

// formação → quem ganha destaque (lugares da ESPN) e o que dá para dizer dela; {4} = o nome de quem está no lugar 4
const DESTAQUES = {
  '4-3-3': [[11, 9, 10], 'três na frente: {11} na esquerda, {9} no centro e {10} na direita'],
  '4-2-3-1': [[4, 8, 10], '{4} e {8} lado a lado na frente da zaga, e {10} de meia, atrás do centroavante {9}'],
  '4-1-4-1': [[4, 9], '{4} sozinho na frente da zaga, e {9} sozinho no ataque'],
  '4-4-2': [[9, 10], 'duas linhas de quatro, e a dupla de ataque com {9} e {10}'],
  '4-2-4': [[9, 10], 'quatro na frente, com {9} e {10} no centro do ataque'],
  '3-4-2-1': [[9, 10, 11], 'três zagueiros, {9} na frente, com {10} e {11} logo atrás'],
  '3-4-3': [[11, 9, 10], 'três zagueiros e três na frente: {11} na esquerda, {9} no centro e {10} na direita'],
  '3-5-2': [[9, 10], 'três zagueiros, cinco no meio, e a dupla de ataque com {9} e {10}'],
  '3-4-1-2': [[9, 10, 11], 'três zagueiros, {9} de meia, e a dupla de ataque com {10} e {11}'],
  '3-1-4-2': [[8, 9, 10], 'três zagueiros, {8} sozinho na frente deles, e a dupla de ataque com {9} e {10}'],
};
const descrever = t => DESTAQUES[t.formacao][1].replace(/\{(\d+)\}/g, (_, l) => t.jogadores[t.lugares[l]].nome);
// de onde cada um sai: do lugar que era dele, no desenho do ano anterior
function partida(times, i) {
  if (!i) return undefined;
  const a = times[i - 1], ea = estadoBase(a);
  return { [letra(i)]: Object.fromEntries(Object.entries(times[i].lugares).map(([l, n]) => [n, ea[a.lugares[l]]])) };
}
const blocoDoAno = (times, i) => ({ ...montarBloco(times[i], { movimento: 'formacao' }, null, letra(i)), antes: partida(times, i), olha: DESTAQUES[times[i].formacao][0].map(l => letra(i) + times[i].lugares[l]) });
// o final: um campinho por ano que ficou no vídeo
const blocoFinal = (times, quais) => ({ tipo: 'anos', itens: quais.map(i => ({ dono: letra(i), ano: String(times[i].ano), estado: estadoBase(times[i]) })) });
module.exports = { DESTAQUES, letra, descrever, blocoDoAno, blocoFinal };
