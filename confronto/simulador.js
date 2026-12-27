// ⚽ Simulador de partidas fictícias: das notas ao placar. Tudo é conta e sorteio; nenhuma IA decide o resultado.
// A semente é o nome do confronto + o número da edição: o mesmo jogo sempre dá o mesmo resultado (dá para conferir).

// Sorteio com semente (mulberry32)
function sorteio(texto) {
  let h = 1779033703;
  for (const l of String(texto)) h = Math.imul(h ^ l.codePointAt(0), 3432918353), h = (h << 13) | (h >>> 19);
  return () => { h = (h + 0x6D2B79F5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// NOTAS de 50 a 99.
// Ataque e defesa: calculados. Comparam os gols do time com a média da competição DELE, para juntar épocas diferentes.
//   75 = time médio da competição · cada vez que o time faz o dobro da média (ou leva a metade), +17 pontos.
// Meio e goleiro: não há estatística comparável de 1970, então são "nota da casa" (opinião, em times.json). É o que o público discute.
function notas(time) {
  const d = time.dados, media = d.media_gols_por_jogo / 2, lim = x => Math.round(Math.max(50, Math.min(99, x)));
  return {
    ataque: lim(75 + 17 * Math.log2(d.gols_pro / d.jogos / media)),
    meio: time.notas_da_casa.meio,
    defesa: lim(75 - 17 * Math.log2(d.gols_contra / d.jogos / media)),
    goleiro: time.notas_da_casa.goleiro,
  };
}

const CHANCES_POR_MINUTO = 0.27;  // ~24 finalizações por jogo, somando os dois
const CHANCE_DE_GOL = 0.11;       // com ataque, defesa e goleiro empatados
const pesado = (lista, peso, r) => { let x = r() * lista.reduce((s, i) => s + peso(i), 0); for (const i of lista) if ((x -= peso(i)) < 0) return i; return lista[lista.length - 1]; };

// Joga 90 minutos. Regras do canal: campo neutro e preparo físico igual (senão o futebol moderno venceria só no fôlego).
function jogar(a, b, semente) {
  const r = sorteio(semente), times = [a, b], n = times.map(notas), placar = [0, 0], lances = [];
  const posseA = 1 / (1 + Math.pow(2, (n[1].meio - n[0].meio) / 10));
  for (let min = 1; min <= 90; min++) {
    if (r() >= CHANCES_POR_MINUTO) continue;
    const t = r() < posseA ? 0 : 1, o = 1 - t;                      // o meio-campo decide quem cria a chance
    const forca = (n[t].ataque - n[o].defesa) * 0.6 + (85 - n[o].goleiro) * 0.4;
    const p = Math.min(0.5, CHANCE_DE_GOL * Math.pow(2, forca / 24));
    const x = r(), tipo = x < p ? 'gol' : x < p + 0.03 ? 'trave' : x < p + 0.37 ? 'defesa' : 'fora';
    const linha = times[t].jogadores.slice(1);
    const autor = pesado(linha, j => j.gols + 0.3, r);              // quem fez mais gols de verdade finaliza mais
    const passe = pesado(linha.filter(j => j !== autor), j => j.y, r);   // quem joga mais à frente dá mais o último passe
    const inicio = pesado(linha.filter(j => j !== autor && j !== passe), j => 60 - j.y, r);
    if (tipo === 'gol') placar[t]++;
    lances.push({ min, time: t, tipo, autor: autor.n, passe: passe.n, inicio: inicio.n, canto: r() < 0.5 ? -1 : 1, placar: placar.slice() });
  }
  return { placar, lances, notas: n };
}

// Repete o confronto muitas vezes: a chance de cada time (em %)
function muitas(a, b, semente, vezes = 1000) {
  const s = { a: 0, empate: 0, b: 0, gols: 0 };
  for (let i = 0; i < vezes; i++) { const { placar: [x, y] } = jogar(a, b, semente + ' sim ' + i); s[x > y ? 'a' : x < y ? 'b' : 'empate']++; s.gols += x + y; }
  const a100 = Math.round(s.a / vezes * 100), b100 = Math.round(s.b / vezes * 100);
  return { a: a100, b: b100, empate: 100 - a100 - b100, media_gols: +(s.gols / vezes).toFixed(2) };
}

// Lances que entram no vídeo: todos os gols (até o máximo) e, se faltar, os quase-gols. O último gol nunca fica de fora.
function melhores(lances, max = 4) {
  const gols = lances.filter(l => l.tipo === 'gol');
  let lista = gols.length > max ? gols.slice(0, max - 1).concat(gols[gols.length - 1]) : gols;
  for (const tipo of ['trave', 'defesa']) for (const l of lances) if (lista.length < Math.min(3, max) && l.tipo === tipo) lista = lista.concat(l);
  return lista.sort((x, y) => x.min - y.min);
}
module.exports = { sorteio, notas, jogar, muitas, melhores };
