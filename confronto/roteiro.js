// 📝 Roteiro da partida, em português e inglês. Escrito pelo CÓDIGO a partir da simulação (nenhuma IA muda o resultado).
// Cada bloco vira um pedaço de narração e uma cena. Os jogadores são citados só pelo número da camisa.
const T = {
  pt: {
    gancho: (a, b) => `${a.nome.pt} contra ${b.nome.pt}. Quem ganha?`,
    palpite: 'Comenta o seu placar agora, antes do primeiro gol!',
    notas: { ataque: 'no ataque', meio: 'no meio', defesa: 'na defesa', goleiro: 'no gol' }, e: ' e ',
    vantagem: (x, l1, y, l2) => `${x} é melhor ${l1}. ${y} é melhor ${l2}.`, tudo: x => `${x} é melhor em tudo.`,
    regra: 'O computador sorteia cada lance. Rola a bola!',
    comeca: [(t, l) => `Minuto ${l.min}. ${t} sai com o ${l.inicio}, que toca no ${l.passe}, e a bola chega no camisa ${l.autor}.`,
      (t, l) => `Minuto ${l.min}. ${t} vem trocando passes. Do ${l.inicio} para o ${l.passe}, e dele para o camisa ${l.autor}.`,
      (t, l) => `Minuto ${l.min}, o jogo pega fogo! O ${l.inicio} acha o ${l.passe}, que deixa o camisa ${l.autor} na boa.`],
    gol: ['Gol! Bola no canto, sem chance para o goleiro!', 'Gol! Bateu firme e saiu para o abraço!', 'Gol! Que pancada!'],
    empatou: 'Gol! Tudo igual de novo!', trave: ['Na trave! Essa fez barulho!'], defesa: ['Que defesa! O goleiro foi buscar!'],
    fim: (a, b, p) => `Fim de jogo: ${p[0]} a ${p[1]}!`,
    chances: (a, b, s) => { const f = s.a > s.b ? [a, s.a] : [b, s.b]; return `Em mil simulações, ${f[0].falado.pt} vence ${f[1]} por cento.`; },
    cta: e => (e ? 'Agora você desempata! ' : 'Não concordou? ') + 'Comenta uma nota que você mudaria. A mais pedida vale na revanche!',
    tela: { vs: 'x', quem: 'QUEM GANHA?', palpite: 'SEU PLACAR?', notas: 'AS NOTAS', ataque: 'ATAQUE', meio: 'MEIO', defesa: 'DEFESA', goleiro: 'GOLEIRO', gol: 'GOOOL!', trave: 'NA TRAVE!',
      salvou: 'DEFENDEU!', fim: 'FIM DE JOGO', mil: 'EM 1.000 SIMULAÇÕES', empate: 'EMPATE', mude: 'MUDE 1 NOTA', desempata: 'VOCÊ DESEMPATA', comente: 'COMENTE ASSIM:', revanche: 'A MAIS PEDIDA VALE NA REVANCHE', sim: 'partida simulada' },
  },
  en: {
    gancho: (a, b) => `${a.nome.en} against ${b.nome.en}. Who wins?`,
    palpite: 'Drop your score in the comments, before the first goal!',
    notas: { ataque: 'in attack', meio: 'in midfield', defesa: 'in defence', goleiro: 'in goal' }, e: ' and ',
    vantagem: (x, l1, y, l2) => `${x} is better ${l1}. ${y} is better ${l2}.`, tudo: x => `${x} is better everywhere.`,
    regra: 'The computer rolls the dice on every play. Kick off!',
    comeca: [(t, l) => `Minute ${l.min}. ${t} starts with number ${l.inicio}, on to number ${l.passe}, and it falls to number ${l.autor}.`,
      (t, l) => `Minute ${l.min}. ${t} passes it around. From ${l.inicio} to ${l.passe}, and through to number ${l.autor}.`,
      (t, l) => `Minute ${l.min}, and it is heating up! Number ${l.inicio} finds number ${l.passe}, who sets up number ${l.autor}.`],
    gol: ['Goal! Right in the corner, no chance for the keeper!', 'Goal! Hit hard, and off to celebrate!', 'Goal! What a strike!'],
    empatou: 'Goal! We are level again!', trave: ['Off the post! You could hear that one!'], defesa: ['What a save! The keeper got there!'],
    fim: (a, b, p) => (p[0] === p[1] ? `Full time: ${p[0]} all!` : `Full time: ${p[0]} to ${p[1]}!`),
    chances: (a, b, s) => { const f = s.a > s.b ? [a, s.a] : [b, s.b]; return `In a thousand simulations, ${f[0].falado.en} wins ${f[1]} percent.`; },
    cta: e => (e ? 'Now you break the tie! ' : 'Not convinced? ') + 'Comment one rating you would change. The top pick counts in the rematch!',
    tela: { vs: '-', quem: 'WHO WINS?', palpite: 'YOUR SCORE?', notas: 'THE RATINGS', ataque: 'ATTACK', meio: 'MIDFIELD', defesa: 'DEFENCE', goleiro: 'KEEPER', gol: 'GOOOAL!', trave: 'OFF THE POST!',
      salvou: 'SAVED!', fim: 'FULL TIME', mil: 'IN 1,000 SIMULATIONS', empate: 'DRAW', mude: 'CHANGE 1 RATING', desempata: 'YOU BREAK THE TIE', comente: 'COMMENT LIKE THIS:', revanche: 'TOP PICK COUNTS IN THE REMATCH', sim: 'simulated match' },
  },
};
const maiuscula = s => s[0].toUpperCase() + s.slice(1);

// → [{ tipo, fala, lance? }]
function escrever(a, b, jogo, chances, lances, idioma) {
  const t = T[idioma], n = jogo.notas, times = [a, b], campos = ['ataque', 'meio', 'defesa', 'goleiro'];
  const lista = q => { const l = campos.filter(q).map(c => t.notas[c]); return l.length > 1 ? l.slice(0, -1).join(', ') + t.e + l[l.length - 1] : l[0]; };
  const mA = lista(c => n[0][c] > n[1][c]), mB = lista(c => n[1][c] > n[0][c]), nome = x => maiuscula(x.falado[idioma]);
  const blocos = [{ tipo: 'gancho', fala: t.gancho(a, b) }, { tipo: 'palpite', fala: t.palpite },
    { tipo: 'notas', fala: mA && mB ? t.vantagem(nome(a), mA, nome(b), mB) : t.tudo(nome(mA ? a : b)) }, { tipo: 'regra', fala: t.regra }];
  let gols = 0;
  lances.forEach((l, i) => {
    blocos.push({ tipo: 'jogada', lance: l, fala: t.comeca[i % t.comeca.length](nome(times[l.time]), l) });
    const frase = l.tipo === 'gol' ? (l.placar[0] === l.placar[1] ? t.empatou : t.gol[gols++ % t.gol.length]) : t[l.tipo][0];
    blocos.push({ tipo: 'chute', lance: l, fala: frase });
  });
  blocos.push({ tipo: 'fim', fala: t.fim(a, b, jogo.placar) + ' ' + t.chances(a, b, chances) });
  blocos.push({ tipo: 'cta', fala: t.cta(jogo.placar[0] === jogo.placar[1]) });
  return blocos;
}
module.exports = { T, escrever };
