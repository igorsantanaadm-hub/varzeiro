// Testes de robo/datas.js (notícia velha), sem chave e sem internet. IGUAL no VARzeiro e no Giro 60; quem chama é o teste.js.
const assert = require('assert'), dt = require('./datas'), r = require('./regras');
const ok = nome => console.log('✅ datas: ' + nome);
const agora = Date.parse('2027-01-01T13:37:00Z'), dia = t => new Date(t).toISOString().slice(0, 10);

// 1. os dois primeiros são reais (V270101-1): o feed disse 30/12/2026
const folha = { titulo: 'Palmeiras cai diante do Atlético-PR - 29/08/2013 - Esporte - Folha de S.Paulo', url: 'https://www1.folha.uol.com.br/esporte/2013/08/1333682-palmeiras.shtml', data: 'Wed, 30 Dec 2026 07:09:00 GMT' };
assert.strictEqual(dia(dt.dataReal(folha)), '2013-08-29');
assert.strictEqual(dia(dt.dataReal({ titulo: 'x', url: 'https://g1.globo.com/am/noticia/2026/12/30/bombeiros.ghtml', data: 'Thu, 31 Dec 2026 01:00:00 GMT' })), '2026-12-30');
assert.strictEqual(dia(dt.dataReal({ titulo: 'x', url: 'https://teletime.com.br/27/11/2026/pirataria' })), '2026-11-27');
assert.strictEqual(dt.dataEscrita({ titulo: 'Prazo do IPVA vai até 10/01/2020 em SP', url: 'https://site.com/ipva-2020' }), 0, 'data no meio do título é assunto, não publicação');
const nova = { titulo: 'Endrick sofre fratura no pé', url: 'https://x.com.br/endrick', data: 'Wed, 30 Dec 2026 14:00:00 GMT' }, semData = { titulo: 'Sem data', url: 'https://x.com.br/a' };
assert.deepStrictEqual(dt.semVelhas([folha, nova, semData], 15, agora), [nova, semData]);
ok('a data escrita na matéria vale mais que a do buscador');

// 2. data do fato
assert.ok(dt.fatoVelho('06/12/2026', 10, agora) && !dt.fatoVelho('30/12/2026', 10, agora) && !dt.fatoVelho('ontem à noite', 10, agora) && !dt.fatoVelho('', 10, agora));
assert.ok(!dt.fatoVelho('10/12/2026 a 30/12/2026', 10, agora), 'período vale pelo fim');
ok('fato com mais de 10 dias é velho; sem data completa, não julga');

// 3. o que o canal já contou
const nt = (assunto, fato, data) => ({ assunto, manchete: assunto, checagem: { fato_central: fato, data_do_fato: data } });
const antiga = nt('Palmeiras leva R$ 96 milhões e conquista a Copa do Brasil', 'O Palmeiras conquistou o título da Copa do Brasil de 2026 ao vencer o Grêmio por 2 a 1 em jogo único em Brasília.', '06/12/2026');
const penta = nt('Palmeiras conquista o penta e altera vagas na Copa do Brasil', 'O Palmeiras conquistou o pentacampeonato da Copa do Brasil ao vencer o Grêmio por 2 a 1.', '30/12/2026');
const outra = nt('Endrick sofre fratura', 'O atacante Endrick sofreu uma fratura no pé e passará por cirurgia, informou o Real Madrid.', '30/12/2026');
const pautas = [{ id: 'V261224-1', status: 'video_aprovado', formato: 'giro', criada_em: '2026-12-24T13:37:00Z', noticias: [antiga] },
  { id: 'V261228-9', status: 'descartada', formato: 'giro', criada_em: '2026-12-28T13:37:00Z', noticias: [outra] }];
const ja = dt.jaNoCanal(pautas, penta.assunto, dt.parecido(r), { agora });
assert.deepStrictEqual(ja.map(x => x.pauta), ['V261224-1'], 'pauta descartada não conta');
assert.ok(dt.jaContado(penta.checagem.fato_central, ja, r.chaves) && !dt.jaContado(outra.checagem.fato_central, ja, r.chaves));
assert.ok(/06\/12\/2026/.test(dt.pedidoDatas(ja)) && /24\/12\/2026/.test(dt.pedidoDatas(ja)) && !/JÁ CONTOU/.test(dt.pedidoDatas([])));
ok('reconhece o fato que o canal já contou e avisa o checador');

// 4. o resumo da semana não repete
const semana = [penta, outra].map((n, i) => Object.assign({}, n, { n: i + 1, _dia: '2027-01-01T13:37:00Z' }));
assert.ok(/V261224-1/.test(dt.velhaNoResumo(semana[0], pautas, r)) && dt.velhaNoResumo(semana[1], pautas, r) === '');
assert.ok(/fato de/.test(dt.velhaNoResumo(Object.assign({}, antiga, { _dia: '2026-12-24T13:37:00Z' }), [], r)));
const fica = require('./semana').semVelhas([Object.assign({}, antiga, { n: 1, _dia: '2026-12-24T13:37:00Z' }), semana[1]], []);
assert.ok(fica.length === 1 && fica[0].n === 1 && /Endrick/.test(fica[0].manchete));
ok('o resumo da semana deixa de fora o fato velho e renumera');
