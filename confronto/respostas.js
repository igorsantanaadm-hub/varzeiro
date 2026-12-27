// ⚔️ Duelo automático: dois times no mesmo quadro (puro, sem internet). Um time ataca com um movimento pronto (movimentos.js) e o outro responde.
// Tudo é escrito como se o dono da jogada atacasse para cima; quando o dono é o time B, o código vira o campo.
const { MOVIMENTOS, PAPEIS, montarBloco, estadoBase, camisaDe, outro } = require('./movimentos');
const X = (l, x) => (l === 'dir' ? 100 - x : x);   // escrito para a esquerda do ataque
// Para cada movimento: o problema que ele cria (zona) e a resposta. "vai" = papéis de quem defende, no campo de quem ataca.
// A direita de quem defende fica na esquerda de quem ataca: o papel com "contra(l)" é o do mesmo lado do campo.
const contra = outro;
const RESPOSTAS = {
  centroavante_recua: { problema: 'se o zagueiro sai atrás do centroavante, abre um buraco nas costas dele', diz: 'o volante cuida do centroavante e os zagueiros não saem do lugar',
    zona: () => [34, 74, 32, 15], vai: () => ({ volante: [50, 68], zagueiro_dir: [40, 87], zagueiro_esq: [60, 87] }), olha: () => ['volante'] },
  centroavante_circula: { problema: 'o zagueiro não sabe se acompanha o centroavante ou guarda a área', diz: 'o volante cai para o lado e a dupla de zaga fica na área',
    zona: l => [X(l, 29) - 15, 56, 30, 16], vai: l => ({ volante: [X(l, 29), 72], zagueiro_dir: [40, 87], zagueiro_esq: [60, 87] }), olha: () => ['volante'] },
  ponta_ataca_espaco: { problema: 'o ponta aparece livre nas costas do lateral', diz: 'a defesa recua antes do passe e o lateral fecha por dentro',
    zona: l => [X(l, 30) - 15, 78, 30, 14], vai: l => ({ ['lateral_' + contra(l)]: [X(l, 24), 93], ['zagueiro_' + contra(l)]: [X(l, 42), 93], ['zagueiro_' + l]: [X(l, 60), 93] }), olha: l => ['lateral_' + contra(l), 'zagueiro_' + contra(l)] },
  pontas_por_dentro: { problema: 'são três atacantes por dentro contra dois zagueiros', diz: 'os laterais fecham por dentro e formam uma linha de quatro bem junta',
    zona: () => [28, 72, 44, 16], vai: () => ({ lateral_dir: [23, 89], zagueiro_dir: [41, 91], zagueiro_esq: [59, 91], lateral_esq: [77, 89] }), olha: () => ['lateral_dir', 'lateral_esq'] },
  ponta_abre_lateral: { problema: 'o lateral chega livre no corredor, porque o marcador foi atrás do ponta', diz: 'o ponta volta para acompanhar o lateral até o fim',
    zona: l => [X(l, 13) - 12, 66, 24, 24], vai: l => ({ ['ponta_' + contra(l)]: [X(l, 21), 86] }), olha: l => ['ponta_' + contra(l)] },
  laterais_sobem: { problema: 'os laterais viram mais dois homens no ataque', diz: 'os dois pontas voltam para marcar os laterais',
    zona: () => [2, 52, 96, 18], vai: () => ({ ponta_dir: [15, 71], ponta_esq: [85, 71] }), olha: () => ['ponta_dir', 'ponta_esq'] },
  volante_na_saida: { problema: 'sobra um homem livre na saída de bola', diz: 'o centroavante gruda no volante e os pontas apertam os zagueiros',
    zona: () => [22, 14, 56, 18], vai: () => ({ centroavante: [50, 36], ponta_dir: [30, 32], ponta_esq: [70, 32] }), olha: () => ['centroavante', 'ponta_dir', 'ponta_esq'] },
  linha_alta: { problema: 'sobra muito campo para o adversário atrás da defesa', diz: 'os pontas correm nas costas da defesa, com um passe longo', alerta: 1,
    zona: () => [12, 20, 76, 18], vai: () => ({ ponta_dir: [24, 30], ponta_esq: [76, 30], centroavante: [50, 52] }), olha: () => ['ponta_dir', 'ponta_esq'] },
  pressao_alta: { problema: 'quem sai jogando fica sem passe curto, apertado perto do próprio gol', diz: 'bola longa por cima da pressão, com os pontas abertos e o centroavante de referência',
    zona: () => [14, 66, 72, 24], vai: () => ({ centroavante: [50, 40], ponta_dir: [8, 44], ponta_esq: [92, 44] }), olha: () => ['centroavante', 'ponta_dir', 'ponta_esq'] },
  ponta_por_dentro: { problema: 'o lateral não sabe se vai atrás do ponta ou guarda o corredor', diz: 'o volante pega o ponta que veio para dentro, e o lateral guarda o lado',
    zona: l => [X(l, 34) - 14, 64, 28, 15], vai: l => ({ volante: [X(l, 34), 80], ['lateral_' + contra(l)]: [X(l, 13), 80] }), olha: l => ['volante', 'lateral_' + contra(l)] },
  lateral_por_dentro: { problema: 'aparece um homem a mais no meio, e ninguém está marcando', diz: 'o ponta daquele lado acompanha o lateral por dentro',
    zona: l => [X(l, 30) - 14, 50, 28, 15], vai: l => ({ ['ponta_' + contra(l)]: [X(l, 30), 66] }), olha: l => ['ponta_' + contra(l)] },
  lateral_sobe: { problema: 'fica dois contra um na beirada do campo', diz: 'o ponta volta com o lateral até o fim',
    zona: l => [X(l, 13) - 12, 70, 24, 22], vai: l => ({ ['ponta_' + contra(l)]: [X(l, 19), 88] }), olha: l => ['ponta_' + contra(l)] },
  meia_chega_na_area: { problema: 'a zaga já tem o centroavante para marcar, e o meia chega livre', diz: 'o volante corre junto com o meia até a área',
    zona: l => [X(l, 38) - 14, 78, 28, 14], vai: l => ({ volante: [X(l, 38), 80] }), olha: () => ['volante'] },
  recua_em_bloco: { problema: 'falta espaço por dentro', diz: 'os pontas abrem o campo e os laterais sobem por fora',
    zona: () => [8, 28, 84, 17], vai: () => ({ ponta_dir: [5, 32], ponta_esq: [95, 32], lateral_dir: [9, 60], lateral_esq: [91, 60] }), olha: () => ['ponta_dir', 'ponta_esq'] },
};
// time que defende, visto por quem ataca: mais junto e virado para o outro lado
const defendendo = time => Object.fromEntries(Object.entries(estadoBase(time)).map(([n, [x, y]]) => [n, [100 - x, 100 - (y < 10 ? 4 : y * 0.72)]]));
// ninguém em cima de ninguém: quem não foi mandado para um lugar é que sai
function afastar(estados, fixos) {
  const todos = Object.entries(estados).flatMap(([l, e]) => Object.keys(e).map(n => ({ id: l + n, p: e[n] })));
  for (let v = 0; v < 25; v++) for (const a of todos) for (const b of todos) {
    if (a === b || fixos.has(a.id) || Math.abs(a.p[0] - b.p[0]) >= 9 || Math.abs(a.p[1] - b.p[1]) >= 7.5) continue;
    const d = a.p[0] >= b.p[0] ? 2 : -2, preso = (a.p[0] >= 94 && d > 0) || (a.p[0] <= 6 && d < 0);
    if (preso) a.p[1] = Math.min(94, a.p[1] + 2); else a.p[0] += d;
  }
}
// dono = 'A' ou 'B'. Devolve { ataque, resposta }: dois blocos do vídeo. A resposta parte do desenho do ataque.
function montarDuelo(times, dono, movimento, lado = 'esq') {
  const rival = dono === 'A' ? 'B' : 'A', R = RESPOSTAS[movimento];
  if (!R || !MOVIMENTOS[movimento]) throw new Error('duelo sem resposta pronta: ' + movimento);
  const base = montarBloco(times[dono], { movimento, lado }, null, dono);
  const fixosAtaque = new Set(Object.keys(MOVIMENTOS[movimento].faz(lado).vai).map(p => dono + camisaDe(times[dono], p)));
  const e1 = { [dono]: base.estado[dono], [rival]: defendendo(times[rival]) };
  afastar(e1, new Set([...fixosAtaque, rival + times[rival].lugares[1], dono + times[dono].lugares[1]]));
  const e2 = { [dono]: Object.fromEntries(Object.entries(e1[dono]).map(([n, p]) => [n, p.slice()])), [rival]: Object.fromEntries(Object.entries(e1[rival]).map(([n, p]) => [n, p.slice()])) };
  const manda = R.vai(lado), fixos = new Set(Object.keys(e1[dono]).map(n => dono + n)), corre = [];
  for (const [papel, p] of Object.entries(manda)) { const n = String(camisaDe(times[rival], papel)); if (fixos.has(rival + n)) continue; e2[rival][n] = p.slice(); fixos.add(rival + n); corre.push(rival + n); }
  fixos.add(rival + times[rival].lugares[1]); afastar(e2, fixos);
  const olha = [...new Set(R.olha(lado).map(p => rival + camisaDe(times[rival], p)))], zona = R.zona(lado);
  const cam = base.cam.slice(); cam[2] = Math.min(cam[2], 1.25);
  const ataque = { ...base, estado: e1, zona, alerta: undefined, linhas: undefined, cam };
  const resposta = { tipo: 'quadro', estado: e2, dono: rival, cam, zona, bom: 1, olha, corre };
  const comparar = { tipo: 'compara', quadros: [{ estado: e1, dono, olha: base.olha.slice(0, 1), zona, alerta: 1, cam: [cam[0], zona[1] + zona[3] / 2, 1.3] }, { estado: e2, dono: rival, olha: olha.slice(0, 2), zona, bom: 1, cam: [cam[0], zona[1] + zona[3] / 2, 1.3] }] };
  return dono === 'A' ? { ataque, resposta, comparar } : { ataque: virar(ataque), resposta: virar(resposta), comparar: { ...comparar, quadros: comparar.quadros.map(virar) } };
}
// gira o campo 180 graus (o time B ataca para baixo)
const virar = b => ({ ...b, estado: Object.fromEntries(Object.entries(b.estado).map(([l, e]) => [l, Object.fromEntries(Object.entries(e).map(([n, [x, y]]) => [n, [100 - x, 100 - y]]))])),
  zona: b.zona && [100 - b.zona[0] - b.zona[2], 100 - b.zona[1] - b.zona[3], b.zona[2], b.zona[3]], cam: [100 - b.cam[0], 100 - b.cam[1], b.cam[2]] });
module.exports = { RESPOSTAS, montarDuelo, virar, PAPEIS };
