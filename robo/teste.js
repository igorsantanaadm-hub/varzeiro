// ✅ Testes do Robô VARzeiro — rodam sem internet e sem chaves. Rodar: npm test
// Se um teste falhar, o workflow para antes de rodar o robô.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const c = require('./comum');
const r = require('./regras');
const agd = require('./agenda');
const k = require('./cliques');
const pa = require('./pautas');
const pr = require('./producao');
const vz = require('./voz');
const v = require('./visual');
const ft = require('./fotos');
const rt = require('./rotina');

let n = 0;
const t = (nome, f) => { f(); n++; console.log('✅ ' + nome); };
require('./cotas').CONFIG.ligado = false;   // os testes nunca mexem no dados/cotas.json de verdade
// Os testes do MOTOR (herdados do Giro 60) usam 2 edições de exemplo (manhã 7h30 e noite 18h30), validade de 9 h e
// categoria 25: assim testam a lógica, não o horário do canal. O config de verdade do VARzeiro é testado à parte.
const cfgReal = c.lerConfig();
const cfg = { ...cfgReal, edicoes: [{ nome: 'manhã', publica: '07:30' }, { nome: 'noite', publica: '18:30' }],
  validade_horas: 9, youtube_categoria: '25' };

// ------------------------------------------------------------------ um giro de exemplo (3 notícias)
const fonte = (n, dominio, titulo, trecho) => ({ n, dominio, url: 'https://' + dominio + '/materia-' + n, titulo, trecho, completo: '' });
function noticiaTeste(num, editoria, assunto, fontes) {
  return { n: num, manchete: assunto, veiculo: 'g1', link: 'https://g1.globo.com/x', assunto, editoria, nota: 8, fontes,
    checagem: { fato_central: assunto + '.', ressalvas: '', lados: '', data_do_fato: 'hoje', veredito: 'PASSA', motivo: '',
      afirmacoes: [{ texto: assunto, status: 'CONFIRMADO', fontes: fontes.map(f => f.n) }] } };
}
function pautaTeste() {
  const noticias = [
    noticiaTeste(1, 'economia', 'Inflação de outubro fica em 0,4%', [fonte(1, 'g1.globo.com', 'Inflação de outubro é de 0,4%', 'O IPCA subiu 0,4% em outubro, segundo o IBGE.'),
      fonte(2, 'folha.uol.com.br', 'IPCA de outubro: 0,4%', 'A inflação oficial ficou em 0,4% no mês.')]),
    noticiaTeste(2, 'política', 'Senado aprova projeto da reforma do setor elétrico', [fonte(1, 'agenciabrasil.ebc.com.br', 'Senado aprova reforma elétrica', 'Placar de 52 a 18.'),
      fonte(2, 'senado.leg.br', 'Plenário aprova reforma do setor elétrico', 'O projeto teve 52 votos favoráveis.')]),
    noticiaTeste(3, 'esportes', 'Seleção vence amistoso por 2 a 0', [fonte(1, 'ge.globo.com', 'Seleção vence por 2 a 0', 'Gols no segundo tempo.'),
      fonte(2, 'cnnbrasil.com.br', 'Brasil bate rival por 2 a 0', 'Vitória no amistoso.')]),
  ];
  return {
    id: 'V261124-1', criada_em: '2026-11-24T08:37:00.000Z', status: 'aguardando', categoria: 'giro',
    edicao: { nome: 'manhã', texto: '07:30', publicar_em: '2026-11-24T10:30:00.000Z' }, vence_em: '2026-11-24T17:37:00.000Z',
    tema: 'teste', noticias, duracao_estimada: 50, alertas: [], historico: [],
    roteiro: {
      gancho_fala: 'Inflação desacelera: zero vírgula quatro por cento em outubro.', gancho_tela: 'Giro da manhã',
      cenas: [
        { noticia: 1, editoria: 'economia', fala: 'A inflação de outubro ficou em zero vírgula quatro por cento, segundo o IBGE. É a menor taxa para o mês em três anos.', tela: 'Inflação de outubro: 0,4%', imagem_prompt: 'supermarket shelves prices' },
        { noticia: 2, editoria: 'política', fala: 'O Senado aprovou a reforma do setor elétrico por cinquenta e dois votos a dezoito. O texto segue para a Câmara.', tela: 'Senado aprova reforma elétrica', imagem_prompt: 'power lines sunset' },
        { noticia: 3, editoria: 'esportes', fala: 'A seleção brasileira venceu o amistoso por dois a zero, com gols no segundo tempo.', tela: 'Seleção vence por 2 a 0', imagem_prompt: 'soccer stadium night' },
      ],
      fechamento_fala: r.FECHAMENTO_FALA, fechamento_tela: r.FECHAMENTO_TELA,
      titulo: 'Inflação desacelera e Senado aprova reforma | VARzeiro', descricao: 'As principais notícias desta terça em 60 segundos.',
      pergunta: 'Qual notícia de hoje mais afeta você? 👇', hashtags: ['noticias', 'economia', 'brasil'],
    },
  };
}

t('fábrica: as medidas viram avisos em português; vídeo bom não avisa nada; falha na medição não atrapalha', () => {
  const f = require('./fabrica');
  const bom = { inicio: { medio: 90, max: 250 }, fim: { medio: 60, max: 250 }, parados: [], lufs: -14.3, pico: -2 };
  assert.deepStrictEqual(f.frases(bom), []);
  const ruim = f.frases({ inicio: { medio: 16, max: 31 }, fim: { medio: 16, max: 16 }, parados: [{ inicio: 3, duracao: 6.5 }], lufs: -20, pico: 0.5 }).join(' | ');
  for (const t of ['começa com a tela preta', 'termina com a tela preta', 'parada por 6,5 s', '-20,0 LUFS', 'estourando']) assert.ok(ruim.includes(t), t);
  // parado até o fim: o ffmpeg só escreve o começo
  assert.deepStrictEqual(f.lerParados('freeze_start: 1\nfreeze_duration: 5.5\nfreeze_end: 6.5\nfreeze_start: 20', 27), [{ inicio: 1, duracao: 5.5 }, { inicio: 20, duracao: 7 }]);
  assert.deepStrictEqual(f.lerParados('freeze_start: 24', 27), [], 'menos de 5 s não conta');
  assert.deepStrictEqual(f.avisos('/nao/existe.mp4'), []);
});
t('vigia: produção e cliques chamam outra rodada igual e derrubam a travada (no máximo 2 extras)', () => {
  const ler = a => require('js-yaml').load(fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', a), 'utf8'));
  for (const [arq, job, passo] of [['producao.yml', 'video', 'Produzir o vídeo'], ['cliques.yml', 'cliques', 'Ler e processar os cliques']]) {
    const w = ler(arq), vg = w.jobs.vigia;
    assert.ok(vg && !vg.needs, arq + ': o vigia roda ao lado da rodada');
    assert.ok(/tentativa \|\| 0\) < 2/.test(vg.if), arq + ': no máximo 2 extras');
    const run = vg.steps.map(s2 => s2.run || '').join('\n');
    assert.ok(!/npm/.test(run));
    assert.ok(run.includes('select(.name == "' + job + '")') && w.jobs[job], arq + ': o vigia procura o job certo');
    assert.ok(run.includes('"' + passo + '"') && w.jobs[job].steps.some(s2 => s2.name === passo), arq + ': o nome do passo tem de bater');
    assert.ok(run.indexOf('force-cancel') > run.indexOf('dispatches'), 'chama a nova antes de derrubar');
  }
  const pr = ler('producao.yml');
  assert.strictEqual(pr.on.workflow_dispatch.inputs.tentativa.default, 0);
  const env = pr.jobs.vigia.steps[0].env, runPr = pr.jobs.vigia.steps[0].run;
  assert.ok(/inputs\[pauta\]=\$PAUTA/.test(runPr) && /inputs\[teste\]=\$TESTE/.test(runPr) && env.PAUTA === '${{ inputs.pauta }}', 'a produção repetida é a mesma (mesma pauta)');
  const cq = ler('cliques.yml');
  assert.ok(/event_type="\$TIPO"/.test(cq.jobs.vigia.steps[0].run) && cq.on.repository_dispatch.types.includes('telegram'), 'cliques: repete o mesmo tipo de chamado');
});

// ================================================================== configuração e datas
t('config.yml: tem os campos que o robô precisa', () => {
  for (const campo of ['modelo', 'edicoes', 'validade_horas', 'noticias_por_giro', 'noticias_minimo', 'candidatas_checadas', 'editorias',
    'fontes', 'duracao_min_seg', 'duracao_max_seg', 'palavras_proibidas'])
    assert.ok(cfgReal[campo] !== undefined, 'falta "' + campo + '" no config.yml');
  assert.ok(cfgReal.editorias.length >= 4, 'poucas editorias');
  assert.ok(cfgReal.fontes.length >= 3 && cfgReal.fontes.every(f => f.nome && (f.url || f.busca)), 'fonte de notícia sem nome ou sem url/busca');
  assert.ok(cfgReal.noticias_minimo <= cfgReal.noticias_por_giro && cfgReal.noticias_por_giro <= cfgReal.candidatas_checadas);
  assert.ok(cfgReal.duracao_min_seg < cfgReal.duracao_max_seg, 'duração mínima maior que a máxima');
  for (const e of cfgReal.edicoes) assert.match(String(e.publica), /^\d{2}:\d{2}$/, 'horário da edição ' + e.nome + ' fora do formato HH:MM');
});

t('ID do giro: padrão G<AAMMDD>-<n> no dia de Brasília', () => {
  assert.strictEqual(c.novoId(2, new Date('2026-11-20T15:00:00Z')), 'V261120-2');
  assert.strictEqual(c.novoId(1, new Date('2026-11-21T01:30:00Z')), 'V261120-1');   // 22h30 do dia 20 em Brasília
  assert.ok(c.ID_VALIDO.test('V261120-12'));
  assert.ok(!c.ID_VALIDO.test('S261120-1') && !c.ID_VALIDO.test('../segredo'));
});

t('datas: formato brasileiro', () => {
  assert.strictEqual(c.dataBR(new Date('2026-11-20T15:00:00Z')), '20/11/2026');
  assert.strictEqual(c.horaBR(new Date('2026-11-20T15:07:00Z')), '12h07');
});

t('JSONL: grava, lê e pula linha estragada sem travar', () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'giro-'));
  const arq = path.join(pasta, 'dados', 'teste.jsonl');
  assert.deepStrictEqual(c.lerJsonl(arq), []);
  c.acrescentarJsonl(arq, { id: 'V261120-1', assunto: 'inflação' });
  fs.appendFileSync(arq, '{isso não é json\n');
  c.acrescentarJsonl(arq, { id: 'V261120-2', assunto: 'Senado' });
  const linhas = c.lerJsonl(arq);
  assert.strictEqual(linhas.length, 2);
  assert.strictEqual(linhas[1].assunto, 'Senado');
  fs.rmSync(pasta, { recursive: true, force: true });
});

t('Telegram: mensagem longa é dividida em partes de até 3900 caracteres, sem cortar linha', () => {
  const texto = Array(100).fill('x'.repeat(100)).join('\n');
  const partes = c.dividirMensagem(texto);
  assert.ok(partes.length >= 3);
  for (const p of partes) assert.ok(p.length <= 3900);
  assert.strictEqual(partes.join('\n'), texto);
});

t('Telegram: campo vazio não vai no envio de arquivo (vídeo aprovado pelo editor ia com botões "undefined", 02/12)', () => {
  const campos = c.camposDoFormulario({ caption: 'oi', duration: 48, reply_markup: undefined, thumb: null,
    teclado: { inline_keyboard: [[{ text: 'ok', callback_data: 'x' }]] } });
  assert.deepStrictEqual(campos.map(x => x[0]), ['caption', 'duration', 'teclado']);
  assert.strictEqual(campos[1][1], '48');
  assert.strictEqual(JSON.parse(campos[2][1]).inline_keyboard[0][0].text, 'ok');
  assert.ok(!campos.some(([, v]) => v === 'undefined' || v === 'null'));
});

t('segredo: falta de segredo dá erro claro (sem mostrar valor nenhum)', () => {
  delete process.env.SEGREDO_QUE_NAO_EXISTE;
  assert.throws(() => c.segredo('SEGREDO_QUE_NAO_EXISTE'), /falta o segredo SEGREDO_QUE_NAO_EXISTE/);
});

// ================================================================== edições e agenda
t('edições: sem "largada" no config, a rodada começa 2 h antes; fora da janela de uma edição, nenhuma', () => {
  const manha = agd.edicaoDaRodada(cfg, new Date('2026-11-24T08:37:00Z'));      // 5h37 de Brasília (largada 5h30)
  assert.deepStrictEqual([manha.nome, manha.publicar_em], ['manhã', '2026-11-24T10:30:00.000Z']);
  const noite = agd.edicaoDaRodada(cfg, new Date('2026-11-24T19:37:00Z'));      // 16h37 (largada 16h30)
  assert.deepStrictEqual([noite.nome, noite.publicar_em], ['noite', '2026-11-24T21:30:00.000Z']);
  // 07/12/2026: 1h da madrugada NÃO é mais "a manhã de amanhã": é hora de nenhuma edição
  assert.strictEqual(agd.edicaoDaRodada(cfg, new Date('2026-11-25T04:00:00Z')), null);
});

// placar e fechamento saíram da grade em 27/12/2026, mas o código continua pronto para voltar
const cfg3 = { ...cfgReal, edicoes: [
  { nome: 'placar', tipo: 'placar', publica: '08:00', largada: '07:20', repescagens: ['07:47'], atraso_max_min: 120, validade_horas: 4 },
  { nome: 'dia', tipo: 'giro', publica: '12:30', largada: '10:37', repescagens: ['11:17', '11:47'] },
  { nome: 'fechamento', tipo: 'fechamento', publica: '23:50', largada: '23:20', repescagens: ['23:29'], atraso_max_min: 40, validade_horas: 3 }] };
t('grade: 2 edições por dia (notícias 12h30 com os placares de ontem, tática 19h), com o cron de reserva em cada largada', () => {
  const e = h => { const x = agd.edicaoDaRodada(cfgReal, new Date(h)); return x && [x.nome, x.tipo, x.publicar_em]; };
  assert.deepStrictEqual(e('2026-12-28T13:37:00Z'), ['dia', 'giro', '2026-12-28T15:30:00.000Z']);        // 10h37
  for (const h of ['19:43', '20:23', '20:53']) assert.deepStrictEqual(e('2026-12-28T' + h + ':00Z'), ['tatica', 'tatica', '2026-12-28T22:00:00.000Z']);
  assert.strictEqual(e('2026-12-28T10:20:00Z'), null);   // 7h20: não há mais placar
  assert.strictEqual(e('2026-12-29T02:20:00Z'), null);   // 23h20: nem fechamento
  assert.strictEqual(agd.edicoes(cfgReal)[0].placar_de_ontem, true);
  const yml = fs.readFileSync(path.join(c.RAIZ, '.github', 'workflows', 'pautas.yml'), 'utf8');
  for (const h of agd.largadas(cfgReal)) { const [a, b] = h.split(':').map(Number); assert.ok(yml.includes("cron: '" + b + ' ' + (a + 3) + ' * * *'), 'falta o cron de ' + h); }
});

t('grade antiga, desligada em 27/12: 3 edições (placar 8h, giro 12h30, fechamento 23h50), cada uma na hora da sua largada', () => {
  const e = h => { const x = agd.edicaoDaRodada(cfg3, new Date(h)); return x && [x.nome, x.tipo, x.publicar_em]; };
  assert.deepStrictEqual(e('2026-12-07T10:20:00Z'), ['placar', 'placar', '2026-12-07T11:00:00.000Z']);   // 7h20
  assert.deepStrictEqual(e('2026-12-07T13:37:00Z'), ['dia', 'giro', '2026-12-07T15:30:00.000Z']);       // 10h37
  assert.deepStrictEqual(e('2026-12-08T02:20:00Z'), ['fechamento', 'fechamento', '2026-12-08T02:50:00.000Z']);   // 23h20
  assert.deepStrictEqual(agd.largadas(cfg3), ['07:20', '07:47', '10:37', '11:17', '11:47', '23:20', '23:29']);
  // 11/12/2026: a Cloudflare também chama nas repescagens, e cada uma cai na edição da sua largada
  assert.deepStrictEqual(e('2026-12-07T14:17:00Z'), ['dia', 'giro', '2026-12-07T15:30:00.000Z']);       // 11h17
  assert.deepStrictEqual(e('2026-12-07T14:47:00Z'), ['dia', 'giro', '2026-12-07T15:30:00.000Z']);       // 11h47
  assert.deepStrictEqual(e('2026-12-07T10:47:00Z'), ['placar', 'placar', '2026-12-07T11:00:00.000Z']);   // 7h47
  assert.deepStrictEqual(e('2026-12-08T02:29:00Z'), ['fechamento', 'fechamento', '2026-12-08T02:50:00.000Z']);   // 23h29
  assert.strictEqual(cfg3.youtube_categoria, '17');
});

t('edição: rodada atrasada fica na edição DELA (bug de 06/12: o giro das 12h30 caía no dia seguinte)', () => {
  // o V261206-1 foi criado 06/12 12h30 e agendado para 07/12 12h30. Agora: mesma edição, mesmo dia (publica na hora).
  const atrasada = agd.edicaoDaRodada(cfg3, new Date('2026-12-06T15:30:00Z'));   // 12h30 de Brasília
  assert.deepStrictEqual([atrasada.nome, atrasada.publicar_em], ['dia', '2026-12-06T15:30:00.000Z']);
  const muito = agd.edicaoDaRodada(cfg3, new Date('2026-12-06T17:00:00Z'));      // 14h: ainda a de hoje
  assert.strictEqual(muito.publicar_em, '2026-12-06T15:30:00.000Z');
  assert.strictEqual(agd.edicaoDaRodada(cfg3, new Date('2026-12-06T19:00:00Z')), null);   // 16h: passou do limite, não inventa outra
  // placar atrasado até 9h59 ainda sai; fechamento atrasado depois de 0h30, não
  assert.strictEqual(agd.edicaoDaRodada(cfg3, new Date('2026-12-07T12:50:00Z')).nome, 'placar');
  assert.strictEqual(agd.edicaoDaRodada(cfg3, new Date('2026-12-08T03:40:00Z')), null);
  // a validade do giro é a do config (sem esticar até a edição + 1 h)
  assert.strictEqual(pa.validadeHoras(cfg3, { nome: 'dia' }), cfg3.validade_horas);
  assert.strictEqual(pa.validadeHoras(cfg3, { nome: 'placar' }), 4);
  // edição pedida no botão: hoje, se ainda dá; o /pauta só entra em giro (não em placar)
  assert.strictEqual(agd.edicaoDaRodada(cfg3, new Date('2026-12-07T13:00:00Z'), 'fechamento').publicar_em, '2026-12-08T02:50:00.000Z');
  assert.ok(agd.proximas(cfg3, new Date('2026-12-07T10:00:00Z'), 'giro', 2).every(x => x.tipo === 'giro'));
});

t('agenda: entende horário escrito no fuso de Brasília', () => {
  const agora = new Date('2026-11-20T15:00:00Z');   // sexta 20/11, 12h00 de Brasília
  assert.strictEqual(agd.interpretarHorario('19h', agora).iso, '2026-11-20T22:00:00.000Z');
  assert.strictEqual(agd.interpretarHorario('9h', agora).iso, '2026-11-21T12:00:00.000Z');
  assert.strictEqual(agd.interpretarHorario('amanhã 8h30', agora).iso, '2026-11-21T11:30:00.000Z');
  assert.strictEqual(agd.interpretarHorario('25/12 9:15', agora).iso, '2026-12-25T12:15:00.000Z');
  assert.ok(agd.interpretarHorario('qualquer hora', agora).erro);
  assert.ok(agd.interpretarHorario('31/02 9h', agora).erro);
});

t('agenda: próximo horário de edição livre pula o que já está agendado', () => {
  const agora = new Date('2026-11-24T12:00:00Z');   // 9h: a manhã já passou
  const noite = agd.proximoLivre(cfg, [], agora);
  assert.strictEqual(noite, '2026-11-24T21:30:00.000Z');
  assert.strictEqual(agd.proximoLivre(cfg, [noite], agora), '2026-11-25T10:30:00.000Z');
  assert.strictEqual(agd.quandoHora(7, agora, 30), '2026-11-25T10:30:00.000Z');
});

// ================================================================== coleta e regras de checagem
t('feed do UOL: data em português e acento em ISO-8859-1 (antes o feed inteiro era ignorado)', () => {
  const rg = require('./regras');
  const item = d => '<item><title><![CDATA[Preço à vista]]></title><link><![CDATA[https://noticias.uol.com.br/a.htm]]></link><pubDate>' + d + '</pubDate></item>';
  const lido = d => (rg.lerRss(item(d), 'UOL Notícias')[0] || {}).data;
  assert.strictEqual(lido('Seg, 21 Dez 2026 22:04:21 -0300'), Date.parse('2026-12-22T01:04:21Z'));
  assert.strictEqual(lido('Sáb, 05 Set 2026 10:00:00 -0300'), Date.parse('2026-09-05T13:00:00Z'));
  for (const m of ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']) assert.ok(lido('Ter, 02 ' + m + ' 2026 10:00:00 -0300'), m);
  assert.strictEqual(lido('Mon, 21 Dec 2026 22:04:21 GMT'), Date.parse('2026-12-21T22:04:21Z'), 'inglês continua igual');
  assert.strictEqual(lido('2026-12-21T22:04:21Z'), Date.parse('2026-12-21T22:04:21Z'));
  assert.strictEqual(lido('sem data'), undefined);
});
t('RSS: lê título, link, data e veículo; tira " - Veículo" do título e pula rede social', () => {
  const xml = '<rss><channel>' +
    '<item><title>Senado aprova reforma &amp; segue &#8220;rápido&#8221; - g1</title><link>https://g1.globo.com/a</link>' +
    '<pubDate>Tue, 24 Nov 2026 08:00:00 GMT</pubDate><source url="https://g1.globo.com">g1</source></item>' +
    '<item><title><![CDATA[Dólar cai 1%]]></title><link>https://x.com/b</link><pubDate>Tue, 24 Nov 2026 07:00:00 GMT</pubDate><source>X</source></item>' +
    '<item><title>Sem data</title><link>https://a.com</link></item></channel></rss>';
  const itens = r.lerRss(xml, 'Feed');
  assert.strictEqual(itens.length, 1);
  assert.strictEqual(itens[0].titulo, 'Senado aprova reforma & segue “rápido”');
  assert.strictEqual(itens[0].veiculo, 'g1');
  assert.strictEqual(itens[0].dominioVeiculo, 'g1.globo.com', 'o site do veículo vem do <source url>: é o que a regra de fontes usa');
  assert.ok(r.ehReconhecido(itens[0].dominioVeiculo));
  assert.strictEqual(itens[0].data, Date.parse('2026-11-24T08:00:00Z'));
});

t('coleta: rodízio entre os feeds (um feed grande não toma todas as vagas)', () => {
  assert.deepStrictEqual(r.intercalar([['a1', 'a2', 'a3'], ['b1'], [], ['c1', 'c2']]), ['a1', 'b1', 'c1', 'a2', 'c2', 'a3']);
  assert.deepStrictEqual(r.intercalar([]), []);
});

t('coleta: coluna, horóscopo e publicidade nunca viram notícia', () => {
  assert.ok(r.naoENoticia('VÍDEOS: Bom Dia DF de terça-feira'));
  assert.ok(r.naoENoticia('Horóscopo do dia: veja o seu signo'));
  assert.ok(r.naoENoticia('Opinião: o governo errou'));
  assert.ok(r.naoENoticia('Conteúdo patrocinado: conheça o novo carro'));
  assert.ok(!r.naoENoticia('Senado aprova reforma do setor elétrico'));
});

t('coleta: notícia de lance ou golaço sai (sem a imagem do lance não faz sentido); resultado e arbitragem ficam', () => {
  for (const x of ['O golo sensacional de Kylian Mbappé', 'Golaço de Mbappé corre mundo', 'Veja o gol de bicicleta de Hulk',
    'Goleiro faz defesa milagrosa no clássico', 'Drible de Neymar viraliza', 'Gol de placa no Maracanã'])
    assert.ok(r.ehLance(x), x);
  for (const x of ['Flamengo vence o Palmeiras por 2 a 1', 'VAR anula gol do Corinthians e árbitro explica',
    'Corinthians consegue R$ 65 milhões da XP', 'Mbappé marca dois e Real Madrid vence o Arsenal'])
    assert.ok(!r.ehLance(x), x);
});

t('sites: redes sociais não contam; .gov.br e .leg.br são oficiais; subdomínios contam como 1 veículo', () => {
  assert.ok(r.naoConta('pt.wikipedia.org') && r.naoConta('instagram.com') && !r.naoConta('g1.globo.com'));
  assert.ok(r.naoConta('bcharts.com.br', ['bcharts.com.br']));
  assert.ok(r.ehOficial('www12.senado.leg.br') && r.ehOficial('agenciagov.ebc.gov.br') && r.ehOficial('ibge.gov.br'));
  assert.ok(!r.ehOficial('g1.globo.com'));
  assert.strictEqual(r.grupoSite('g1.globo.com'), r.grupoSite('oglobo.globo.com'));
  assert.strictEqual(r.nomeVeiculo('www.folha.uol.com.br'), 'Folha');
  assert.strictEqual(r.nomeVeiculo('ge.globo.com'), 'ge');
});

t('checagem: 2 veículos independentes confirmam; 1 veículo só rebaixa e derruba o fato central', () => {
  // 28/12/2026: R7 (fora da lista de fontes únicas confiáveis) em 2 sites do mesmo grupo ainda é 1 veículo só
  const fontes = [fonte(1, 'r7.com', 'A', 'texto um'), fonte(2, 'noticias.r7.com', 'B', 'texto dois'), fonte(3, 'folha.uol.com.br', 'C', 'texto três'), fonte(4, 'g1.globo.com', 'D', 'texto quatro')];
  const so1 = r.aplicarRegras({ veredito: 'PASSA', afirmacoes: [{ texto: 'x', status: 'CONFIRMADO', fontes: [1, 2] }] }, fontes);
  assert.strictEqual(so1.afirmacoes[0].status, 'FONTE ÚNICA');
  assert.strictEqual(so1.veredito, 'NÃO PUBLICAR');
  const dois = r.aplicarRegras({ veredito: 'PASSA', afirmacoes: [{ texto: 'x', status: 'CONFIRMADO', fontes: [4, 3] }] }, fontes);
  assert.strictEqual(dois.veredito, 'PASSA');
  assert.deepStrictEqual(dois.afirmacoes[0].veiculos, ['g1', 'Folha']);
});

t('checagem: 2 veículos independentes com o mínimo de RECONHECIDOS do config; site desconhecido nunca confirma sozinho', () => {
  const fontes = [fonte(1, 'g1.globo.com', 'A', 'um'), fonte(2, 'oglobo.globo.com', 'B', 'dois'), fonte(3, 'agendadopoder.com.br', 'C', 'três'),
    fonte(4, 'folha.uol.com.br', 'D', 'quatro'), fonte(5, 'vietnam.vn', 'E', 'cinco')];
  const caso = (ns, minimo) => r.aplicarRegras({ veredito: 'PASSA', afirmacoes: [{ texto: 'x', status: 'CONFIRMADO', fontes: ns }] }, fontes, [], minimo);
  // valem em qualquer configuração
  assert.strictEqual(caso([3, 5]).veredito, 'NÃO PUBLICAR', '2 sites desconhecidos não confirmam');
  assert.strictEqual(caso([1, 2]).afirmacoes[0].independentes, 1, 'g1 + O Globo são o mesmo grupo: 1 veículo só');
  assert.strictEqual(caso([1, 2]).veredito, 'PASSA', '…mas é fonte única confiável (28/12/2026)');
  assert.strictEqual(caso([1, 4]).veredito, 'PASSA', 'g1 + Folha confirmam');
  assert.strictEqual(caso([1, 4, 5]).afirmacoes[0].reconhecidos, 2);
  // padrão (26/11): 1 reconhecido + outro veículo independente confirma
  assert.strictEqual(caso([1, 2, 3]).veredito, 'PASSA', 'globo + outro site independente: com mínimo 1, passa');
  // rigor máximo (config veiculos_reconhecidos_minimo: 2)
  assert.strictEqual(caso([1, 2, 3], 2).veredito, 'NÃO PUBLICAR', 'com mínimo 2, precisa de 2 grupos reconhecidos');
  assert.strictEqual(cfg.veiculos_reconhecidos_minimo, 1);
  const comExtra = r.aplicarRegras({ veredito: 'PASSA', afirmacoes: [{ texto: 'x', status: 'CONFIRMADO', fontes: [1, 3] }] }, fontes, ['agendadopoder.com.br']);
  assert.strictEqual(comExtra.veredito, 'PASSA', 'veículo acrescentado em config.yml → veiculos_extras passa a contar');
  assert.ok(r.ehReconhecido('www.reuters.com') && !r.ehReconhecido('mancheterio.com.br'));
});

t('fontes para o público: só veículos reconhecidos ou oficiais aparecem (site desconhecido conta, mas não aparece)', () => {
  const fontes = [fonte(1, 'vietnam.vn', 'A', 'um'), fonte(2, 'exame.com', 'B', 'dois'), fonte(3, 'noticias.uol.com.br', 'C', 'três')];
  const checagem = { afirmacoes: [{ status: 'CONFIRMADO', fontes: [1, 2, 3] }] };
  assert.deepStrictEqual(r.fontesParaMostrar(checagem, fontes).map(f => f.dominio), ['exame.com', 'noticias.uol.com.br']);
  // sem nenhum reconhecido (não deveria ter passado na checagem), mostra o que tiver
  assert.strictEqual(r.fontesParaMostrar({ afirmacoes: [{ status: 'CONFIRMADO', fontes: [1] }] }, fontes).length, 1);
});

t('coleta: episódio de podcast não vira notícia', () => {
  assert.ok(r.naoENoticia('Covid: o crescimento acelerado no número de casos - O Assunto #1852'));
  assert.ok(r.naoENoticia('Ep. 45: a eleição americana'));
  assert.ok(!r.naoENoticia('Lula assina 25 decretos'));
});

t('checagem: texto de agência republicado em 2 sites conta como 1; fonte oficial confirma sozinha; veto da IA vale', () => {
  const igual = 'Brasília - O Senado aprovou nesta terça-feira o projeto que reorganiza o setor elétrico, com 52 votos a favor e 18 contra.';
  const fontes = [fonte(1, 'istoe.com.br', 'Senado aprova', igual), fonte(2, 'terra.com.br', 'Senado aprova', igual), fonte(3, 'senado.leg.br', 'Plenário aprova', 'outro texto')];
  const agencia = r.aplicarRegras({ veredito: 'PASSA', afirmacoes: [{ texto: 'x', status: 'CONFIRMADO', fontes: [1, 2] }] }, fontes);
  assert.strictEqual(agencia.veredito, 'NÃO PUBLICAR');
  const oficial = r.aplicarRegras({ veredito: 'PASSA', afirmacoes: [{ texto: 'x', status: 'CONFIRMADO', fontes: [3] }] }, fontes);
  assert.strictEqual(oficial.veredito, 'PASSA');
  // 28/12/2026: fonte única confiável aprova; fonte única comum continua precisando de um 2º veículo
  const fConf = [{ n: 1, dominio: 'g1.globo.com', titulo: 'a' }, { n: 2, dominio: 'blogqualquer.com.br', titulo: 'b' }, { n: 3, dominio: 'meusite.com.br', titulo: 'c' }];
  const conf = r.aplicarRegras({ veredito: 'PASSA', afirmacoes: [{ texto: 'x', status: 'FONTE ÚNICA', fontes: [1] }] }, fConf);
  assert.strictEqual(conf.veredito, 'PASSA'); assert.strictEqual(conf.afirmacoes[0].status, 'CONFIRMADO'); assert.ok(conf.afirmacoes[0].fonte_unica_confiavel);
  const comum = r.aplicarRegras({ veredito: 'PASSA', afirmacoes: [{ texto: 'x', status: 'CONFIRMADO', fontes: [2] }] }, fConf);
  assert.strictEqual(comum.veredito, 'NÃO PUBLICAR'); assert.strictEqual(comum.afirmacoes[0].status, 'FONTE ÚNICA');
  const extraConf = r.aplicarRegras({ veredito: 'PASSA', afirmacoes: [{ texto: 'x', status: 'CONFIRMADO', fontes: [3] }] }, fConf, [], 1, ['meusite.com.br']);
  assert.strictEqual(extraConf.veredito, 'PASSA', 'nome a mais no config.yml vale');
  const vetoConf = r.aplicarRegras({ veredito: 'NÃO PUBLICAR', afirmacoes: [{ texto: 'x', status: 'CONFIRMADO', fontes: [1] }] }, fConf);
  assert.strictEqual(vetoConf.veredito, 'NÃO PUBLICAR', 'o veto da IA continua valendo');
  n++; console.log('✅ checagem: fonte única confiável aprova; fonte única comum não; veto da IA vale');
  const veto = r.aplicarRegras({ veredito: 'NÃO PUBLICAR', afirmacoes: [{ texto: 'x', status: 'CONFIRMADO', fontes: [1, 3] }] }, fontes);
  assert.strictEqual(veto.veredito, 'NÃO PUBLICAR');
  const inventada = r.aplicarRegras({ veredito: 'PASSA', afirmacoes: [{ texto: 'x', status: 'CONFIRMADO', fontes: [9] }] }, fontes);
  assert.strictEqual(inventada.veredito, 'NÃO PUBLICAR');
});

t('assunto repetido: mesma notícia com outras palavras é barrada; outra notícia não', () => {
  assert.ok(r.mesmoAssunto('Senado aprova reforma do setor elétrico', 'Reforma do setor elétrico é aprovada pelo Senado'));
  assert.ok(!r.mesmoAssunto('Senado aprova reforma do setor elétrico', 'Seleção vence amistoso contra o Japão'));
  const lista = [{ titulo: 'Senado aprova reforma elétrica', trecho: 'reforma do setor elétrico' }, { titulo: 'Receita de bolo', trecho: 'farinha' }];
  assert.strictEqual(r.relevantes(lista, 'Senado aprova reforma do setor elétrico').length, 1);
  assert.ok(r.emPortugues('O governo anunciou nesta terça que a taxa de juros não vai mudar até o fim do ano'));
  assert.ok(!r.emPortugues('The government announced on Tuesday that interest rates will not change'));
});

t('montar o giro: até N notícias, no máximo 2 da mesma editoria, sem assunto repetido; completa se faltar', () => {
  const a = (assunto, editoria) => ({ assunto, manchete: assunto, editoria });
  const lista = [a('Inflação de outubro fica em 0,4%', 'economia'), a('Dólar cai e fecha em R$ 5', 'economia'), a('Petrobras anuncia dividendos', 'economia'),
    a('Inflação oficial de outubro é 0,4%', 'economia'), a('Senado aprova reforma', 'política'), a('Seleção vence amistoso', 'esportes')];
  const giro = r.escolherNoticias(lista.map(x => Object.assign({}, x)), 4);
  assert.deepStrictEqual(giro.map(x => x.assunto), ['Inflação de outubro fica em 0,4%', 'Dólar cai e fecha em R$ 5', 'Senado aprova reforma', 'Seleção vence amistoso']);
  assert.deepStrictEqual(giro.map(x => x.n), [1, 2, 3, 4]);
  // só economia disponível: completa com a 3ª de economia (melhor do que giro curto)
  const so = r.escolherNoticias([a('Dólar cai', 'economia'), a('Bolsa sobe', 'economia'), a('Petrobras lucra', 'economia')], 3);
  assert.strictEqual(so.length, 3);
});

t('ordem de checagem: equilibra editorias antes de gastar crédito com a 3ª da mesma', () => {
  const x = (titulo, editoria) => ({ titulo, editoria });
  const ordem = pa.ordemDeChecagem([x('a', 'economia'), x('b', 'economia'), x('c', 'economia'), x('d', 'mundo')], 3);
  assert.deepStrictEqual(ordem.map(o => o.titulo), ['a', 'b', 'd']);
});

// ================================================================== roteiro e travas
t('roteiro: duração estimada pela quantidade de palavras', () => {
  assert.strictEqual(r.estimarDuracao({ gancho_fala: 'um dois três quatro cinco', cenas: [{ fala: 'seis sete oito nove dez' }], fechamento_fala: '' }), 6);
});

t('travas: giro certo passa sem alerta de número, opinião ou cena faltando', () => {
  const p = pautaTeste();
  const alertas = r.travas(p.roteiro, p.noticias, Object.assign({}, cfg, { duracao_min_seg: 10 }));
  assert.deepStrictEqual(alertas, []);
});

t('travas: algarismo na fala, número inventado na tela, opinião e notícia sem cena dão alerta', () => {
  const p = pautaTeste();
  assert.deepStrictEqual(r.travas(Object.assign({}, p.roteiro, { cenas: p.roteiro.cenas.map((c, i) => i ? c : Object.assign({}, c, { fala: 'Os casos de Covid-19 subiram.' })) }), p.noticias, Object.assign({}, cfg, { duracao_min_seg: 10 })), [], 'Covid-19 não é número na fala');
  p.roteiro.cenas[0].fala = 'A inflação foi de 0,4% em outubro, um absurdo.';
  p.roteiro.cenas[1].tela = 'Senado aprova por 60 votos';
  p.roteiro.cenas.pop();
  const alertas = r.travas(p.roteiro, p.noticias, cfg).join(' | ');
  assert.ok(alertas.includes('algarismo'), alertas);
  assert.ok(alertas.includes('número 60'), alertas);
  assert.ok(alertas.includes('"absurdo"'), alertas);
  assert.ok(alertas.includes('só 2 notícia(s) no roteiro'), alertas);
});

// ================================================================== conteúdo, fase 1 (25/11)
t('abertura: lista ("X, Y e mais") e abertura longa dão alerta; 1 fato curto passa', () => {
  const base = pautaTeste();
  const al = g => r.travas(Object.assign({}, base.roteiro, { gancho_fala: g }), base.noticias, Object.assign({}, cfg, { duracao_min_seg: 10 })).join(' | ');
  assert.ok(al('Governo demite policial, casos de covid sobem e mais no VARzeiro.').includes('forma de lista'));
  assert.ok(al('Inflação desacelera e Senado aprova reforma e mais coisas hoje no país.').includes('abertura longa'));
  assert.strictEqual(al('Covid volta a subir: dezessete mil casos por semana.'), '');
});

t('roteiro flexível: a IA escolhe 3 a 5 na ordem de impacto; o código tira repetida e inventada, põe fechamento da série', () => {
  const p = pautaTeste();
  const k = pa.arrumarRoteiro({ gancho_fala: 'x', cenas: [
    { noticia: 3, fala: 'a', tela: 'a', imagens: ['soccer stadium', 'football fans', 'trophy', 'extra'], destaque: '2 a 0' },
    { noticia: 1, fala: 'b', tela: 'b', imagem_prompt: 'supermarket' },
    { noticia: 3, fala: 'repetida', tela: 'c', imagens: ['x'] },
    { noticia: 9, fala: 'inventada', tela: 'd', imagens: ['y'] }] }, p.noticias, r.serieDaEdicao('noite'));
  assert.deepStrictEqual(k.cenas.map(x => x.noticia), [3, 1], 'mantém a ordem de impacto da IA, sem repetida nem inventada');
  assert.deepStrictEqual(k.cenas[0].imagens, ['soccer stadium', 'football fans', 'trophy']);
  assert.strictEqual(k.cenas[0].imagem_prompt, 'soccer stadium');
  assert.deepStrictEqual(k.cenas[1].imagens, ['supermarket']);
  // VARzeiro: uma edição só por dia, sempre a série "Giro da bola"
  assert.strictEqual(k.serie, 'Giro da bola');
  assert.ok(k.fechamento_fala.includes('giro da bola') && k.fechamento_fala.includes('segue o canal'));
  assert.strictEqual(r.serieDaEdicao('dia').nome, 'Giro da bola');
  const sep = pa.separarNoticias(p.noticias, k);
  assert.deepStrictEqual(sep.usadas.map(n => n.n), [3, 1]);
  assert.deepStrictEqual(sep.fora.map(n => n.n), [2]);
});

t('seleção: no máximo 1 notícia de violência por giro (na escolha e na ordem de checagem)', () => {
  const a = (assunto, editoria, violencia) => ({ assunto, manchete: assunto, editoria, violencia });
  const giro = r.escolherNoticias([a('Ataque em escola deixa feridos', 'Brasil', true), a('Guerra: bombardeio em cidade', 'mundo', true),
    a('Inflação de outubro fica em 0,4%', 'economia', false), a('Vacina nova contra dengue aprovada', 'saúde e ciência', false)], 4);
  assert.strictEqual(giro.filter(x => x.violencia).length, 1);
  assert.strictEqual(giro.length, 3);
  const ordem = pa.ordemDeChecagem([{ titulo: 'a', editoria: 'Brasil', violencia: true }, { titulo: 'b', editoria: 'mundo', violencia: true },
    { titulo: 'c', editoria: 'economia' }], 3);
  assert.deepStrictEqual(ordem.map(o => o.titulo), ['a', 'c', 'b']);
});

t('fotos por notícia: 1 a cada ~5 s (até 3), trocando no começo de uma legenda; o zoom recomeça a cada foto', () => {
  const seg = (tipo, cena, duracao) => ({ tipo, cena, duracao });
  const segs = [seg('gancho', -1, 2), seg('cena', 0, 4), seg('cena', 0, 4), seg('cena', 0, 4), seg('cena', 1, 3), seg('cena', 2, 30), seg('fechamento', -2, 3)];
  const n = pr.planoDeFotos(segs);
  assert.deepStrictEqual([n.get(0), n.get(1), n.get(2)], [2, 1, 3]);
  assert.deepStrictEqual(segs.map(s => s.foto), [0, 0, 0, 1, 0, 0, 0]);
  pr.calcularZoom(segs);
  assert.strictEqual(segs[3].zoomGrupo, '0-1');
  assert.ok(segs[3].zoomInicio === 0 || segs[3].zoomInicio === 1, 'foto nova começa o zoom do zero');
});

t('visual: destaque grande, fonte na tela e nome da série na abertura', () => {
  const h = v.htmlTela('cena', { tela: 'Covid volta a subir', destaque: '17 mil', fonte: 'g1 · Folha', imagem: '/tmp/f.jpg', credito: 'Pexels', editoria: 'saúde e ciência', indice: 1, total: 4 });
  assert.ok(h.includes('<div class="destaque">17 mil</div>') && h.includes('Fonte: g1 · Folha'));
  assert.ok(v.htmlTela('cena', { tela: 'x', destaque: 'Reforma da previdência aprovada', indice: 1, total: 1 }).includes('font-size:54px'), 'destaque longo diminui');
  const sem = v.htmlTela('cena', { tela: 'x', fonte: 'Agência Brasil', indice: 2, total: 4 });
  assert.ok(sem.includes('Fonte: Agência Brasil') && !sem.includes('class="destaque"'));
  assert.ok(v.htmlTela('gancho', { tela: 'x', serie: 'Resumo do dia' }).includes('>Resumo do dia<'));
  assert.ok(!v.htmlTela('cena', { tela: 'x', destaque: '<b>oi</b>', indice: 1, total: 1 }).includes('<b>oi</b>'), 'destaque é texto, nunca HTML');
});

t('nome do canal: "var zeiro" e "Varzeiro" viram "VARzeiro" no título, na tela e na fala', () => {
  const k = r.nomeDoCanal({ titulo: 'Virada histórica | Varzeiro', gancho_fala: 'Tudo no var zeiro.', cenas: [{ fala: 'x', tela: 'VARZEIRO hoje' }] });
  assert.strictEqual(k.titulo, 'Virada histórica | VARzeiro');
  assert.strictEqual(k.gancho_fala, 'Tudo no VARzeiro.');
  assert.strictEqual(k.cenas[0].tela, 'VARzeiro hoje');
});

t('números: formatos brasileiro e inglês são entendidos', () => {
  assert.deepStrictEqual([...r.numeros('1.000 pessoas, 3,5% e 2,000 metros')], [1000, 3.5, 2000]);
});

// ================================================================== legenda
t('legenda por rede: lista as manchetes, veículos sem link no Instagram, link no YouTube, sem aviso de IA e com #varzeiro', () => {
  const p = pautaTeste();
  const ig = r.legendaRede(p, 'instagram'), yt = r.legendaRede(p, 'youtube');
  assert.ok(ig.startsWith(p.roteiro.titulo) && !yt.includes(p.roteiro.titulo));
  assert.ok(ig.includes('• Inflação de outubro: 0,4%') && ig.includes('• Seleção vence por 2 a 0'));
  assert.ok(ig.includes('Fontes: g1, Folha, Agência Brasil, Senado, CNN Brasil'), ig);
  assert.ok(!ig.includes('https://') && yt.includes('https://g1.globo.com/materia-1'));
  // g1 e ge são do mesmo grupo (globo.com): aparece uma vez só
  assert.strictEqual((ig.match(/\bg1\b/g) || []).length, 1);
  for (const l of [ig, yt, r.legendaRede(p, 'tiktok')]) assert.ok(!/(narrad|feit)[oa]s? (por|com) IA|sem ligação com/i.test(l), 'legenda sem aviso de IA (31/12)');
  const tat = r.legendaRede(Object.assign({}, p, { categoria: 'tatica' }), 'instagram');
  assert.ok(!/ IA\b|Quadro tático|são análise|Sem ligação/.test(tat) && tat.includes('Fontes: ') && !/\n{3}/.test(tat) && tat.includes('#varzeiro'), tat);
  for (const l of [ig, yt]) assert.ok(l.includes(r.AVISO_IA) && l.includes('#varzeiro') && l.length <= 2200);
  assert.deepStrictEqual(r.hashtagsFinais(['#Futebol', 'brasileirao', 'VARzeiro']), ['#Futebol', '#brasileirao', '#VARzeiro']);
});

// ================================================================== Telegram e cliques
t('Telegram: mensagem do giro mostra edição, validade, cada notícia com checagem e fontes, roteiro e alertas', () => {
  const p = pautaTeste();
  p.alertas = ['teste de alerta'];
  p.duracao_estimada = 52;
  const msg = pa.formatarPauta(p);
  for (const trecho of ['edição da manhã', 'Vale até', '1️⃣ [economia]', '✅ Inflação', 'g1 https://g1.globo.com/materia-1', 'ABERTURA:', 'FIM:', '⚠️ Alertas', 'teste de alerta'])
    assert.ok(msg.includes(trecho), 'faltou "' + trecho + '"');
});

t('cliques: só aceita botões no formato certo (prefixo G)', () => {
  assert.deepStrictEqual(k.lerCallback('ap|V261124-1'), { acao: 'ap', id: 'V261124-1' });
  assert.strictEqual(k.lerCallback('ap|S261124-1'), null);
  assert.strictEqual(k.lerCallback('xx|V261124-1'), null);
  assert.strictEqual(k.lerCallback('ap|../../x'), null);
});

t('cliques: aprovar grava as notícias (com fontes) e pede o vídeo; descartar fecha o giro', () => {
  const p = pautaTeste();
  const res = k.aplicarAcao(p, 'ap', '06h10', '2026-11-24T09:10:00.000Z');
  assert.strictEqual(p.status, 'aprovada');
  assert.ok(res.produzir && pr.precisaVideo(p, '2026-11-24T09:10:00.000Z'));
  const noticias = res.registros.filter(x => x.arquivo === 'noticias');
  assert.strictEqual(noticias.length, 3);
  assert.deepStrictEqual(noticias[0].dados.fontes.map(f => f.veiculo), ['g1', 'Folha']);
  assert.ok(res.registros.some(x => x.arquivo === 'temas' && x.dados.status === 'no_giro'));
  assert.ok(k.aplicarAcao(p, 'de', '06h11').aviso.includes('já aprovada'));
  const d = pautaTeste();
  k.aplicarAcao(d, 'de', '06h10', '2026-11-24T09:10:00.000Z');
  assert.strictEqual(d.status, 'descartada');
  assert.ok(k.aplicarAcao(null, 'ap', '06h10').aviso.includes('não encontrada'));
});

t('cliques: giro vencido não é aprovado nem publicado (notícia velha)', () => {
  const p = pautaTeste();
  assert.ok(k.aplicarAcao(p, 'ap', '15h00', '2026-11-24T18:00:00.000Z').aviso.includes('venceu'));
  assert.strictEqual(p.status, 'aguardando');
  const pronto = Object.assign(pautaTeste(), { status: 'video_aprovado', video: {} });
  assert.ok(k.aplicarAcao(pronto, 'pb', '15h00', '2026-11-24T18:00:00.000Z').aviso.includes('venceu'));
  assert.ok(k.aplicarAcao(pronto, 'pb', '06h50', '2026-11-24T09:50:00.000Z').publicar);
  // agendar para depois da validade é recusado
  const tarde = k.aplicarAcao(pronto, 'a2', '06h50', '2026-11-24T09:50:00.000Z', { cfg, ocupados: [] });   // noite 18h30 > vence 14h37
  assert.ok(tarde.aviso && tarde.aviso.includes('validade'));
  assert.strictEqual(pronto.agendado, undefined);
});

t('publicação: 📅 agenda no horário da edição do giro; cancelar tira o agendamento', () => {
  const p = Object.assign(pautaTeste(), { status: 'video_aprovado', video: {} });
  const res = k.aplicarAcao(p, 'a3', '06h50', '2026-11-24T09:50:00.000Z', { cfg, ocupados: [] });
  assert.strictEqual(p.agendado, '2026-11-24T10:30:00.000Z');
  assert.strictEqual(res.agenda, p.agendado);
  const r0 = k.aplicarAcao(p, 'a0', '06h55', '2026-11-24T09:55:00.000Z');
  assert.strictEqual(p.agendado, undefined);
  assert.strictEqual(r0.agenda, null);
  const teclado = k.AGENDA('V261124-1', 'ter., 24/11, 07:30 (edição)', agd.edicoes(cfg));
  assert.deepStrictEqual(teclado.inline_keyboard[1].map(b => b.text), ['🌅 07:30', '🌙 18:30', '⌨️ Outro']);
  // VARzeiro de verdade: as 2 edições (notícias 12h30, tática 19h) viram botão; com 3 edições, os três
  assert.deepStrictEqual(k.AGENDA('V261124-1', 'x', agd.edicoes(cfgReal)).inline_keyboard[1].map(b => b.text), ['☀️ 12:30', '🌙 19:00', '⌨️ Outro']);
  const t3 = k.AGENDA('V261124-1', 'x', agd.edicoes(cfg3)).inline_keyboard[1];
  assert.deepStrictEqual(t3.map(b => b.text), ['🌅 08:00', '☀️ 12:30', '🌙 23:50', '⌨️ Outro']);
  assert.deepStrictEqual(t3.map(b => b.callback_data.split('|')[0]), ['a1', 'a2', 'a4', 'ah']);
  assert.deepStrictEqual(k.lerCallback('a4|V261124-1'), { acao: 'a4', id: 'V261124-1' });
  const p3 = Object.assign(pautaTeste(), { status: 'video_aprovado', video: {}, vence_em: '2026-11-25T12:00:00.000Z' });
  k.aplicarAcao(p3, 'a4', '06h50', '2026-11-24T09:50:00.000Z', { cfg: cfg3, ocupados: [] });
  assert.strictEqual(p3.agendado, '2026-11-25T02:50:00.000Z', 'a4 = 3ª edição (23h50 de Brasília)');
});

t('publicação: 🚫 cancelar postagem pede confirmação, tira o agendamento e o giro não sai mais', () => {
  const p = Object.assign(pautaTeste(), { status: 'video_aprovado', video: {}, agendado: '2026-11-24T10:30:00.000Z', revisor_agendar: true });
  assert.deepStrictEqual(k.lerCallback('cs|V261124-1'), { acao: 'cs', id: 'V261124-1' });
  assert.ok(k.PRONTA('V261124-1').inline_keyboard.flat().some(b => b.callback_data === 'cx|V261124-1'));
  // 1º toque: só pergunta, não mexe em nada
  assert.strictEqual(k.aplicarAcao(p, 'cx', '06h50', '2026-11-24T09:50:00.000Z').botoes, 'cancelar');
  assert.strictEqual(p.agendado, '2026-11-24T10:30:00.000Z');
  // "Sim, cancelar": tira o agendamento (agenda null limpa o Worker e o Buffer) e descarta
  const r = k.aplicarAcao(p, 'cs', '06h51', '2026-11-24T09:51:00.000Z');
  assert.ok(r.salvar && r.agenda === null && r.mensagem.includes('cancelada'));
  assert.strictEqual(p.agendado, undefined);
  assert.strictEqual(p.revisor_agendar, undefined);
  assert.strictEqual(p.status, 'descartada');
  assert.ok(k.motivoNaoPublica(p));                                   // não publica mais
  assert.ok(k.aplicarAcao(p, 'cs', '06h52').aviso.includes('não há postagem'));
  // já no ar nas duas redes: não há o que cancelar
  const noAr = Object.assign(pautaTeste(), { status: 'video_aprovado', video: {}, redes: { instagram: {}, facebook: {} } });
  assert.ok(k.aplicarAcao(noAr, 'cs', '06h50').aviso.includes('já está no ar'));
  // só no Instagram: cancela o resto e avisa para apagar o que já saiu
  const meio = Object.assign(pautaTeste(), { status: 'video_aprovado', video: {}, redes: { instagram: {} } });
  assert.ok(k.aplicarAcao(meio, 'cs', '06h50').mensagem.includes('Instagram'));
});

t('cancelar (07/12/2026): nenhum outro giro na mesma edição; avisa se YouTube/TikTok já saíram pelo Buffer', () => {
  const p = Object.assign(pautaTeste(), { status: 'video_aprovado', video: {}, agendado: '2026-11-24T10:30:00.000Z',
    buffer_auto: { tiktok: { id: 'a', quando: null }, youtube: { id: 'b', quando: '2026-11-24T10:30:00.000Z' } } });
  assert.deepStrictEqual(k.bufferJaSaiu(p, '2026-11-24T09:50:00.000Z'), ['tiktok']);      // "publicar agora" já saiu
  const res = k.aplicarAcao(p, 'cs', '06h51', '2026-11-24T09:51:00.000Z');
  assert.ok(res.mensagem.includes('TikTok já saiu'), res.mensagem);
  assert.ok(!res.mensagem.includes('YouTube já saiu'));
  assert.ok(p.cancelada && p.status === 'descartada');
  // o giro cancelado segura a edição (a repescagem não monta outro); o descartado pelo editor, não
  assert.strictEqual(pa.jaTemGiro([p], p.edicao), true);
  const editor = Object.assign(pautaTeste(), { status: 'descartada' });
  assert.strictEqual(pa.jaTemGiro([editor], editor.edicao), false);
  // horário que já passou também conta como "já saiu"
  assert.deepStrictEqual(k.bufferJaSaiu(p, '2026-11-24T10:31:00.000Z').sort(), ['tiktok', 'youtube']);
});

t('rede de segurança: vê produção e publicação que ficaram para trás (fila do grupo giro-dados)', () => {
  const agora = Date.parse('2026-11-24T10:00:00Z');
  const semVideo = Object.assign(pautaTeste(), { status: 'aprovada', vence_em: '2026-11-24T17:00:00Z' });
  assert.deepStrictEqual(pa.pendencias([semVideo], agora), { producao: true, cliques: false });
  const agendada = Object.assign(pautaTeste(), { status: 'video_aprovado', video: {}, agendado: '2026-11-24T09:59:00Z' });
  assert.deepStrictEqual(pa.pendencias([agendada], agora), { producao: false, cliques: true });
  const revisor = Object.assign(pautaTeste(), { status: 'video_aprovado', video: {}, revisor_agendar: 'x' });
  assert.strictEqual(pa.pendencias([revisor], agora).cliques, true);
  assert.deepStrictEqual(pa.pendencias([pautaTeste()], agora), { producao: false, cliques: false });
});

t('cliques: ajustar abre o submenu; "cena 2: ..." troca a busca da foto; resposta de horário é entendida', () => {
  const p = pautaTeste();
  assert.strictEqual(k.aplicarAcao(p, 'aj', '06h10').botoes, 'submenu');
  assert.ok(k.aplicarAcao(p, 'gc', '06h10').reescrever.includes('abertura'));
  assert.ok(k.trocarImagem(p, 'cena 2: wind turbines').includes('cena 2'));
  assert.strictEqual(p.roteiro.cenas[1].imagem_prompt, 'wind turbines');
  assert.ok(k.trocarImagem(p, 'abertura: newspaper').includes('abertura'));
  assert.strictEqual(p.roteiro.cenas[0].imagem_prompt, 'newspaper');
  assert.ok(k.trocarImagem(p, 'cena 9: x').includes('não achei'));
  assert.strictEqual(k.trocarImagem(p, 'fale mais do Senado'), null);
  const m = { text: 'hoje 8h', reply_to_message: { text: '🕗 horário para V261124-1\n\nResponda…' } };
  assert.deepStrictEqual(k.lerHorarioEscrito(m), { id: 'V261124-1', texto: 'hoje 8h' });
  assert.deepStrictEqual(k.lerComando('/fila'), { comando: 'fila', resto: '' });
});

t('Buffer: pacote com horário, título e legenda de cada rede; "Agendado no Buffer" registra as redes', () => {
  const p = Object.assign(pautaTeste(), { status: 'video_aprovado', video: {}, agendado: '2026-11-24T10:30:00.000Z' });
  const txt = k.textoBuffer(p, p.agendado);
  assert.ok(txt.includes('07:30') && txt.includes('TÍTULO DO YOUTUBE') && txt.includes(p.roteiro.titulo));
  const r1 = k.aplicarAcao(p, 'bf', '06h50', '2026-11-24T09:50:00.000Z');
  assert.deepStrictEqual(r1.registros.map(x => x.dados.rede), ['youtube', 'tiktok']);
  assert.ok(k.aplicarAcao(p, 'bf', '06h51').aviso.includes('já estava'));
});

t('Buffer automático: post agendado com marcação de IA; só rede com conta configurada', () => {
  const b = require('./buffer');
  const e = b.montarEntrada({ canalId: 'c1', servico: 'tiktok', texto: 'oi', titulo: 'T', videoUrl: 'https://w/midia/x.mp4', quando: '2026-11-24T10:30:00.000Z' });
  assert.strictEqual(e.mode, 'customScheduled');
  assert.deepStrictEqual(e.metadata, { tiktok: { isAiGenerated: true } });
  const yt = b.montarEntrada({ canalId: 'c2', servico: 'youtube', texto: 'oi', titulo: 'T', videoUrl: 'u', quando: null });
  assert.strictEqual(yt.metadata.youtube.categoryId, '25', 'o YouTube exige categoria (o Buffer recusa sem ela)');
  assert.strictEqual(String(cfg.youtube_categoria), '25');
  assert.deepStrictEqual(b.redesAutomaticas({ buffer_auto: { tiktok: '', youtube: ' canal ' } }), [{ servico: 'youtube', nome: 'canal' }]);
  // proteção: o automático só posta nas contas do VARzeiro (nunca nas do Jararaca, que já esteve na mesma chave)
  for (const x of b.redesAutomaticas(cfg)) assert.ok(!/jararaca|sabia/i.test(x.nome), 'buffer_auto aponta para conta de outro canal: ' + x.nome);
});

t('Meta: legenda do Instagram é a do giro; aviso claro quando o token não é "nunca expira"', () => {
  const meta = require('./meta');
  const leg = meta.legendaDaPauta(pautaTeste());
  assert.ok(leg.startsWith('Inflação desacelera') && leg.includes(r.AVISO_IA));
  assert.ok(meta.textoValidade({ valido: true, nunca: true }).includes('nunca expira'));
  assert.ok(meta.textoValidade({ valido: false, erro: 'Session has expired' }).includes('vencido'));
});

// ================================================================== produção, voz, visual, fotos
t('produção: roteiro vira frases (áudio) e segmentos (legendas) com zoom contínuo; fechamento fixo', () => {
  const frases = pr.montarFrases(pautaTeste().roteiro);
  assert.strictEqual(frases[0].tipo, 'gancho');
  assert.strictEqual(frases[frases.length - 1].tipo, 'fechamento');
  assert.strictEqual(frases[frases.length - 1].tela, r.FECHAMENTO_TELA);
  frases.forEach(f => { f.duracao = 2; });
  const segs = pr.calcularZoom(pr.montarSegmentos(frases));
  for (let i = 1; i < segs.length; i++) if (segs[i].cena === segs[i - 1].cena)
    assert.ok(Math.abs(segs[i].zoomInicio - segs[i - 1].zoomFim) < 0.001, 'zoom pula entre segmentos');
  const bl = pr.montarBlocos(pautaTeste().roteiro);
  assert.deepStrictEqual(bl.map(b => b.tipo + b.cena), ['gancho-1', 'cena0', 'cena1', 'cena2', 'fechamento-2']);
});

t('produção: fila pega aprovados sem vídeo e pedidos de refazer, na ordem do pedido; giro vencido fica de fora', () => {
  const agora = '2026-11-24T09:30:00Z';
  const ap = Object.assign(pautaTeste(), { id: 'V261124-1', status: 'aprovada', aprovada_em: '2026-11-24T09:00:00Z' });
  const ok = Object.assign(pautaTeste(), { id: 'V261124-2', status: 'com_video', video: { produzido_em: '2026-11-24T08:00:00Z' } });
  const refazer = Object.assign(pautaTeste(), { id: 'V261124-3', status: 'com_video', video: { produzido_em: '2026-11-24T08:00:00Z' }, producao_pedida: '2026-11-24T08:50:00Z' });
  const velho = Object.assign(pautaTeste(), { id: 'V261123-1', status: 'aprovada', aprovada_em: '2026-11-23T09:00:00Z', vence_em: '2026-11-23T17:00:00Z' });
  assert.deepStrictEqual(pr.filaDeProducao([ok, ap, refazer, velho], agora).map(p => p.id), ['V261124-3', 'V261124-1']);
});

t('voz: separa frases, corta a legenda em lugar natural e reparte a duração', () => {
  assert.deepStrictEqual(vz.frases('Primeira frase. Segunda frase! Terceira?'), ['Primeira frase.', 'Segunda frase!', 'Terceira?']);
  const pedacos = vz.dividirLegenda('O Senado aprovou a reforma do setor elétrico por cinquenta e dois votos a dezoito nesta terça.');
  for (const p2 of pedacos.slice(0, -1)) {
    const ultima = p2.split(' ').pop().toLowerCase().normalize('NFD').replace(/[^a-z]/g, '');
    assert.ok(!['de', 'da', 'do', 'que', 'em', 'por', 'com', 'a', 'o', 'e'].includes(ultima), 'legenda termina em "' + ultima + '"');
  }
  const d = vz.repartirDuracao(['abc', 'defghij', 'kl'], 5);
  assert.strictEqual(Math.round(d.reduce((a, b) => a + b, 0) * 1000) / 1000, 5);
  const sil = vz.lerSilencios('silence_start: 2.1\nsilence_end: 2.5\nsilence_start: 9.8\nsilence_end: 10.2\n');
  assert.deepStrictEqual(vz.escolherCortes(sil, 12, [20, 60, 20]), [2.3, 10]);
});

t('voz: o corte entre as falas cai na pausa de verdade, não na pausinha da vírgula [motor]', () => {
  const corta = require('./voz').escolherCortes;
  const sil = [[3.3, 5.36], [5.6, 5.75], [6.72, 7.06], [9.44, 11.49], [12.43, 13.63], [15.65, 17.87]].map(([inicio, fim]) => ({ inicio, fim }));
  assert.deepStrictEqual(corta(sil, 21.7, [64, 63, 65, 76]), [4.33, 10.465, 16.76]);
  assert.deepStrictEqual(corta([{ inicio: 31, fim: 31.2 }, { inicio: 35.8, fim: 36.6 }], 58, [50, 50]), [31.1], 'não salta para uma pausa longe');
});

t('legenda: cada palavra acende na hora em que é dita [motor]', () => {
  const { acertar } = require('./palavras');
  const h = [['Não', 0.2, 0.4], ['importa,', 0.4, 1], ['Marcos!', 1.6, 2]].map(([p, ini, fim]) => ({ p, ini, fim }));
  const s = acertar([{ legenda: 'Não importa,', duracao: 1 }, { legenda: 'Marcos!', duracao: 1.5 }], h, 2.5);
  assert.deepStrictEqual(s.map(x => Number(x.duracao.toFixed(3))), [1.6, 0.9], 'a 2ª legenda entra com a palavra dela');
  assert.deepStrictEqual(s[0].palavras, [{ p: 'Não', inicio: 0.2, fim: 0.4 }, { p: 'importa,', inicio: 0.4, fim: 1.6 }]);
  const k = acertar([0, 1, 2].map(ativa => ({ legenda: 'Não importa, Marcos!', ativa, duracao: 1 })), h, 2.5);
  assert.deepStrictEqual(k.map(x => Number(x.duracao.toFixed(3))), [0.4, 1.2, 0.9], 'karaokê: um trecho por palavra');
  assert.strictEqual(acertar([{ legenda: 'outro texto bem maior', duracao: 1 }], h, 2.5)[0].duracao, 1, 'texto que não bate: não mexe');
});

t('visual: tela mostra manchete, editoria, progresso, foto com crédito; texto perigoso é neutralizado', () => {
  const h = v.htmlTela('cena', { tela: 'Inflação de *outubro*: 0,4%', legenda: 'segundo o IBGE', imagem: '/tmp/f.jpg', credito: 'Pexels / Ana',
    editoria: 'economia', indice: 2, total: 5, rotulo: 'ter., 24/11 · manhã' });
  assert.ok(h.includes('<b class="am">outubro</b>') && h.includes('<b class="am">0,4%</b>'));
  assert.ok(h.includes('Imagem ilustrativa · Pexels / Ana') && h.includes('economia') && h.includes(v.corEditoria('economia')));
  assert.strictEqual((h.match(/<i class="agora">/g) || []).length, 1);
  assert.strictEqual((h.match(/<i class="feito">/g) || []).length, 1);
  const sem = v.htmlTela('cena', { tela: 'x', editoria: 'mundo', indice: 3, total: 5 });
  assert.ok(sem.includes('class="semfoto"'));
  const ataque = v.htmlTela('cena', { tela: '<script>alert(1)</script>', indice: 1, total: 3 });
  assert.ok(!ataque.includes('<script>alert') && ataque.includes('&lt;script&gt;'));
  assert.ok(v.htmlTela('fechamento', { rotulo: 'às 07h30 e 18h30' }).includes('07h30'));
  assert.strictEqual(v.corEditoria('Política'), v.corEditoria('politica'));
});

t('fotos: retrato posado e comida fora de contexto são recusados; a foto precisa ser do assunto', () => {
  assert.ok(ft.fotoServe('empty senate chamber seats', 'senate chamber empty seats'));
  assert.ok(!ft.fotoServe('young woman portrait smiling', 'hospital corridor'));
  assert.ok(!ft.fotoServe('pancakes with honey', 'stack of coins'));
  assert.ok(!ft.fotoServe('beach sunset', 'hospital corridor'));
  assert.ok(ft.fotoServe('Soccer stadium lights at night', 'soccer stadium night'));
  // 02/12: adjetivo/nacionalidade sai das buscas mais largas (quase nenhuma foto tem a etiqueta "brazilian")
  assert.deepStrictEqual(ft.termosDeBusca('brazilian real banknotes'), ['brazilian real banknotes', 'real banknotes', 'real']);
  assert.deepStrictEqual(ft.termosDeBusca('brazilian ministry of finance building brasilia'),
    ['brazilian ministry of finance building brasilia', 'ministry finance', 'ministry']);
  assert.ok(ft.fotoServe('government ministry building', 'brazilian ministry of finance building brasilia'), 'o substantivo principal basta');
  assert.ok(!ft.fotoServe('brazilian flag beach', 'brazilian ministry of finance building'), 'só o adjetivo não basta');
  assert.strictEqual(ft.reservaDaEditoria('Economia'), 'money coins');
  assert.strictEqual(ft.reservaDaEditoria('saúde e ciência'), 'hospital');
  assert.strictEqual(ft.reservaDaEditoria('qualquer'), 'soccer stadium', '18/12: nunca mais "newspaper" (jornal alemão para o Tite)');
  for (const ed of ['mercado da bola', 'Brasileirão', 'seleção', 'copas', 'futebol internacional', 'resultados'])
    assert.ok(/soccer/.test(ft.reservaDaEditoria(ed)), 'editoria do VARzeiro sem termo de futebol: ' + ed);
  // vídeo de fundo: o arquivo mais perto de 1080 de altura, sem passar de 25 MB
  assert.strictEqual(ft.escolherArquivoDeVideo([{ url: 'a', altura: 360 }, { url: 'b', altura: 2160, bytes: 90e6 }, { url: 'c', altura: 1080, bytes: 12e6 },
    { url: 'd', altura: 720 }]).url, 'c');
  assert.strictEqual(ft.escolherArquivoDeVideo([{ url: 'a', altura: 360 }]), null);
  const comVideo = v.htmlAnimado({ tipo: 'cena', duracao: 3, legendas: [], fotos: [{ arquivo: '/tmp/a.mp4', credito: 'Pixabay', video: true, inicio: 0, fim: 3 }],
    dados: { tela: 'x', indice: 1, total: 1 } });
  assert.ok(comVideo.includes('<video class="fx"') && comVideo.includes('muted') && comVideo.includes('Vídeo ilustrativo'));
  // 04/12/2026: na página animada, $ pega UM elemento e $$ pega a LISTA. $('video.fx').map quebrava toda cena
  // ("Cannot read properties of null"), a página nunca ficava pronta e a filmagem caía sempre.
  assert.ok(!/(?<!\$)\$\('[^']*'\)\.(map|indexOf|forEach|filter)\(/.test(comVideo), 'use $$ (lista) antes de .map/.indexOf na página animada');
  // 25/11: a busca curta usa o ASSUNTO (as 1ªs palavras), não o cenário; e a foto tem de casar com o assunto
  assert.deepStrictEqual(ft.termosDeBusca('satellite in space orbit'), ['satellite in space orbit', 'satellite']);
  assert.ok(!ft.fotoServe('full moon night sky space', 'satellite in space orbit'), 'a Lua não serve para notícia de satélite');
  assert.ok(ft.fotoServe('satellite orbiting the earth', 'satellite in space orbit'));
});

// ================================================================== métricas (25/11)
const mt = require('./metricas');
t('métricas: nomes de cada rede viram os mesmos campos; tempo do Instagram em segundos', () => {
  assert.deepStrictEqual(mt.normalizar({ views: 120, reach: 90, likes: 7, comments: 2, shares: 3, saved: 1, ig_reels_avg_watch_time: 18400 }),
    { visualizacoes: 120, alcance: 90, curtidas: 7, comentarios: 2, compartilhamentos: 3, salvamentos: 1, tempo_medio_s: 18.4 });
  assert.deepStrictEqual(mt.normalizar({ blue_reels_play_count: 50, post_impressions_unique: 40 }), { visualizacoes: 50, alcance: 40 });
  assert.deepStrictEqual(mt.lerInsights({ data: [{ name: 'views', values: [{ value: 9 }] }, { name: 'reach', total_value: { value: 4 } }] }), { views: 9, reach: 4 });
  assert.deepStrictEqual(mt.lerMetricasBuffer([{ name: 'views', value: 30 }, { type: 'likes', value: 2 }]), { views: 30, likes: 2 });
  // nomes reais devolvidos pelo Buffer em 25/11/2026
  assert.deepStrictEqual(mt.normalizar({ Reactions: 4, Comments: 1, 'Video Views': 210, Shares: 2, Reach: 150, 'Avg. Watch Time (sec)': 21.37 }),
    { visualizacoes: 210, alcance: 150, curtidas: 4, comentarios: 1, compartilhamentos: 2, tempo_medio_s: 21.4 });
});

t('sondagem não é notícia (27/12): "procurado por", "interesse", "pode ser" saem antes da IA; fato confirmado fica', () => {
  assert.ok(r.ehSondagem('De saída da CBF, Rodrigo Caetano é procurado por gigante do Brasil para assumir direção de futebol'));
  assert.ok(r.ehSondagem('Palmeiras tem interesse em atacante do Boca'));
  assert.ok(r.ehSondagem('Fluminense fecha negócio com a MLS; Vasco fica perto de reforço do Cruzeiro'));
  assert.ok(!r.ehSondagem('Especulado no Vasco, Richarlison acerta com novo clube'), 'já tem o fato: acerta');
  assert.ok(!r.ehSondagem('Vasco recebe proposta do Atlético de Madrid de 10 milhões de euros por Andrey'), 'proposta recebida é fato');
  assert.ok(!r.ehSondagem('Brasil negocia amistosos com seis seleções europeias para março'), 'negociação oficial é fato');
  assert.ok(!r.ehSondagem('Van Dijk vira alvo de acusações'));
  assert.ok(/ehSondagem/.test(fs.readFileSync(path.join(__dirname, 'pautas.js'), 'utf8')) && /ehSondagem/.test(fs.readFileSync(path.join(__dirname, 'encomenda.js'), 'utf8')));
});

t('roteiro (auditoria 12/12): palavra de polícia fora de notícia policial e promessa de lance na tela viram alerta grave', () => {
  const cfg = c.lerConfig();
  const futebol = { n: 3, manchete: 'De saída da CBF, Rodrigo Caetano é procurado por gigante do Brasil', checagem: { afirmacoes: [{ texto: 'O Atlético procurou Rodrigo Caetano.' }] } };
  const policial = { n: 4, manchete: 'Polícia prende ex-dirigente procurado pela Justiça', checagem: { afirmacoes: [{ texto: 'A polícia cumpriu o mandado de prisão.' }] } };
  const k = { gancho_fala: 'Golaço de Mbappé na Inglaterra.', gancho_tela: 'Golaço de Mbappé', titulo: 'Real Madrid e Corinthians | VARzeiro',
    cenas: [{ noticia: 3, fala: 'Rodrigo Caetano foi procurado pelo Atlético.', tela: 'Rodrigo Caetano procurado' },
      { noticia: 4, fala: 'Ex-dirigente procurado pela Justiça foi preso.', tela: 'Ex-dirigente preso' }] };
  const amb = r.termosAmbiguos(k, [futebol, policial], cfg);
  assert.ok(amb.some(a => /cena 1: .*"procurado"/.test(a) && /troque por/.test(a)), 'Rodrigo Caetano procurado tinha de ser barrado');
  assert.ok(!amb.some(a => /cena 2/.test(a)), 'notícia policial pode usar "procurado" e "preso"');
  const prom = r.promessasVisuais(k, cfg);
  assert.ok(prom.some(a => /abertura: promete na tela.*golaco/.test(a)));
  assert.ok(r.travas(k, [futebol, policial], cfg).some(a => /sugere crime/.test(a) && /promete/.test(r.travas(k, [futebol, policial], cfg).join(' '))));
  // o editor trata os dois como problema GRAVE (corrige até 2 vezes; se não resolver, a notícia sai)
  const rv = fs.readFileSync(path.join(__dirname, 'revisor.js'), 'utf8');
  assert.ok(/promete na tela/.test(rv) && /crime/.test(rv.match(/const GRAVE = .*/)[0]));
  // normal não alerta
  assert.deepStrictEqual(r.promessasVisuais({ gancho_tela: 'Mbappé marca e Real vence', cenas: [{ tela: 'Real vence o Arsenal' }] }, cfg), []);
  assert.ok(cfg.termos_ambiguos.procurado && cfg.promessas_visuais.includes('golaco'), 'as listas ficam no config.yml');
});

t('títulos (auditoria 12/12): "Em Maiúscula Em Toda Palavra" vira o jeito normal; nome próprio e sigla ficam', () => {
  const noticias = [{ manchete: 'Messi renova com o Inter Miami até 2027', fontes: [{ titulo: 'Messi fica no Inter Miami - 08/12/2026 - Esporte' }],
    checagem: { afirmacoes: [{ texto: 'O Corinthians anunciou Ricardinho como executivo.' }] } }];
  const k = { gancho_tela: 'Messi Fica Até 2027', titulo: 'Inter Miami: Messi confirma futuro até 2027 | VARzeiro',
    cenas: [{ tela: 'Messi Fica No Inter Miami Em 2027' }, { tela: 'CBF Reformula Diretoria Da Seleção' },
      { tela: 'Ricardinho É Executivo No Corinthians' }, { tela: 'Real Madrid, Corinthians e Seleção' }, { tela: 'Corinthians 2 x 1 Palmeiras', placar: {} }] };
  r.maiusculasDasTelas(k, noticias);
  assert.strictEqual(k.gancho_tela, 'Messi fica até 2027');
  assert.strictEqual(k.cenas[0].tela, 'Messi fica no Inter Miami em 2027');
  assert.strictEqual(k.cenas[1].tela, 'CBF reformula diretoria da Seleção', 'sigla fica; Seleção é nome fixo');
  assert.strictEqual(k.cenas[2].tela, 'Ricardinho é executivo no Corinthians');
  assert.strictEqual(k.cenas[3].tela, 'Real Madrid, Corinthians e Seleção', 'título só de nomes não muda');
  assert.strictEqual(k.titulo, 'Inter Miami: Messi confirma futuro até 2027 | VARzeiro', 'título normal não muda');
  assert.strictEqual(r.capitalizacaoNormal('Brasil vence a Itália por 2 a 1'), 'Brasil vence a Itália por 2 a 1');
  assert.ok(!r.emTitleCase('Jorginho suspenso por 4 meses') && r.emTitleCase('Jorginho Suspenso Por Quatro Meses'));
  // manchete inteira em Title Case não "ensina" nome próprio
  assert.ok(!r.nomesProprios(['Flamengo Vence O Clássico']).has('vence'));
  assert.ok(r.nomesProprios(['O técnico do Flamengo falou']).has('flamengo'));
});

t('imagens (auditoria 12/12): sem imagem que combine vira cartão; prompt exige futebol; vídeo conferido em 3 quadros', () => {
  const V = require('./visual');
  const k = V.cartaoReserva({ tela: 'Tite deixa o Botafogo', destaque: '', contexto: '' });
  assert.strictEqual(k.icone, 'bola');
  assert.ok(V.ICONES.bola, 'falta o desenho da bola');
  assert.strictEqual(V.cartaoReserva({ tela: 'Corinthians capta R$ 65 mi', destaque: 'R$ 65 mi' }).icone, 'moeda', 'dinheiro → moeda');
  const P = require('./prompts').CONFERE_IMAGEM;
  for (const ex of ['partitura', 'jornais', 'xícara', 'boneco', 'pernas de criança', 'NA DÚVIDA, REPROVE', 'REMETER ao futebol'])
    assert.ok(P.includes(ex), 'o prompt perdeu o exemplo: ' + ex);
  assert.ok(/outro esporte/.test(P) && /escudo/.test(P) && /anatomia/.test(P));
  assert.ok(require('./imagens').pedidoConferencia({ tipo: 'quadros', descricao: 'soccer' }).includes('TRÊS QUADROS'));
  assert.deepStrictEqual(require('./fotos').momentosDosQuadros(20), [3, 10, 17]);
  assert.deepStrictEqual(require('./fotos').momentosDosQuadros(NaN), [], 'sem duração, fica só a amostra');
  assert.strictEqual(c.lerConfig().imagem_reserva, 'cartao');
  const prod = fs.readFileSync(path.join(__dirname, 'producao.js'), 'utf8');
  assert.ok(/nenhuma imagem passou na conferência; vira cartão de texto/.test(prod) && /editor tirou a imagem; vira cartão de texto/.test(prod));
});

t('métricas: post com ERRO no Buffer mostra o motivo e avisa no Telegram 1 vez por vídeo (17/12)', () => {
  assert.strictEqual(mt.motivoTexto({ message: 'Token expired', supportUrl: 'https://x' }), 'Token expired', 'link de ajuda não entra no motivo');
  assert.strictEqual(mt.motivoTexto(null), 'motivo não informado pelo Buffer');
  assert.strictEqual(mt.motivoTexto({ message: '' , code: 'AUTH' }), 'AUTH');
  const falha = { id: 'V261215-2', rede: 'youtube', titulo: 'Giro', falha_publicacao: true, motivo: 'Token expired' };
  const aviso = mt.avisoFalha([], falha);
  assert.ok(aviso.includes('YouTube não publicou V261215-2') && aviso.includes('Token expired'), aviso);
  assert.strictEqual(mt.avisoFalha([falha], Object.assign({}, falha)), null, 'o mesmo vídeo e rede não avisa de novo');
  assert.ok(mt.avisoFalha([Object.assign({}, falha, { rede: 'tiktok' })], falha), 'outra rede não conta');
  assert.strictEqual(mt.avisoFalha([], Object.assign({}, falha, { id: 'T261215-1' })), null, 'giro de teste não avisa');
  assert.strictEqual(mt.avisoFalha([], { id: 'V1', rede: 'youtube', erro: 'post ainda não saiu' }), null, 'agendado/sem números não é falha');
});

t('métricas: acha os posts de cada rede (Meta e Buffer) e para de medir depois de 14 dias', () => {
  const p = Object.assign(pautaTeste(), { status: 'video_aprovado', video: { duracao: 50 },
    redes: { instagram: { id: 'ig1', quando: '2026-11-25T13:00:00Z' }, facebook: { id: 'fb1', quando: '2026-11-25T12:00:00Z' } },
    buffer_auto: { tiktok: { id: 'tt1', quando: null, criado_em: '2026-11-25T13:00:00Z' } } });
  const ps = mt.postsPublicados([p], Date.parse('2026-11-26T00:00:00Z'));
  assert.deepStrictEqual(ps.map(x => x.rede + ':' + x.post).sort(), ['facebook:fb1', 'instagram:ig1', 'tiktok:tt1']);
  assert.strictEqual(ps[0].duracao, 50);
  assert.strictEqual(mt.postsPublicados([p], Date.parse('2026-12-20T00:00:00Z')).length, 0);
});

t('métricas: relatório soma as redes por giro, compara edições e mostra retenção em %', () => {
  const l = (id, rede, edicao, views, tempo) => ({ data: '2026-11-25T22:17:00Z', id, rede, edicao, editoria: 'economia', titulo: 'T ' + id, duracao: 50,
    numeros: { visualizacoes: views, curtidas: 1, tempo_medio_s: tempo } });
  const txt = mt.relatorio([l('G1', 'instagram', 'manhã', 100, 25), l('G1', 'tiktok', 'manhã', 300), l('G2', 'instagram', 'noite', 50, 10),
    Object.assign(l('G1', 'instagram', 'manhã', 1), { data: '2026-11-24T22:17:00Z' })], new Date('2026-11-25T23:00:00Z'));
  assert.ok(txt.includes('450 visualizações no total'), txt);
  assert.ok(txt.includes('Instagram: 75 views · assistem 35% do vídeo'), txt);
  assert.ok(txt.includes('manhã 400 (1) · noite 50 (1)'), txt);
  assert.ok(txt.indexOf('G1') < txt.indexOf('G2'));
  assert.ok(mt.relatorio([]).includes('ainda não há números'));
});

// ================================================================== seguidores (04/12)
const sg = require('./seguidores');
t('métricas: Facebook ganha curtidas, comentários e compartilhamentos (05/12)', () => {
  const r = mt.facebookSociais({ data: [{ name: 'post_video_likes_by_reaction_type', values: [{ value: { REACTION_LIKE: 3, REACTION_LOVE: 1 } }] },
    { name: 'post_video_social_actions', values: [{ value: { SHARE: 2, COMMENT: 5 } }] }] });
  assert.deepStrictEqual(r, { likes: 4, comments: 5, shares: 2 });
  assert.deepStrictEqual(mt.normalizar(r), { curtidas: 4, comentarios: 5, compartilhamentos: 2 }, 'a central entende os nomes');
  assert.deepStrictEqual(mt.facebookSociais({ data: [{ name: 'post_video_social_actions', values: [{ value: {} }] }] }), { comments: 0, shares: 0 });
  assert.deepStrictEqual(mt.facebookSociais({ data: [] }), {}, 'sem as métricas, não inventa zero');
});

t('YouTube direto (05/12): acha o vídeo pelo horário e traduz os números', () => {
  const y = require('./youtube');
  const videos = [{ id: 'v1', publicado: '2026-12-04T15:31:10Z' }, { id: 'v2', publicado: '2026-12-04T22:00:05Z' }];
  assert.strictEqual(y.escolherVideo(videos, '2026-12-04T15:30:00.000Z').id, 'v1');
  assert.strictEqual(y.escolherVideo(videos, '2026-12-04T21:00:00.000Z').id, 'v2');
  assert.strictEqual(y.escolherVideo(videos, '2026-12-05T09:00:00.000Z'), null, 'longe demais: não chuta');
  assert.strictEqual(y.escolherVideo(videos, null), null);
  assert.deepStrictEqual(y.numerosYoutube({ viewCount: '73', likeCount: '2', commentCount: '0', favoriteCount: '0' }),
    { visualizacoes: 73, curtidas: 2, comentarios: 0 });
  assert.deepStrictEqual(y.numerosYoutube({ viewCount: '5' }), { visualizacoes: 5 }, 'curtidas escondidas: não inventa zero');
  assert.strictEqual(typeof sg.idCanalYoutube, 'function');
});

t('seguidores: dia de Brasília, não grava duas vezes no mesmo dia, só aceita número de verdade', () => {
  assert.strictEqual(sg.diaBR(new Date('2026-12-05T01:17:00Z')), '2026-12-04', '22h17 de Brasília ainda é o dia 04');
  const linhas = [{ dia: '2026-12-04', rede: 'instagram', n: 10 }, { dia: '2026-12-03', rede: 'facebook', n: 5 }, { dia: '2026-12-04', rede: 'youtube', erro: 'x' }];
  assert.deepStrictEqual([...sg.jaGravadas(linhas, '2026-12-04')], ['instagram']);
  assert.deepStrictEqual([sg.numero(12), sg.numero('340'), sg.numero(0), sg.numero(null), sg.numero('abc'), sg.numero(-1), sg.numero(undefined)],
    [12, 340, 0, null, null, null, null]);
});
t('seguidores: acha o canal do YouTube no Buffer pelo nome do config.yml', () => {
  const canais = [{ service: 'tiktok', name: 'canal', serviceId: 't1' }, { service: 'youtube', name: 'Outro', serviceId: 'UCa' }, { service: 'youtube', name: 'Meu canal', serviceId: 'UCb' }];
  assert.strictEqual(sg.canalYoutube(canais, 'Meu canal'), 'UCb');
  assert.strictEqual(sg.canalYoutube(canais, 'Não existe'), '', 'com 2 canais e nome errado, não chuta');
  assert.strictEqual(sg.canalYoutube([canais[1]], 'Nome velho'), 'UCa', 'com 1 canal só, usa ele');
});

// ================================================================== vídeo animado (28/11)
const an = require('./animacao');
t('animação: cada palavra ganha seu tempo dentro da legenda (soma exata, palavra longa dura mais)', () => {
  const ws = an.palavrasComTempo('Covid volta a subir.', 1, 2);
  assert.deepStrictEqual(ws.map(w => w.p), ['Covid', 'volta', 'a', 'subir.']);
  assert.strictEqual(ws[0].inicio, 1);
  assert.strictEqual(ws[ws.length - 1].fim, 3);
  for (let i = 1; i < ws.length; i++) assert.strictEqual(ws[i].inicio, ws[i - 1].fim, 'sem buraco entre palavras');
  assert.ok(ws[3].fim - ws[3].inicio > ws[2].fim - ws[2].inicio, '"subir." (com ponto) dura mais que "a"');
  assert.deepStrictEqual(an.palavrasComTempo('', 0, 1), []);
});

t('animação: segmentos viram cenas com tempo local, legendas e janelas de foto', () => {
  const segs = [{ tipo: 'gancho', cena: -1, legenda: 'Abre.', duracao: 2 },
    { tipo: 'cena', cena: 0, legenda: 'um dois', duracao: 3, foto: 0 }, { tipo: 'cena', cena: 0, legenda: 'três quatro', duracao: 3, foto: 1 },
    { tipo: 'cena', cena: 0, legenda: 'cinco', duracao: 2, foto: 1 }, { tipo: 'fechamento', cena: -2, legenda: 'Fim.', duracao: 2 }];
  const fotoDe = s => s.tipo === 'fechamento' ? null : { arquivo: s.tipo === 'gancho' ? 'a.jpg' : ['a.jpg', 'b.jpg'][s.foto], credito: 'X' };
  const cenas = an.linhaDoTempo(segs, fotoDe, s => ({ tela: s.tipo }));
  assert.deepStrictEqual(cenas.map(cn => cn.tipo + ':' + cn.duracao + '@' + cn.inicioGlobal), ['gancho:2@0', 'cena:8@2', 'fechamento:2@10']);
  assert.deepStrictEqual(cenas[1].legendas.map(l => [l.inicio, l.fim]), [[0, 3], [3, 6], [6, 8]], 'tempo local da cena');
  assert.deepStrictEqual(cenas[1].fotos.map(f => [f.arquivo, f.inicio, f.fim]), [['a.jpg', 0, 3], ['b.jpg', 3, 8]], 'fotos iguais seguidas se juntam');
  assert.deepStrictEqual(cenas[2].fotos, []);
  // a notícia 1 continua o que a abertura já mostrou (vídeo de fundo não recomeça do zero)
  assert.deepStrictEqual(cenas[1].fotos.map(f => f.desde), [2, 0], 'a.jpg já passou 2 s na abertura');
  assert.strictEqual(cenas[0].fotos[0].desde, 0);
  // quadros: somados dão o vídeo inteiro, sem escorregar do áudio
  const q = an.quadrosDasCenas(cenas, 24);
  assert.strictEqual(q.reduce((s, x) => s + x.quantos, 0), 12 * 24);
  assert.strictEqual(q[1].primeiro, 48);
});

t('animação: o número do destaque conta até o valor; nome com número, ano e palavra ficam parados', () => {
  assert.strictEqual(an.contagem('17 mil', 1), '17 mil');
  assert.strictEqual(an.contagem('17 mil', 0), '0 mil');
  assert.strictEqual(an.contagem('4,64%', 1), '4,64%');
  assert.strictEqual(an.contagem('R$ 56 bi', 0.5), 'R$ 49 bi');
  assert.strictEqual(an.contagem('1.200 mortos', 1), '1.200 mortos');
  for (const fixo of ['Fim da 6x1', '3ª alta', '2026', 'Golpes com IA']) assert.strictEqual(an.contagem(fixo, 0.3), fixo, fixo);
});

t('animação: a página da cena tem a manchete palavra por palavra, os dados da legenda e texto sempre neutralizado', () => {
  assert.deepStrictEqual(v.palavrasDaManchete('Inflação sobe *0,22%* no VARzeiro').map(w => w.p + (w.am ? '*' : '')), ['Inflação', 'sobe', '0,22%*', 'no', 'VARzeiro']);
  const cena = { tipo: 'cena', duracao: 4, legendas: [{ inicio: 0, fim: 4, palavras: an.palavrasComTempo('O <b>dólar</b> cai', 0, 4) }],
    fotos: [{ arquivo: '/tmp/a.jpg', credito: 'Pexels', inicio: 0, fim: 4 }],
    dados: { tela: '<script>x</script>', editoria: 'economia', destaque: '5%', fonte: 'g1 · Folha', indice: 2, total: 3 } };
  const h = v.htmlAnimado(cena);
  assert.ok(h.includes('window.setT') && h.includes('class="fx"') && h.includes('<i class="agora"><b></b></i>'));
  assert.ok(!h.includes('<script>x</script>') && h.includes('&lt;script&gt;'), 'manchete é texto, nunca HTML');
  assert.ok(!/"O <b>/.test(h) && h.includes('\\u003cb>'), 'legenda vai como dado, sem virar HTML no meio do roteiro');
  assert.ok(v.htmlAnimado({ tipo: 'fechamento', duracao: 2, legendas: [], fotos: [], dados: { rotulo: 'às 07h30' } }).includes('07h30'));
  assert.strictEqual(cfg.animacao, true);
});

t('imagem de IA: descrição da cena + foco de cada termo; estilo proíbe rosto reconhecível e texto; tela diz só "Imagem ilustrativa"', () => {
  const im = require('./imagens');
  const cena = { imagem_ia: 'a supermarket aisle with price tags', imagens: ['supermarket prices', 'shopping cart'] };
  assert.strictEqual(im.promptDaImagem(cena, 0), 'a supermarket aisle with price tags');
  assert.ok(im.promptDaImagem(cena, 1).includes('focus on: shopping cart'));
  assert.strictEqual(im.promptDaImagem({ imagens: ['gas station'] }, 0), 'gas station', 'sem descrição, usa o termo de busca');
  assert.ok(/no recognizable faces/.test(im.ESTILO) && /No text/.test(im.ESTILO));
  const h = v.htmlAnimado({ tipo: 'cena', duracao: 3, legendas: [], fotos: [{ arquivo: '/tmp/a.jpg', credito: '', ia: true, inicio: 0, fim: 3 }],
    dados: { tela: 'x', indice: 1, total: 1 } });
  assert.ok(h.includes('"ia":true') && h.includes('Imagem ilustrativa') && !h.includes('gerada por IA'), 'a página sabe que a imagem é de IA, sem o aviso na tela (31/12)');
  assert.ok(h.includes('class="sombra cima"'), 'tela cheia: imagem no fundo com escurecimento');
  assert.strictEqual(cfg.imagens, 'ia');
  const k = pa.arrumarRoteiro({ cenas: [{ noticia: 1, imagens: ['a'], imagem_ia: '' }] }, pautaTeste().noticias, r.serieDaEdicao('manhã'));
  assert.strictEqual(k.cenas[0].imagem_ia, 'a', 'sem descrição de IA, cai no termo de busca');
});

t('trilhas: catálogo só com músicas próprias que existem na pasta; sorteio não repete a última', () => {
  const tr = require('./trilhas');
  const cat = tr.lerCatalogo();
  assert.ok(cat.length >= 2);
  for (const x of cat) assert.ok(fs.existsSync(path.join(tr.PASTA, x.arquivo)) && /própria/.test(x.licenca), x.arquivo);
  for (let i = 0; i < 20; i++) assert.notStrictEqual(tr.sortearTrilha(cat, [cat[0].arquivo]).arquivo, cat[0].arquivo);
  assert.strictEqual(tr.sortearTrilha([], []), null);
});

t('notificações: sem resumo noturno nem relatório de segunda; o token da Meta só avisa se houver problema', () => {
  assert.strictEqual(rt.avisoToken({ valido: true, nunca: true }), null);
  assert.ok(rt.avisoToken({ valido: false, erro: 'expirou' }).includes('inválido'));
  assert.ok(rt.avisoToken({ valido: true, nunca: false, vence_em: '2027-01-10T00:00:00Z' }).includes('VENCE'));
  const wf = n => fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', n), 'utf8');
  assert.ok(!wf('metricas.yml').includes("'17 12 * * 1'"), 'o relatório de segunda voltou');
  assert.ok(wf('metricas.yml').includes("'17 1 * * *'"), 'a coleta diária das métricas sumiu');
  assert.ok(!/telegram\('🚀/.test(fs.readFileSync(path.join(__dirname, 'cliques.js'), 'utf8')), '"🚀 no ar" voltou');
  assert.ok(!/telegram\('📊 Uso/.test(fs.readFileSync(path.join(__dirname, 'pautas.js'), 'utf8')), '"📊 Uso desta rodada" voltou');
});

t('agente revisor: aprova pauta limpa, corrige com alerta e, sem conserto, decide sozinho (na dúvida, fica de fora)', () => {
  const rv = require('./revisor');
  const sozinho = Object.assign({}, cfg, { revisor: 'sozinho', revisor_tentativas: 2 });
  const antes = new Date('2026-11-24T09:00:00Z');
  assert.strictEqual(rv.modo({}), 'desligado', 'sem a linha no config, fica desligado');
  assert.strictEqual(rv.modo({ revisor: 'qualquer' }), 'desligado');
  assert.strictEqual(rv.modo(cfg), cfg.revisor);
  const limpa = Object.assign(pautaTeste(), { alertas: [], revisor: { problemas: [] } });
  assert.strictEqual(rv.decidirPauta(limpa, 0, sozinho, antes).acao, 'aprovar');
  const comAlerta = Object.assign(pautaTeste(), { alertas: ['palavra proibida: "absurdo"'], revisor: { problemas: ['revisor: título enganoso'] } });
  const d = rv.decidirPauta(comAlerta, 0, sozinho, antes);
  assert.strictEqual(d.acao, 'ajustar');
  assert.ok(d.instrucao.includes('absurdo') && d.instrucao.includes('título enganoso'), 'a correção leva todos os problemas');
  assert.strictEqual(rv.decidirPauta(comAlerta, 0, Object.assign({}, sozinho, { revisor: 'sombra' }), antes).acao, 'chamar', 'em sombra quem decide é o Igor');
  // esgotou as correções: título com problema de conteúdo → o código troca por texto seguro
  const ts = rv.decidirPauta(comAlerta, 2, sozinho, antes);
  assert.strictEqual(ts.acao, 'texto_seguro');
  assert.deepStrictEqual(ts.campos, ['titulo']);
  const p1 = pautaTeste(); p1.roteiro.titulo = 'Título que promete demais'; rv.aplicarTextoSeguro(p1, ['titulo', 'pergunta', 'descricao']);
  assert.ok(!/promete/.test(p1.roteiro.titulo) && p1.roteiro.pergunta.endsWith('?') && p1.roteiro.descricao.includes('Inflação'));
  assert.deepStrictEqual(p1.texto_seguro, ['titulo', 'pergunta', 'descricao']);
  // palavra proibida achada na fala da cena 2 → corta a notícia daquela cena
  const pp = pautaTeste(); pp.roteiro.cenas[1].fala = 'Um projeto absurdo passou no Senado.';
  Object.assign(pp, { alertas: ['palavra proibida: "absurdo"'], revisor: { problemas: [] } });
  const corte = rv.decidirPauta(pp, 2, sozinho, antes);
  assert.strictEqual(corte.acao, 'cortar');
  assert.deepStrictEqual(corte.noticias, [pp.roteiro.cenas[1].noticia]);
  // já cortou 2 vezes e não sabe onde está o problema → descarta e busca outro; na 3ª tentativa da edição, sai com o que tem
  const sem = Object.assign(pautaTeste(), { alertas: ['opinião/adjetivo: trecho que toma lado'], revisor: { problemas: [] }, cortes: 2 });
  assert.strictEqual(rv.decidirPauta(sem, 2, sozinho, antes).acao, 'descartar');
  assert.strictEqual(rv.decidirPauta(Object.assign(sem, { descartes_edicao: 2 }), 2, sozinho, antes).acao, 'aprovar');
  // problema só de forma não segura o giro
  const forma = Object.assign(pautaTeste(), { alertas: ['abertura longa (12 palavras; o ideal é até 9)'], revisor: { problemas: [] } });
  const df = rv.decidirPauta(forma, 2, sozinho, antes);
  assert.strictEqual(df.acao, 'aprovar');
  assert.ok(/forma/.test(df.avisos[0]));
  // a IA da revisão não respondeu: valem as travas do código
  const semRevisao = Object.assign(pautaTeste(), { alertas: ['revisão automática não rodou (503): confira'] });
  assert.strictEqual(rv.decidirPauta(semRevisao, 0, sozinho, antes).acao, 'aprovar', 'sem IA, decidem as travas do código');
  assert.strictEqual(rv.decidirSemRevisor(Object.assign(pautaTeste(), { alertas: [] }), sozinho).acao, 'aprovar');
  assert.strictEqual(rv.decidirSemRevisor(Object.assign(pautaTeste(), { alertas: ['palavra proibida: "absurdo"'] }), sozinho).acao, 'descartar');
  assert.strictEqual(rv.decidirPauta(limpa, 0, sozinho, new Date('2026-11-25T00:00:00Z')).acao, 'descartar', 'giro vencido não sai');
  assert.ok(/aprovou/.test(rv.textoDecisao({ acao: 'aprovar', motivos: [] }, 'sozinho')));
  assert.ok(/sombra/.test(rv.textoDecisao({ acao: 'aprovar', motivos: [] }, 'sombra')));
});

t('agente revisor: vídeo limpo aprova; com problema refaz; quebrado não vai ao ar', () => {
  const rv = require('./revisor');
  const sozinho = Object.assign({}, cfg, { revisor: 'sozinho' });
  const antes = new Date('2026-11-24T09:00:00Z');
  const ok = { checagem: { problemas: [], duracao: 50 } };
  const ruim = { checagem: { problemas: ['vídeo sem áudio'], duracao: 50 } };
  assert.strictEqual(rv.decidirVideo(pautaTeste(), ok, sozinho, antes).acao, 'aprovar');
  assert.strictEqual(rv.decidirVideo(pautaTeste(), ruim, sozinho, antes).acao, 'refazer');
  assert.strictEqual(rv.decidirVideo(Object.assign(pautaTeste(), { revisor_video: { refeitos: 1 } }), ruim, sozinho, antes).acao, 'falhou', 'sem som não vai ao ar');
  const longo = { checagem: { problemas: ['longo demais: 82.0 s'], duracao: 82 } };
  assert.strictEqual(rv.decidirVideo(Object.assign(pautaTeste(), { revisor_video: { refeitos: 1 } }), longo, sozinho, antes).acao, 'aprovar', 'defeito que refazer não conserta: sai');
  assert.strictEqual(rv.decidirVideo(pautaTeste(), { checagem: { problemas: [] }, falhaAnimacao: 'x' }, sozinho, antes).acao, 'refazer');
  assert.strictEqual(rv.decidirVideo(pautaTeste(), ok, sozinho, new Date('2026-11-25T00:00:00Z')).acao, 'descartar', 'vencido não sai');
});

t('agente revisor assiste o vídeo: imagem ruim → troca; ainda ruim → fica de fora; sem conseguir assistir → aprova com aviso', () => {
  const rv = require('./revisor');
  const sozinho = Object.assign({}, cfg, { revisor: 'sozinho', cartoes: {} });
  const antes = new Date('2026-11-24T09:00:00Z');
  const ok = { checagem: { problemas: [], duracao: 50 } };
  assert.strictEqual(rv.decidirVideo(pautaTeste(), ok, sozinho, antes, { problemas: [], trocas: [] }).acao, 'aprovar');
  const viu = { problemas: ['no vídeo: 14s, foto da Lua numa notícia de satélite'], trocas: [{ cena: 2, termos: 'satellite in orbit' }] };
  const d = rv.decidirVideo(pautaTeste(), ok, sozinho, antes, viu);
  assert.strictEqual(d.acao, 'refazer');
  assert.deepStrictEqual(d.trocas, [{ cena: 2, termos: 'satellite in orbit' }]);
  const d2 = rv.decidirVideo(Object.assign(pautaTeste(), { revisor_video: { refeitos: 1 } }), ok, sozinho, antes, viu);
  assert.strictEqual(d2.acao, 'refazer', 'imagem ainda ruim: refaz sem ela');
  assert.deepStrictEqual(d2.semImagem, [2]);
  const semImg = pautaTeste(); semImg.roteiro.cenas[1].sem_imagem = true; semImg.revisor_video = { refeitos: 2 };
  assert.strictEqual(rv.decidirVideo(semImg, ok, sozinho, antes, viu).acao, 'aprovar', 'depois de tirar a imagem, sai');
  const cego = { problemas: [], trocas: [], avisos: ['o revisor não conseguiu assistir o vídeo (429)'] };
  const dc = rv.decidirVideo(pautaTeste(), ok, sozinho, antes, cego);
  assert.strictEqual(dc.acao, 'aprovar', 'sem conseguir ver, vale a checagem técnica');
  assert.ok(/assistir/.test(dc.avisos[0]));
  // faixas de tempo de cada notícia (para o Groq olhar os quadros certos)
  const fx = rv.faixasDasCenas([{ tipo: 'gancho', cena: -1, duracao: 3 }, { tipo: 'cena', cena: 0, duracao: 5 }, { tipo: 'cena', cena: 0, duracao: 4 }, { tipo: 'cena', cena: 1, duracao: 6 }]);
  assert.deepStrictEqual(fx.get(0), { ini: 3, fim: 12 });
  assert.deepStrictEqual(fx.get(1), { ini: 12, fim: 18 });
  // a troca usa o mesmo caminho do "cena 2: termos" do Igor
  const p = pautaTeste();
  assert.ok(/trocada/.test(k.trocarImagem(p, 'cena 2: satellite in orbit')));
  // 28/12/2026: a imagem que estava na cena entra na lista de erros; e cena sem imagem vira cartão, não foto genérica
  p.video = { imagens: [[], [{ id: 'openverse:9' }, { id: 'ia:x.jpg' }]] };
  k.trocarImagem(p, 'cena 2: satellite in orbit'); assert.deepStrictEqual(p.imagens_recusadas, ['openverse:9']);
  assert.deepStrictEqual(p.roteiro.cenas[1].imagens, ['satellite in orbit']);
  // linha do tempo: em que segundo começa cada parte
  const lt = rv.linhaDoTempo([{ tipo: 'gancho', cena: -1, duracao: 3 }, { tipo: 'cena', cena: 0, duracao: 5 }, { tipo: 'cena', cena: 0, duracao: 4 },
    { tipo: 'cena', cena: 1, duracao: 10 }, { tipo: 'fechamento', cena: -2, duracao: 3 }], { cenas: [{ noticia: 1 }] });
  assert.deepStrictEqual(lt, ['ABERTURA (mesma imagem da NOTÍCIA 1): 0s a 3s', 'NOTÍCIA 1: 3s a 12s', 'NOTÍCIA 2: 12s a 22s', 'FECHAMENTO: 22s a 25s']);
});

t('revisor do vídeo: uma numeração só (posição no vídeo); "abertura errada" falso não tira a imagem certa (07/12)', () => {
  const rv = require('./revisor');
  // como no G261205-1: a 1ª notícia do vídeo é a nº 3 da lista da pauta
  const p = pautaTeste();
  p.roteiro.cenas = [p.roteiro.cenas[2], p.roteiro.cenas[0], p.roteiro.cenas[1]];
  const fatos = rv.fatosPorPosicao(p);
  assert.deepStrictEqual(fatos.map(n => n.n), [1, 2, 3]);
  assert.strictEqual(fatos[0].assunto, p.noticias.find(n => n.n === p.roteiro.cenas[0].noticia).assunto);
  assert.ok(p.noticias.every((n, i) => n.n === i + 1), 'a pauta não é alterada');
  // o que o revisor diz em posição ("notícia 2") vira "cena 2" e aponta a 2ª parte do vídeo
  assert.strictEqual(rv.comoCena('Aos 30s, a imagem da notícia 2 não combina'), 'Aos 30s, a imagem da cena 2 não combina');
  assert.deepStrictEqual(rv.localizar('no vídeo: a imagem da cena 2 não combina', p.roteiro).noticias, [p.roteiro.cenas[1].noticia]);
});

t('agente revisor: agenda no horário da edição; edição passada e ainda válido → publica agora', () => {
  const pronta = () => Object.assign(pautaTeste(), { status: 'video_aprovado', video: { duracao: 50 }, revisor_agendar: '2026-11-24T09:00:00Z' });
  // edição 10h30 UTC (7h30), agora 9h UTC: agenda para a edição
  assert.deepStrictEqual(k.planoDoRevisor(pronta(), cfg, [], new Date('2026-11-24T09:00:00Z')), { agendar: '2026-11-24T10:30:00.000Z' });
  // edição já passou, giro vale até 17h37 UTC: o próximo horário livre (18h30 = 21h30 UTC) passa da validade → publica agora
  assert.deepStrictEqual(k.planoDoRevisor(pronta(), cfg, [], new Date('2026-11-24T12:00:00Z')), { publicarAgora: true });
  assert.deepStrictEqual(k.planoDoRevisor(pronta(), cfg, [], new Date('2026-11-24T18:00:00Z')), { vencida: true });
  assert.strictEqual(k.planoDoRevisor(Object.assign(pronta(), { agendado: '2026-11-24T10:30:00Z' }), cfg, [], new Date('2026-11-24T09:00:00Z')), null, 'já agendado');
  assert.strictEqual(k.planoDoRevisor(Object.assign(pronta(), { revisor_agendar: undefined }), cfg, [], new Date('2026-11-24T09:00:00Z')), null, 'aprovado pelo Igor: ele agenda');
});

t('aprovação manual do vídeo com o editor automático ligado: agenda sozinho na edição (09/12, [motor])', () => {
  const p = Object.assign(pautaTeste(), { status: 'com_video', video: { duracao: 50 } });
  const res = k.aplicarAcao(p, 'va', '08:07', '2026-11-24T09:00:00Z', { cfg: Object.assign({}, cfg, { revisor: 'sozinho' }), ocupados: [] });
  assert.ok(res.salvar && p.revisor_agendar, 'marcado para o agendamento automático');
  assert.ok(res.mensagem.includes('sozinho no horário da edição'));
  assert.ok(k.planoDoRevisor(p, cfg, [], new Date('2026-11-24T09:00:00Z')), 'o agendamento automático pega a pauta');
  const q = Object.assign(pautaTeste(), { status: 'com_video', video: { duracao: 50 } });
  k.aplicarAcao(q, 'va', '08:07', '2026-11-24T09:00:00Z', { cfg: Object.assign({}, cfg, { revisor: 'desligado' }) });
  assert.ok(!q.revisor_agendar, 'editor desligado: continua pedindo o 2º clique');
  const r = Object.assign(pautaTeste(), { status: 'com_video', video: { duracao: 50 }, agendado: '2026-11-24T21:30:00Z' });
  k.aplicarAcao(r, 'va', '08:07', '2026-11-24T09:00:00Z', { cfg: Object.assign({}, cfg, { revisor: 'sozinho' }) });
  assert.ok(!r.revisor_agendar, 'já agendado à mão: não mexe');
});

t('reserva Groq: formato do Gemini vira JSON Schema; sem a chave, não entra', () => {
  const sv = require('./servicos');
  const js = sv.paraJsonSchema({ type: 'OBJECT', properties: { itens: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
    id: { type: 'INTEGER' }, editoria: { type: 'STRING', enum: ['a', 'b'] } }, required: ['id'] } } }, required: ['itens'] });
  assert.deepStrictEqual(js, { type: 'object', properties: { itens: { type: 'array', items: { type: 'object',
    properties: { id: { type: 'integer' }, editoria: { type: 'string', enum: ['a', 'b'] } }, required: ['id'] } } }, required: ['itens'] });
  const guardada = process.env.GROQ_API_KEY;
  delete process.env.GROQ_API_KEY;
  assert.strictEqual(sv.groqPronto(cfg), false, 'sem o segredo, segue só com o Gemini');
  process.env.GROQ_API_KEY = 'x';
  assert.strictEqual(sv.groqPronto(cfg), !!cfg.groq_modelo);
  assert.strictEqual(sv.groqPronto(Object.assign({}, cfg, { groq_modelo: '' })), false, 'groq_modelo vazio desliga a reserva');
  if (guardada === undefined) delete process.env.GROQ_API_KEY; else process.env.GROQ_API_KEY = guardada;
});

t('editor: acha onde está o problema e corta a notícia', () => {
  const rv = require('./revisor');
  const p = pautaTeste();
  const k = p.roteiro;
  assert.deepStrictEqual(rv.localizar('revisor: notícia 3: frase que toma lado', k).noticias, [3]);
  assert.deepStrictEqual(rv.localizar('cena 1: o número 9 da tela não aparece nas matérias', k).noticias, [k.cenas[0].noticia]);
  assert.deepStrictEqual(rv.localizar('revisor: título: isca enganosa', k).campos, ['titulo']);
  assert.deepStrictEqual(rv.localizar('notícia 99: não existe', k).noticias, []);
  const sobram = rv.cortarNoticias(p, [2], ['opinião']);
  assert.strictEqual(sobram, 2);
  assert.ok(!p.noticias.some(n => n.n === 2) && p.cortadas[0].n === 2 && p.cortes === 1);
});

// ================================================================== piloto dos assuntos em alta (30/12/2026)
const al = require('./assuntos');
const LISTA_ALTA = { atualizado_em: '2026-12-31T10:00:00Z', itens: [
  { termo: 'goleiro', situacao: 'ideia', validade: 'dias', ultima: '2026-12-31T09:00:00Z', volume: 200, canais: [{ perfil: 'varzeiro' }], noticias: [{ titulo: 'Palmeiras anuncia contratação do goleiro Marcos Silva', link: 'https://x.com.br/1', veiculo: 'X' }, { titulo: 'link ruim', link: 'javascript:1' }] },
  { termo: 'venceu', situacao: 'ideia', validade: 'horas', ultima: '2026-12-29T09:00:00Z', canais: [{ perfil: 'varzeiro' }], noticias: [{ titulo: 'Velha', link: 'https://x.com.br/2' }] },
  { termo: 'outro canal', situacao: 'ideia', validade: 'dias', ultima: '2026-12-31T09:00:00Z', canais: [{ perfil: 'giro-60' }], noticias: [{ titulo: 'Imposto', link: 'https://x.com.br/3' }] }] };
const AGORA_ALTA = Date.parse('2026-12-31T13:37:00Z');
t('piloto dos assuntos: um dia sim, um dia não; só assunto do canal, dentro do prazo e de lista recente', () => {
  assert.notStrictEqual(al.grupoDoDia('2026-12-31T15:30:00Z'), al.grupoDoDia('2027-01-01T15:30:00Z'));
  assert.strictEqual(al.grupoDoDia('2026-12-31T04:00:00Z'), al.grupoDoDia('2027-01-01T02:00:00Z'), 'mesmo dia em Brasília');
  assert.deepStrictEqual(al.doCanal(LISTA_ALTA, AGORA_ALTA).map(q => [q.termo, q.manchetes.length]), [['goleiro', 1]]);
  assert.deepStrictEqual(al.doCanal(LISTA_ALTA, AGORA_ALTA + 30 * 3600000), []);
  assert.deepStrictEqual(al.doCanal(null), []);
});
t('piloto dos assuntos: no dia "alta" passa na frente e o roteiro é avisado; no dia "normal" só marca; desligado não muda nada', () => {
  const quentes = al.doCanal(LISTA_ALTA, AGORA_ALTA);
  const ordem = () => [{ titulo: 'Flamengo vence o Vasco por 2 a 0', nota: 9 }, { titulo: 'Goleiro Marcos Silva é anunciado pelo Palmeiras', nota: 7 }];
  const a = al.priorizar(ordem(), { grupo: 'alta', quentes }), b = al.priorizar(ordem(), { grupo: 'normal', quentes }), o = ordem();
  assert.deepStrictEqual([a[0].nota, a[0].em_alta, a.length], [7, 'goleiro', 2]);
  assert.deepStrictEqual([b[0].nota, b[1].em_alta], [9, 'goleiro']);
  assert.strictEqual(al.priorizar(o, null), o);
  assert.strictEqual(al.comoFeed({ grupo: 'alta', quentes }).length, 1);
  assert.deepStrictEqual([al.comoFeed({ grupo: 'normal', quentes }), al.comoFeed(null)], [[], []]);
  const ns = [{ n: 1 }, { n: 2, em_alta: 'goleiro' }];
  assert.ok(/NOTÍCIA 2\./.test(al.recado(ns, { grupo: 'alta' })) && !al.recado(ns, { grupo: 'alta' }).includes('goleiro'));
  assert.deepStrictEqual([al.recado(ns, { grupo: 'normal' }), al.recado(ns, null), al.registro(null)], ['', '', {}]);
  assert.strictEqual(pa.noticiaAprovada(a[0], {}, []).em_alta, 'goleiro', 'a marca fica guardada na pauta');
  assert.ok(!('em_alta' in pa.noticiaAprovada(o[0], {}, [])));
});
(async () => {
  const ed = { publicar_em: '2026-12-31T15:30:00Z' }, ligado = { assuntos_em_alta: { ligado: true } };
  assert.strictEqual(await al.preparar({}, ed, AGORA_ALTA, () => { throw new Error('não era para ler'); }), null);
  assert.deepStrictEqual((await al.preparar(ligado, ed, AGORA_ALTA, async () => ({ ok: false, status: 500 }))).quentes, []);
  assert.strictEqual((await al.preparar(ligado, ed, AGORA_ALTA, async () => ({ ok: true, json: async () => LISTA_ALTA }))).quentes.length, 1);
  // a manchete sugerida passa pelos mesmos filtros: sondagem e notícia com mais de 24 h ficam de fora
  const h = x => AGORA_ALTA - x * 3600000;
  const { candidatos } = await pa.coletar({ fontes: [], janela_horas: 14 }, [], AGORA_ALTA, [
    { titulo: 'Palmeiras anuncia contratação do goleiro Marcos Silva', data: h(2) }, { titulo: 'Clube sonda atacante argentino', data: h(2) }, { titulo: 'Santos vence clássico na Vila', data: h(25) }]);
  assert.deepStrictEqual(candidatos.map(x => x.titulo), ['Palmeiras anuncia contratação do goleiro Marcos Silva']);
  console.log('✅ piloto dos assuntos: desligado nem lê; lista fora do ar = giro normal; mesmos filtros para a sugestão');
})().catch(e => { console.error('❌ piloto dos assuntos: ' + e.message); process.exitCode = 1; });

// ================================================================== pauta sob encomenda (03/12/2026)
const en = require('./encomenda');
t('encomenda: pedido limpo, ID E<AAMMDD>-<n> sem repetir, validade da notícia', () => {
  assert.strictEqual(en.limparPedido('  Palmeiras \n anuncia   técnico '), 'Palmeiras anuncia técnico');
  assert.strictEqual(en.limparPedido('   '), '');
  assert.strictEqual(en.limparPedido('x'.repeat(900)).length, en.LIMITE);
  const agora = new Date('2026-12-03T15:00:00Z');   // 12h de Brasília
  assert.strictEqual(en.novoIdEncomenda(agora, []), 'E261203-1');
  assert.strictEqual(en.novoIdEncomenda(agora, ['E261203-1.json', 'E261203-3.json', 'E261202-9.json']), 'E261203-4');
  assert.strictEqual(en.venceEm({ janela_horas_extra: 24 }, agora), '2026-12-04T15:00:00.000Z');
});

t('encomenda: pendente válida entra no giro; vencida não; barrada nunca', () => {
  const agora = new Date('2026-12-03T15:00:00Z');
  const lista = [
    { id: 'E261203-1', status: 'pendente', vence_em: '2026-12-04T10:00:00Z', noticia: {} },
    { id: 'E261202-1', status: 'pendente', vence_em: '2026-12-03T14:59:00Z', noticia: {} },
    { id: 'E261203-2', status: 'barrada', vence_em: '2026-12-04T10:00:00Z' },
    { id: 'E261201-1', status: 'no_giro', vence_em: '2026-12-04T10:00:00Z', noticia: {} },
  ];
  const { validas, vencidas } = pa.separarEncomendas(lista, agora);
  assert.deepStrictEqual(validas.map(e => e.id), ['E261203-1']);
  assert.deepStrictEqual(vencidas.map(e => e.id), ['E261202-1']);
});

t('encomenda: notícia pedida vai na frente, é obrigatória no roteiro e o código confere se entrou', () => {
  const p = pautaTeste();
  const pedida = Object.assign(p.noticias[2], { encomenda: 'E261203-1' });
  // vai na frente das aprovadas do RSS: escolherNoticias pega primeiro
  const escolhidas = r.escolherNoticias([pedida, p.noticias[0], p.noticias[1]], 5);
  assert.strictEqual(escolhidas[0].encomenda, 'E261203-1');
  assert.ok(/OBRIGATÓRIA.*NOTÍCIA 1\b/.test(pa.obrigatorias(escolhidas)));
  assert.strictEqual(pa.obrigatorias(p.noticias.filter(n => !n.encomenda)), '');
  const roteiro = { cenas: [{ noticia: 2 }, { noticia: 3 }] };
  assert.deepStrictEqual(pa.faltandoNoGiro(escolhidas, roteiro).map(n => n.encomenda), ['E261203-1']);
  roteiro.cenas.push({ noticia: 1 });
  assert.strictEqual(pa.faltandoNoGiro(escolhidas, roteiro).length, 0);
  // no Telegram, a notícia aparece marcada
  const pauta = pautaTeste();
  pauta.noticias[0].encomenda = 'E261203-1';
  assert.ok(pa.formatarPauta(pauta).includes('📝 (seu pedido)'));
});

t('encomenda: depois do editor — entrou, cortada (na dúvida, fica de fora) ou volta para a fila', () => {
  const p = pautaTeste();
  p.noticias[0].encomenda = 'E1';
  p.cortadas = [{ n: 9, encomenda: 'E2', motivos: ['detalhe sem fonte'] }];
  const d = pa.destinoDasEncomendas(p, ['E1', 'E2', 'E3']);
  assert.deepStrictEqual(d, [{ id: 'E1', status: 'no_giro' }, { id: 'E2', status: 'cortada', motivo: 'detalhe sem fonte' }, { id: 'E3', status: 'pendente' }]);
  // giro descartado: o pedido não cortado continua na fila para o novo giro
  p.status = 'descartada';
  assert.strictEqual(pa.destinoDasEncomendas(p, ['E1'])[0].status, 'pendente');
  // o corte do editor guarda de qual pedido era a notícia
  const rv = require('./revisor');
  const q = pautaTeste();
  q.noticias[1].encomenda = 'E4';
  rv.cortarNoticias(q, [2], ['opinião']);
  assert.strictEqual(q.cortadas[0].encomenda, 'E4');
});

t('encomenda: aviso no Telegram (passou / não passou / vence antes do giro) e próxima edição sem giro', () => {
  const p = pautaTeste();
  const e = { id: 'E261203-1', pedido: 'Seleção vence amistoso', status: 'pendente', vence_em: '2026-12-04T15:00:00Z', noticia: p.noticias[2] };
  const amanha = { nome: 'dia', publicar_em: '2026-12-04T15:30:00Z' }, hoje = { nome: 'dia', publicar_em: '2026-12-03T15:30:00Z' };
  assert.ok(en.textoAviso(e, hoje).includes('Passou na checagem: ' + p.noticias[2].checagem.fato_central));
  assert.ok(en.textoAviso(e, hoje).includes('notícia obrigatória no próximo giro'));
  assert.ok(en.textoAviso(e, { publicar_em: '2026-12-04T18:00:00Z' }).includes('não vai dar tempo'));
  const b = en.textoAviso({ id: 'E261203-2', pedido: 'Flamengo sonda atacante', status: 'barrada', motivo: 'a triagem deu nota 0' }, amanha);
  assert.ok(b.includes('Não passou') && b.includes('a triagem deu nota 0'));
  // giro de hoje já montado: o pedido entra no de amanhã
  const cfgDia = { edicoes: [{ nome: 'dia', publica: '12:30' }] };
  const agora = new Date('2026-12-03T13:00:00Z');   // 10h de Brasília
  assert.strictEqual(en.proximaEdicao(cfgDia, agora, []).publicar_em, '2026-12-03T15:30:00.000Z');
  assert.strictEqual(en.proximaEdicao(cfgDia, agora, [{ edicao: { publicar_em: '2026-12-03T15:30:00.000Z' }, status: 'aguardando' }]).publicar_em,
    '2026-12-04T15:30:00.000Z');
});

t('encomenda: workflow válido, texto só por env, grupo de concorrência próprio, testes antes', () => {
  const yaml = require('js-yaml');
  const txt = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'encomenda.yml'), 'utf8');
  const w = yaml.load(txt);
  assert.strictEqual(w.on.workflow_dispatch.inputs.pauta.required, true);
  assert.strictEqual(w.on.workflow_dispatch.inputs.origem.default, 'github');
  assert.notStrictEqual(w.concurrency.group, 'giro-dados');
  const job = w.jobs.encomenda;
  assert.strictEqual(job.env.PAUTA, '${{ inputs.pauta }}');
  const runs = job.steps.filter(s2 => s2.run).map(s2 => s2.run);
  assert.ok(runs.every(x => !/inputs\./.test(x)), 'o texto do pedido nunca pode ir direto no run:');
  assert.ok(runs.indexOf('node robo/teste.js') >= 0 && runs.indexOf('node robo/teste.js') < runs.indexOf('node robo/encomenda.js'));
  assert.ok(runs.indexOf('node robo/encomenda.js') < runs.indexOf('node robo/encomenda.js --enviar'));
  assert.ok(runs.filter(x => /git add/.test(x)).every(x => /git add dados\/encomendas /.test(x)), 'só salva a pasta dos pedidos');
});

t('workflows: o npm só roda se o cache das dependências faltar (14/12/2026: o GitHub congelava no npm)', () => {
  const pasta = path.join(__dirname, '..', '.github', 'workflows');
  for (const f of fs.readdirSync(pasta).filter(x => x.endsWith('.yml'))) {
    const txt = fs.readFileSync(path.join(pasta, f), 'utf8');
    assert.ok(!/npm test/.test(txt.replace(/#.*$/gm, '')), f + ': testes com node robo/teste.js, não npm test');
    assert.ok(!/cache: npm/.test(txt), f + ': o cache é da pasta node_modules, não do npm');
    for (const linha of txt.split('\n').filter(l => /npm ci/.test(l)))
      assert.ok(/bash ferramentas\/instalar\.sh \|\| npm ci/.test(linha), f + ': npm ci só se o instalador sem npm falhar');
    if (/npm ci/.test(txt)) assert.ok(/path: node_modules/.test(txt), f + ': falta o passo que recupera o node_modules');
  }
});

t('pautas: vigia sem npm chama outra rodada e derruba a travada (no máximo 2 extras, nunca no botão manual)', () => {
  const w = require('js-yaml').load(fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'pautas.yml'), 'utf8'));
  const vg = w.jobs.vigia;
  assert.ok(vg && !vg.needs, 'o vigia roda ao lado da rodada');
  assert.ok(/workflow_dispatch/.test(vg.if) && /tentativa \|\| 0\) < 2/.test(vg.if));
  const run = vg.steps.map(s2 => s2.run || '').join('\n');
  assert.ok(!/npm/.test(run));
  assert.ok(/Montar o giro/.test(run) && w.jobs.pautas.steps.some(s2 => s2.name === 'Montar o giro'), 'o nome do passo tem de bater');
  assert.ok(run.indexOf('dispatches') < run.indexOf('force-cancel'), 'chama a nova antes de derrubar (o cancelamento derruba o vigia também)');
  assert.ok(/event_type=largada/.test(run) && w.on.repository_dispatch.types.includes('largada'));
  assert.strictEqual(w.jobs.pautas.name || 'pautas', 'pautas', 'o vigia procura o job pelo nome "pautas"');
});

// ================================================================== edições de placar (07/12/2026)
const pl = require('./placar');
// resposta da ESPN resumida (formato real de 07/12/2026: scoreboard?dates=20261202&lang=pt&region=br)
const time = (nome, sigla) => ({ displayName: nome, shortDisplayName: nome, name: nome, abbreviation: sigla });
const evento = (id, data, casa, fora, gc, gf, status = 'STATUS_FULL_TIME', extra = {}) => ({ id, date: data, name: fora.name + ' em ' + casa.name,
  status: { type: { name: status, state: status === 'STATUS_IN_PROGRESS' ? 'in' : status === 'STATUS_SCHEDULED' ? 'pre' : 'post',
    completed: /FULL|FINAL/.test(status), detail: 'Finalizado' } },
  competitions: [{ competitors: [Object.assign({ homeAway: 'home', score: String(gc), team: casa }, extra.casa || {}),
    Object.assign({ homeAway: 'away', score: String(gf), team: fora }, extra.fora || {})] }] });
const ESPN_BRA = { events: [
  evento('1', '2026-12-03T00:30Z', time('Flamengo', 'FLA'), time('Chapecoense', 'CHA'), 0, 0),
  evento('2', '2026-12-03T00:30Z', time('Athletico Paranaense', 'CAP'), time('São Paulo', 'SAO'), 2, 1),
  evento('3', '2026-12-02T22:00Z', time('Bahia', 'BAH'), time('Atlético-MG', 'CAM'), 1, 1, 'STATUS_POSTPONED'),
  evento('4', '2026-12-03T03:30Z', time('Grêmio', 'GRE'), time('Inter', 'INT'), 3, 0),   // 0h30 do dia 3 em Brasília: é de outro dia
] };
const ligaBra = { codigo: 'bra.1', nome: 'Brasileirão' };

t('placar: ESPN — um dia de Brasília pede 3 dias à API (ela agrupa no fuso dos EUA); placar de ontem e fechamento de hoje', () => {
  assert.deepStrictEqual(pl.datasConsulta('2026-12-02'), ['20261201', '20261202', '20261203']);
  assert.strictEqual(pl.urlPlacar('bra.1', '20261202'), 'https://site.api.espn.com/apis/site/v2/sports/soccer/bra.1/scoreboard?dates=20261202&lang=pt&region=br');
  assert.strictEqual(pl.diaAlvo({ tipo: 'placar', publicar_em: '2026-12-07T11:00:00.000Z' }), '2026-12-06');
  assert.strictEqual(pl.diaAlvo({ tipo: 'fechamento', publicar_em: '2026-12-08T02:50:00.000Z' }), '2026-12-07');
  assert.strictEqual(pl.isoDiaBR(new Date('2026-12-03T00:30Z')), '2026-12-02');   // 21h30 de Brasília
});

t('placar: lê a resposta da ESPN — só encerrados do dia, sem adiado, nomes oficiais (config placar.nomes)', () => {
  const jogos = pl.lerJogos(ESPN_BRA, ligaBra, { nomes: cfgReal.placar.nomes, proibidas: cfgReal.palavras_proibidas });
  assert.strictEqual(jogos.length, 4);
  assert.strictEqual(jogos[1].mandante, 'Athletico-PR');
  assert.ok(jogos[2].adiado && !jogos[2].final);
  const dia = pl.jogosDoDia(jogos.concat(jogos), '2026-12-02');            // repetido (2 consultas) conta uma vez
  assert.deepStrictEqual(dia.jogos.map(j => j.id), ['1', '2']);
  // apelido/palavra proibida no nome: usa a sigla (o canal é neutro)
  assert.strictEqual(pl.nomeTime(time('Urubu FC', 'URU'), { proibidas: ['urubu'] }), 'URU');
  // seleção: só os jogos do Brasil
  const amistosos = { events: [evento('9', '2026-12-09T23:00Z', time('Peru', 'PER'), time('Panamá', 'PAN'), 1, 0),
    evento('10', '2026-12-09T23:00Z', time('Brasil', 'BRA'), time('Japão', 'JPN'), 2, 0)] };
  assert.deepStrictEqual(pl.lerJogos(amistosos, { codigo: 'fifa.friendly', nome: 'Amistoso', times: ['Brasil'] }).map(j => j.id), ['10']);
  // jogo rolando conta (o fechamento espera um pouco por ele), mas não entra
  const rolando = pl.lerJogos({ events: [evento('5', '2026-12-03T00:30Z', time('A', 'A'), time('B', 'B'), 1, 0, 'STATUS_IN_PROGRESS')] }, ligaBra);
  assert.deepStrictEqual([pl.jogosDoDia(rolando, '2026-12-02').jogos.length, pl.jogosDoDia(rolando, '2026-12-02').emAndamento], [0, 1]);
});

const jogoP = (id, liga, competicao, m, v, gm, gv, extra = {}) => Object.assign({ id, liga, competicao, inicio: '2026-12-06T20:00:00.000Z', dia: '2026-12-06',
  estado: 'post', final: true, mandante: m, visitante: v, gols_mandante: gm, gols_visitante: gv, penaltis: null }, extra);
const jogosP = [jogoP('1', 'bra.1', 'Brasileirão', 'Flamengo', 'Palmeiras', 2, 1), jogoP('2', 'bra.1', 'Brasileirão', 'Bahia', 'Vasco', 0, 0),
  jogoP('3', 'eng.1', 'Premier League', 'Arsenal', 'Tottenham Hotspur', 3, 3), jogoP('4', 'ger.1', 'Alemão', 'Schalke 04', 'Borussia Dortmund', 1, 2),
  jogoP('5', 'bra.copa_do_brazil', 'Copa do Brasil', 'Grêmio', 'Palmeiras', 1, 1, { penaltis: { mandante: 3, visitante: 4 } })];

t('placar: um bloco por competição na ordem do config; passou do limite, a liga de trás fica de fora', () => {
  const { blocos, cortados } = pl.montarBlocos(jogosP, cfgReal.placar.ligas, 24);
  assert.deepStrictEqual(blocos.map(b => b.competicao), ['Brasileirão', 'Copa do Brasil', 'Premier League', 'Alemão']);
  assert.strictEqual(cortados.length, 0);
  const curto = pl.montarBlocos(jogosP, cfgReal.placar.ligas, 3);
  assert.deepStrictEqual(curto.blocos.map(b => b.competicao), ['Brasileirão', 'Copa do Brasil']);
  assert.deepStrictEqual(curto.cortados.map(j => j.id).sort(), ['3', '4']);
});

t('placar: roteiro escrito pelo código — placar por extenso na fala, sem algarismo, 1 fato na abertura, passa nas travas', () => {
  const { blocos } = pl.montarBlocos(jogosP, cfgReal.placar.ligas, 24);
  const k = pl.montarRoteiro('placar', blocos, '2026-12-06', { ligas: cfgReal.placar.ligas });
  assert.strictEqual(k.gancho_fala, 'Flamengo vence Palmeiras por dois a um.');
  assert.ok(k.cenas[0].fala.startsWith('No Brasileirão: Flamengo dois, Palmeiras um. Bahia zero, Vasco zero.'), k.cenas[0].fala);
  assert.ok(k.cenas[1].fala.includes('Na Copa do Brasil') && k.cenas[1].fala.includes('nos pênaltis, Palmeiras venceu por quatro a três'));
  assert.ok(k.cenas[3].fala.includes('Schalke um, Borussia Dortmund dois'), 'número do nome do time sai da fala');
  assert.ok(k.titulo.startsWith('Placar de ontem (06/12)') && k.serie === 'Placar de ontem');
  const noticias = pl.noticiasDoPlacar(blocos, '2026-12-06');
  const alertas = r.travas(k, noticias, pl.cfgDoPlacar(cfgReal, { limites: { duracao_min_seg: 10, duracao_max_seg: 90 } }));
  assert.deepStrictEqual(alertas, [], alertas.join(' | '));
  assert.deepStrictEqual(pl.conferirPlacares(k, [].concat(...blocos.map(b => b.jogos))), []);
  // incompleto: o aviso vai na tela e na fala
  const inc = pl.montarRoteiro('fechamento', blocos, '2026-12-06', { incompleto: true });
  assert.ok(inc.gancho_tela.includes('pode estar incompleto') && inc.cenas[0].fala.startsWith('Hoje a lista pode estar incompleta.'));
  assert.strictEqual(inc.serie, 'Fechamento da noite');
});

t('placar: o editor confere cada placar contra a ESPN — errado é remontado, depois cortado; nunca vai ao ar', () => {
  const rv = require('./revisor');
  const { blocos } = pl.montarBlocos(jogosP, cfgReal.placar.ligas, 24);
  const oficiais = [].concat(...blocos.map(b => b.jogos));
  const k = pl.montarRoteiro('placar', blocos, '2026-12-06', {});
  k.cenas[2].placar.jogos[0].gols_mandante = 9;                             // cartão adulterado na Premier League
  k.cenas[0].fala = k.cenas[0].fala.replace('Flamengo dois', 'Flamengo três');
  const probs = pl.conferirPlacares(k, oficiais);
  assert.ok(probs.some(m => m.startsWith('notícia 3: o cartão diz Arsenal 9 x 3')), probs.join(' | '));
  assert.ok(probs.some(m => m.startsWith('notícia 1: a fala')));
  const pauta = { categoria: 'placar', roteiro: k, alertas: [], vence_em: '2026-12-07T15:00:00Z' };
  const sozinho = Object.assign({}, cfgReal, { revisor: 'sozinho' });
  const quando = new Date('2026-12-07T10:30:00Z');
  assert.strictEqual(rv.decidirPlacar(pauta, probs, [], 0, sozinho, quando).acao, 'refazer');
  const corte = rv.decidirPlacar(pauta, probs, [], 1, sozinho, quando);
  assert.deepStrictEqual([corte.acao, corte.noticias.sort()], ['cortar', [1, 3]]);
  assert.strictEqual(rv.decidirPlacar(pauta, [], ['revisor: abertura fraca'], 0, sozinho, quando).acao, 'aprovar');
  assert.strictEqual(rv.decidirPlacar(pauta, probs, [], 0, Object.assign({}, cfgReal, { revisor: 'sombra' }), quando).acao, 'chamar');
  assert.strictEqual(rv.decidirPlacar(pauta, [], [], 0, sozinho, new Date('2026-12-07T16:00:00Z')).acao, 'descartar');   // venceu
  // jogo que some ou aparece do nada também é pego
  assert.ok(pl.conferirPlacares(pl.montarRoteiro('placar', blocos.slice(0, 1), '2026-12-06', {}), oficiais).some(m => /ficou fora do vídeo/.test(m)));
  // vídeo do placar: não há imagem para trocar; refaz 1 vez e depois vai (a não ser que esteja quebrado)
  const res = { checagem: { problemas: ['curto demais: 9.0 s'] } };
  const pv = { categoria: 'placar', roteiro: k, vence_em: '2026-12-07T15:00:00Z' };
  assert.deepStrictEqual(rv.decidirVideo(pv, res, sozinho, quando).trocas, []);
  pv.revisor_video = { refeitos: 1 };
  assert.strictEqual(rv.decidirVideo(pv, res, sozinho, quando).acao, 'aprovar');
});

t('placar: cartão só com texto (sem imagem, escudo ou logo), em páginas de até 7 jogos; legenda das redes lista os resultados', () => {
  const html = v.htmlPlacar({ tipo: 'cena', duracao: 6, legendas: [], dados: { rotulo: 'seg., 07/12 · placar',
    placar: { titulo: 'Brasileirão', subtitulo: 'Resultados · 06/12', jogos: jogosP, fonte: 'ESPN' } } });
  assert.ok(html.includes('Flamengo') && html.includes('2 x 1') && html.includes('pên. 3 x 4') && html.includes('Fonte: ESPN'));
  assert.ok(!/<img|<video|url\(/i.test(html.replace(/@import url\([^)]*\)/, '')), 'cartão de placar não leva imagem');
  assert.strictEqual(v.paginasDoPlacar(new Array(15).fill(0)).length, 3);
  const { blocos } = pl.montarBlocos(jogosP, cfgReal.placar.ligas, 24);
  const pauta = { categoria: 'placar', placar: { fonte: 'espn', incompleto: true }, noticias: pl.noticiasDoPlacar(blocos, '2026-12-06'),
    roteiro: pl.montarRoteiro('placar', blocos, '2026-12-06', {}) };
  const leg = r.legendaRede(pauta, 'instagram');
  assert.ok(leg.includes('Flamengo 2 x 1 Palmeiras') && leg.includes('Grêmio 1 x 1 Palmeiras (pênaltis: 3 x 4)'));
  assert.ok(leg.includes('Fontes: ESPN') && leg.includes('pode estar incompleta') && !leg.includes('checada em 2 veículos'));
});

t('placar: ESPN fora do ar — pelas manchetes, só o placar que está em 2 veículos diferentes', () => {
  const m = (n, dominio, titulo) => ({ n, dominio, titulo, url: 'https://' + dominio + '/' + n });
  const manchetes = [m(1, 'ge.globo.com', 'Flamengo vence o Palmeiras por 2 a 1 no Maracanã'), m(2, 'uol.com.br', 'Flamengo 2 x 1 Palmeiras: veja os gols'),
    m(3, 'ge.globo.com', 'Bahia e Vasco ficam no 0 a 0'), m(4, 'globo.com', 'Bahia 0 x 0 Vasco')];
  const ok = pl.confirmarPelasManchetes([{ competicao: 'Brasileirão', mandante: 'Flamengo', visitante: 'Palmeiras', gols_mandante: 2, gols_visitante: 1 },
    { competicao: 'Brasileirão', mandante: 'Bahia', visitante: 'Vasco', gols_mandante: 0, gols_visitante: 0 },
    { competicao: 'Brasileirão', mandante: 'Flamengo', visitante: 'Palmeiras', gols_mandante: 3, gols_visitante: 1 }], manchetes);
  assert.deepStrictEqual(ok.map(j => r.linhaPlacar(j)), ['Flamengo 2 x 1 Palmeiras']);   // Bahia: os 2 são do mesmo grupo (globo)
  assert.deepStrictEqual(ok[0].fontes, [1, 2]);
});

t('placar: config — ligas com código e nome, edições com tipo e largada', () => {
  assert.ok(cfgReal.placar.ligas.length >= 10 && cfgReal.placar.ligas.every(l => /^[a-z]+\.[a-z0-9._]+$/.test(l.codigo) && l.nome));
  assert.ok(cfgReal.placar.ligas.some(l => l.codigo === 'bra.copa_do_brazil'), 'o código da Copa do Brasil na ESPN é "copa_do_brazil"');
  assert.deepStrictEqual(agd.edicoes(cfgReal).map(e => e.tipo), ['giro', 'tatica']);
});

// ================================================================== post de tática feito pelo robô (27/12/2026)
{
  const tt = require('./tatica'), { MOVIMENTOS } = require('../confronto/movimentos'), { RESPOSTAS, montarDuelo } = require('../confronto/respostas'), temas = tt.lerTemas();
  const h = k => temas.historicos.find(x => x.chave === k), santos = tt.timeDaLista(h('santos62')), milan = tt.timeDaLista(h('milan89')), holanda = tt.timeDaLista(h('holanda74'));
  const pauta = (id, tipo, chave, criada_em, extra) => Object.assign({ id, criada_em, categoria: 'tatica', status: 'video_aprovado', redes: { instagram: { id: 1 } },
    tatica: { tipo, chave, opcoes: [{ letra: 'A', chave: 'milan89', nome: 'Milan 89' }, { letra: 'B', chave: 'santos62', nome: 'Santos 62' }, { letra: 'C', chave: 'x', nome: 'X' }] } }, extra);
  t('tática: temas do arquivo têm escalação de 11, uniforme e duelos que existem', () => {
    for (const x of temas.historicos) {
      assert.ok(x.chave && x.nome && x.busca && (x.jogo || x.lugares || x.ficha), 'tema incompleto: ' + x.chave);
      if (!x.jogo) { const T = tt.timeDaLista(x), nums = Object.values(T.lugares); assert.strictEqual(new Set(nums).size, 11, x.chave); assert.ok(nums.every(n => T.jogadores[n]), x.chave + ': camisa sem jogador'); }
      else assert.ok(x.uniforme && /^\d{8}$/.test(x.jogo.data));
    }
    for (const d of temas.duelos) assert.ok(d.length === 2 && d.every(h), 'duelo com time que não existe: ' + d);
    assert.ok(temas.historicos.length >= 4 && temas.duelos.length >= 4, 'a votação precisa de 3 opções além do tema');
  });
  t('tática: os tipos se revezam, o mais votado vem primeiro e tema recente não repete', () => {
    assert.strictEqual(tt.proximoTipo([]), 'em_alta');
    const ps = [pauta('V261228-2', 'historico', 'brasil82', '2026-12-28T20:00:00Z')];
    assert.strictEqual(tt.proximoTipo(ps), 'duelo');
    assert.strictEqual(tt.proximoTipo([pauta('V1', 'em_alta', 'a', '2026-12-28T20:00:00Z', { status: 'descartada' })]), 'em_alta');
    const ordem = votos => tt.ordenarTemas(temas.historicos, ps, votos, 'historico', 60, new Date('2026-12-31T20:00:00Z')).map(x => x.chave);
    assert.deepStrictEqual(ordem([]).slice(0, 2), ['milan89', 'santos62']);
    assert.ok(!ordem([]).includes('brasil82'));
    const v = tt.registrarVoto('b', ps);
    assert.strictEqual(v.registro.chave, 'santos62');
    assert.strictEqual(ordem([v.registro])[0], 'santos62');
    assert.ok(!tt.registrarVoto('', ps).registro && !tt.registrarVoto('d', ps).registro && !tt.registrarVoto('b', []).registro);
  });
  t('tática: sem 2 veículos não vira cena, e a jogada tem que ser do jogador que o desenho mostra', () => {
    const f = (movimento, jogadores, status = 'CONFIRMADO', lado = 'nenhum') => ({ texto: 'x', movimento, jogadores, status, lado });
    const js = l => tt.jogadasDosFatos(holanda, l).map(x => x.movimento + (x.lado || ''));
    assert.deepStrictEqual(js([f('linha_alta', [], 'FONTE ÚNICA'), f('nenhum', [])]), []);
    assert.deepStrictEqual(js([f('centroavante_circula', ['Rep'])]), [], 'o centroavante é o Cruyff');
    assert.deepStrictEqual(js([f('centroavante_circula', ['Cruyff']), f('ponta_abre_lateral', ['Krol'], 'CONFIRMADO', 'dir'), f('linha_alta', [])]), ['centroavante_circulaesq', 'ponta_abre_lateralesq', 'linha_altaesq']);
  });
  t('tática: todo duelo pronto desenha os 22, dentro do campo, e a resposta mexe em alguém', () => {
    for (const m of Object.keys(RESPOSTAS)) { assert.ok(MOVIMENTOS[m]); for (const dono of ['A', 'B']) for (const lado of ['esq', 'dir']) {
      const d = montarDuelo({ A: santos, B: milan }, dono, m, lado);
      for (const b of [d.ataque, d.resposta]) for (const l of ['A', 'B']) { const pts = Object.values(b.estado[l]); assert.strictEqual(pts.length, 11); assert.ok(pts.every(([x, y]) => x >= 0 && x <= 100 && y >= 0 && y <= 100), m + ' fora do campo'); }
      assert.ok(d.resposta.corre.length && d.resposta.olha.every(x => x[0] !== dono), m);
      assert.ok(d.ataque.olha.every(x => x[0] === dono), m);
    } }
  });
  t('tática: texto com problema é apontado; cena ruim sai; duelo com cena ruim não sai; pauta fecha com fontes e votação', () => {
    const jogadas = ['centroavante_recua', 'laterais_sobem', 'linha_alta'].map(movimento => ({ movimento, lado: 'esq', fato: 'fato de ' + movimento }));
    const cenas = tt.cenasDeUmTime(holanda, jogadas), k = { cenas: cenas.map((x, i) => ({ n: i + 1, pt: 'O Cruyff volta para buscar a bola no meio.', en: 'Cruyff drops deep.', tela: 'Recua' })), titulo: 'Holanda 74: o carrossel', descricao: 'Como jogava.' };
    assert.deepStrictEqual(tt.conferirTexto(k, cenas, cfgReal), []);
    const ruim = pt => tt.conferirTexto({ cenas: k.cenas.map((x, i) => (i === 1 ? { ...x, pt } : x)) }, cenas, cfgReal);
    for (const x of ['', 'Em 1974 era assim.', 'A Holanda venceria fácil.', 'palavra '.repeat(40)]) assert.strictEqual(ruim(x)[0].cena, 2, x);
    const opcoes = ['milan89', 'santos62', 'brasil82'].map((x, i) => ({ letra: 'ABC'[i], chave: x, nome: h(x).nome, times: [[h(x).nome.toUpperCase(), h(x).uniforme]] }));
    const m = tt.fechar('historico', [holanda], cenas, k, [2], opcoes);
    assert.strictEqual(m.blocos.length, cenas.length);   // uma cena saiu, a votação entrou
    assert.strictEqual(tt.fechar('historico', [holanda], cenas, k, [2, 3], opcoes), null);
    assert.ok(/^Como jogava/.test(tt.fechar('historico', [holanda], cenas, k, [1], opcoes).blocos[0].pt), 'capa ruim vira a pergunta padrão');
    const duelo = tt.cenasDoDuelo(santos, milan, jogadas, jogadas.slice(1));
    assert.strictEqual(duelo.length, 5);
    assert.strictEqual(tt.fechar('duelo', [santos, milan], duelo, { cenas: [] }, [3], opcoes), null);
    const fontes = [{ n: 1, dominio: 'ge.globo.com', url: 'https://ge.globo.com/a', titulo: 'a' }, { n: 2, dominio: 'trivela.com.br', url: 'https://trivela.com.br/b', titulo: 'b' }];
    const fatos = [{ afirmacoes: [{ texto: 'x', status: 'CONFIRMADO', fontes: [1, 2], veiculos: ['ge', 'Trivela'] }], fontes }];
    const p = tt.montarPauta({ tipo: 'historico', chave: 'holanda74', times: [holanda], fatos, k, opcoes, ...m }, 'V261228-2', { nome: 'tatica', tipo: 'tatica', publicar_em: '2026-12-28T22:00:00.000Z' }, new Date('2026-12-28T19:43:00Z'), 10);
    const leg = r.legendaRede(p, 'instagram');
    assert.ok(/Fontes: ge/.test(leg) && /A\) Milan 89/.test(leg) && !/undefined/.test(leg) && !/quadro tático|feitos com IA|são análise|sem ligação/i.test(leg), leg);   // 31/12/2026: sem aviso de IA
    assert.ok(!/undefined/.test(pa.formatarPauta(p)));
    assert.strictEqual(require('./revisor').decidirVideo(p, { checagem: { problemas: [] } }, cfgReal, new Date('2026-12-28T20:00:00Z')).acao, 'aprovar');
  });
  t('tática: mesmo técnico, um desenho por ano: ordem no rodízio, cenas, corte de ano ruim e pauta sem votação', () => {
    const LT = require('../confronto/linha-do-tempo'), { BASES } = require('../confronto/movimentos');
    assert.deepStrictEqual(Object.keys(LT.DESTAQUES).sort(), Object.keys(BASES).sort(), 'toda formação que sabemos desenhar tem o que dizer');
    assert.strictEqual(tt.proximoTipo([pauta('V1', 'duelo', 'a', '2026-12-28T20:00:00Z')]), 'tecnico');
    assert.strictEqual(tt.proximoTipo([pauta('V1', 'tecnico', 'a', '2026-12-28T20:00:00Z')]), 'em_alta');
    for (const x of temas.tecnicos) {
      assert.ok(x.chave && x.nome && x.tecnico && x.clube && (x.uniforme || temas.uniformes[x.clube]) && x.jogos.length >= 4 && x.jogos.length <= 7, x.chave);
      for (const j of x.jogos) assert.ok(j.ano && j.liga && j.time && j.partida && /^\d{8}$/.test(j.data), x.chave + ' ' + j.ano);
      assert.strictEqual(new Set(x.jogos.map(j => j.ano)).size, x.jogos.length, x.chave + ': um jogo por ano, senão o "comenta o ano" confunde');
    }
    const tema = { chave: 'tec', nome: 'Fulano no Clube', tecnico: 'Fulano', clube: 'Clube' };
    const times = ['4-1-4-1', '4-2-3-1', '3-4-1-2', '3-1-4-2', '3-4-2-1'].map((formacao, i) => Object.assign(tt.timeDaLista({ nome: 'Clube ' + (2020 + i), formacao, uniforme: h('santos62').uniforme, lugares: Array.from({ length: 11 }, (_, k) => 'Jogador' + 'ABCDEFGHIJK'[k]) }), { ano: 2020 + i, partida: 'final', formacao_da_espn: true }));
    const cenas = tt.cenasDoTecnico(tema, times);
    assert.strictEqual(cenas.length, 6);
    assert.ok(/3-1-4-2, três zagueiros, JogadorH sozinho/.test(cenas[4].fato) && !/[{}]/.test(cenas.map(x => x.fato).join()), cenas[4].fato);
    cenas.slice(1).forEach((x, i) => { const l = LT.letra(i); assert.strictEqual(x.bloco.dono, l); assert.strictEqual(Object.keys(x.bloco.estado[l]).length, 11); if (i) assert.strictEqual(Object.values(x.bloco.antes[l]).filter(Boolean).length, 11); assert.ok(x.bloco.olha.every(o => x.bloco.estado[l][o.slice(1)])); });
    const k = { cenas: cenas.map((_, i) => ({ n: i + 1, pt: 'Quem lembra dos cinco desenhos?', en: 'Who remembers?', tela: 'Desenho ' + i })), titulo: 'Fulano no Clube', descricao: 'Um desenho por ano.' };
    const diz = pt => tt.conferirTexto({ cenas: k.cenas.map((x, i) => (i === 1 ? { ...x, pt } : x)) }, cenas, cfgReal).map(x => x.problema).join();
    for (const x of ['Veiga armava atrás de Rony.', 'O Andreas apoiava a dupla.', 'Arias e Flaco serviam Vitor Roque.']) assert.match(diz(x), /onde o jogador ficava/, x);
    for (const x of ['O Danilo ficava sozinho na frente da zaga.', 'O Andreas ficou atrás da dupla de ataque.', 'Três zagueiros, e o Endrick formava dupla com o Breno.']) assert.strictEqual(diz(x), '', x);
    const m = tt.fechar('tecnico', times, cenas, k, [], []), menos = tt.fechar('tecnico', times, cenas, k, [2], []);
    assert.deepStrictEqual([m.blocos.length, m.blocos[6].tipo, m.blocos[6].itens.length], [7, 'anos', 5]);
    assert.deepStrictEqual(menos.blocos[5].itens.map(x => x.ano), ['2021', '2022', '2023', '2024']);
    assert.ok(/quatro desenhos/.test(menos.blocos[0].pt) && menos.blocos[0].rotulo.pt === '4 TIMES, 4 DESENHOS' && menos.blocos[0].capa[0][0] === 'B', 'ano cortado: a capa acompanha');
    assert.strictEqual(tt.fechar('tecnico', times, cenas, k, [2, 3], []), null);
    const p = tt.montarPauta({ tipo: 'tecnico', chave: 'tec', nome: tema.nome, times, fatos: times.map(() => ({ afirmacoes: [], fontes: [] })), k, opcoes: [], ...m }, 'V261231-2', { nome: 'tatica', tipo: 'tatica', publicar_em: '2026-12-31T22:00:00.000Z' }, new Date('2026-12-31T19:43:00Z'), 10);
    const leg = r.legendaRede(p, 'instagram');
    assert.ok(/2020, 2021, 2022, 2023, 2024\. Comenta o ano!/.test(leg) && /Fontes: ESPN/.test(leg) && !/undefined|A\)/.test(leg), leg);
    assert.deepStrictEqual(p.roteiro.cenas.map(x => x.noticia), [1, 2, 3, 4, 5]);
    assert.ok(!/undefined/.test(pa.formatarPauta(p)));
    assert.ok(!tt.registrarVoto('b', [Object.assign(p, { redes: { instagram: { id: 1 } } })]).registro, 'sem votação A, B, C');
    assert.strictEqual(tt.trocasDaLegenda([{ nome: 'Clube 2023', formacao: '3-4-1-2' }]).reduce((v, [de, para]) => v.replaceAll(de, para), 'Dois mil e vinte e três: três quatro um dois.'), '2023: 3-4-1-2.');
  });
  t('tática: quem recua no desenho é quem a matéria cita; apelido e uniforme dos clubes de hoje', () => {
    const nomes = ['Goleiro', 'Rafinha', 'Filipe Luís', 'Gerson', 'Caio', 'Marí', 'Arrascaeta', 'Willian Arão', 'Gabigol', 'Everton Ribeiro', 'Bruno Henrique'];
    const fla = tt.timeDaLista({ nome: 'Flamengo 2019', formacao: '4-2-3-1', lugares: nomes, uniforme: { camisa: '#C8102E', detalhe: '#17120F' } });
    const f = jogadores => [{ texto: 'x', movimento: 'volante_na_saida', status: 'CONFIRMADO', lado: 'nenhum', jogadores }];
    assert.strictEqual(tt.jogadasDosFatos(fla, f(['Willian Arão'])).length, 0, 'sem trocar, o desenho mostraria o Gerson');
    const certo = tt.acertarVolante(fla, f(['Willian Arão']));
    assert.strictEqual(certo.jogadores[certo.lugares[4]].nome, 'Willian Arão');
    assert.strictEqual(certo.jogadores[certo.lugares[8]].nome, 'Gerson');
    assert.strictEqual(tt.jogadasDosFatos(certo, f(['Willian Arão'])).length, 1);
    assert.strictEqual(tt.acertarVolante(fla, f(['Gabigol'])), fla, 'atacante não vira volante');
    assert.strictEqual(tt.nomeCurto({ displayName: 'Gabriel Barbosa' }), 'Gabigol');
    assert.strictEqual(tt.nomeCurto({ displayName: 'Bruno Henrique' }, true), 'Bruno Henrique');
    for (const [n, u] of Object.entries(tt.lerTemas().uniformes)) for (const k of ['camisa', 'detalhe', 'calcao', 'meia', 'numero']) assert.match(u[k], /^#[0-9A-F]{6}$/i, n);
    assert.strictEqual(tt.uniformeDoClube({ displayName: 'Arsenal' }).camisa, '#DB0007');
    assert.strictEqual(tt.uniformeDoClube({ displayName: 'Clube Qualquer' }), null);
  });
  t('tática: a produção recebe todas as listas que usa (29/12: faltou "imagens" e a estreia travou depois do vídeo pronto)', () => {
    const fs = require('fs'), path = require('path'), ler = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
    const corpo = ler('producao.js').split('async function principal()')[1];
    const usa = [...new Set([...corpo.matchAll(/\bres\.(\w+)/g)].map(m => m[1]))].filter(x => !['add', 'falhaAnimacao', 'cotaIA'].includes(x));   // estes a produção já aceita vazios
    const volta = ler('tatica.js').split('async function produzir(')[1].match(/return \{ mp4:.*\};/)[0];
    for (const x of usa) assert.match(volta, new RegExp('\\b' + (x === 'mp' ? 'mp4' : x) + '[:,]'), 'faltou "' + x + '"');
  });
  t('tática: a legenda mostra algarismo (time e formação) e a falta de acento é apontada', () => {
    const leg = (times, x) => tt.trocasDaLegenda(times).reduce((v, [de, para]) => v.replaceAll(de, para), x);
    assert.strictEqual(leg([santos, holanda], 'Santos de sessenta e dois e Holanda de setenta e quatro, no quatro três três.'), 'Santos de 62 e Holanda de 74, no 4-3-3.');
    assert.strictEqual(leg([{ nome: 'Flamengo 2019', formacao: '4-4-2' }], 'O Flamengo de dois mil e dezenove, no quatro quatro dois.'), 'O Flamengo de 2019, no 4-4-2.');
    const cenas = tt.cenasDeUmTime(holanda, []), k = pt => ({ cenas: cenas.map((_, i) => ({ n: i + 1, pt, en: 'x' })) });
    assert.ok(/acento/.test(tt.conferirTexto(k('Todo mundo voltava ate o meio.'), cenas)[0].problema));
    assert.deepStrictEqual(tt.conferirTexto(k('Só o Cruyff não voltava até a área.'), cenas), []);
  });
  t('tática: lê a escalação da ESPN; incompleta ou com formação que não sabemos desenhar, não serve', () => {
    const rost = { formation: '4-3-3', team: { displayName: 'Time', color: 'ffffff', alternateColor: '0b1426' }, roster: Array.from({ length: 11 }, (_, i) => ({ starter: true, jersey: String(i + 1), formationPlace: String(i + 1), athlete: { displayName: 'Jogador Número' + i } })) };
    const T = tt.lerTime(rost);
    assert.ok(T && T.jogadores[9].nome === 'Número8' && T.uniforme.camisa === '#FFFFFF' && T.uniforme.numero === '#0B1426');
    assert.strictEqual(tt.lerTime({ ...rost, formation: '5-4-1' }), null);
    assert.strictEqual(tt.lerTime({ ...rost, roster: rost.roster.slice(1) }), null);
    for (const [a, b] of [['Vinícius Júnior', 'Vinícius'], ['Virgil van Dijk', 'van Dijk'], ['Fabinho', 'Fabinho'], ['Harry Kane', 'Kane']]) assert.strictEqual(tt.nomeCurto({ displayName: a }), b);
  });
}

// ================================================================== imagens: bancos, licenças, acervo, cartões (07/12/2026)
t('licenças: só as que deixam uso comercial e modificação; crédito com autor e licença', () => {
  for (const ok of ['cc0', 'pdm', 'pd', 'Public domain', 'by', 'by-sa', 'cc-by-4.0', 'cc-by-sa-3.0', 'CC BY-SA 2.5', 'CC BY 3.0 BR', 'cc-by-sa-3.0-igo'])
    assert.ok(ft.licencaLivre(ok), ok + ' deveria valer');
  for (const nao of ['by-nc', 'by-nd', 'cc-by-nc-sa-4.0', 'CC BY-NC 2.0', 'GFDL', 'Attribution', '', 'copyrighted'])
    assert.ok(!ft.licencaLivre(nao), nao + ' não pode');
  assert.strictEqual(ft.nomeLicenca('by', '2.0'), 'CC BY 2.0');
  assert.strictEqual(ft.nomeLicenca('cc-by-sa-4.0'), 'CC BY-SA 4.0');
  assert.strictEqual(ft.nomeLicenca('pd'), 'domínio público');
  assert.strictEqual(ft.creditoComLicenca('<a href="x">NASA</a> Goddard', 'CC BY 2.0'), 'NASA Goddard / CC BY 2.0');
  assert.ok(ft.creditoComLicenca('Autores do estudo: Fulano de Tal, Beltrano da Silva, Ciclano Souza', 'CC BY 4.0').length < 60);
  // VARzeiro: as licenças aceitas vêm do config (licencas_imagem); o dono pode tirar o BY-SA
  assert.deepStrictEqual(cfgReal.licencas_imagem, ['cc0', 'pdm', 'by', 'by-sa']);
  assert.ok(!ft.licencaLivre('cc-by-sa-4.0', ['cc0', 'pdm', 'by']) && ft.licencaLivre('cc-by-4.0', ['cc0', 'pdm', 'by']));
  assert.ok(!ft.licencaLivre('CC BY 2.0', ['cc0', 'pdm']) && ft.licencaLivre('Public domain', ['cc0', 'pdm']));
  assert.deepStrictEqual(ft.licencasAceitas('cc0, by-nc, xyz'), ['cc0'], 'NC nunca entra, mesmo se escrito no config');
  assert.deepStrictEqual(ft.licencasAceitas([]), ['cc0', 'pdm'], 'lista vazia: só domínio público');
});

t('foto da matéria: Agência Brasil, Senado e Câmara com crédito da casa; Reuters e Divulgação ficam de fora', () => {
  const ab = ft.AGENCIAS[0], sen = ft.AGENCIAS[1], cam = ft.AGENCIAS[2];
  assert.strictEqual(ft.agenciaDe('https://agenciabrasil.ebc.com.br/economia/noticia/x'), ab);
  assert.strictEqual(ft.agenciaDe('https://www12.senado.leg.br/noticias/materias/x'), sen);
  assert.strictEqual(ft.agenciaDe('https://g1.globo.com/x'), null);
  const og = u => '<meta property="og:image" content="' + u + '" />';
  const f1 = ft.fotoDaMateria(og('https://imagens.ebc.com.br/a.jpg') + '<figcaption class="credito-foto abs">© Fernando Frazão/Agência Brasil</figcaption>', ab);
  assert.deepStrictEqual([f1.url, f1.credito], ['https://imagens.ebc.com.br/a.jpg', 'Foto: Fernando Frazão/Agência Brasil']);
  assert.strictEqual(ft.fotoDaMateria(og('https://imagens.ebc.com.br/b.jpg') + '<figcaption class="credito-foto">© REUTERS/Fulano/Agência Brasil</figcaption>', ab), null);
  assert.strictEqual(ft.fotoDaMateria(og('https://imagens.ebc.com.br/c.jpg') + '<figcaption class="credito-foto">© Anvisa/Divulgação</figcaption>', ab), null);
  assert.strictEqual(ft.fotoDaMateria(og('https://imagens.ebc.com.br/d.jpg'), ab), null, 'sem crédito, não reproduz');
  const f2 = ft.fotoDaMateria(og('https://www12.senado.leg.br/x/foto.jpg') + '<img credito="Saulo Cruz/Agência Senado">', sen);
  assert.strictEqual(f2.credito, 'Foto: Saulo Cruz/Agência Senado');
  // Câmara: o og:image é a imagem padrão; a foto está na figure da matéria (a versão grande, sem o "-768x473")
  const htmlCam = og('https://www.camara.leg.br/tema/imagem-padrao.jpg') + '<div class="materia__creditos">Da Agência Câmara - 07/12</div>' +
    '<figure class="materia__midia" data-midia="1"><img src="https://www.camara.leg.br/midias/image/2026/12/img1-768x473.jpg" alt="x">' +
    '<figcaption><span class="materia__creditos-imagem">Foto: Kayo Magalhães / Câmara dos Deputados</span></figcaption></figure>';
  const f3 = ft.fotoDaMateria(htmlCam, cam);
  assert.deepStrictEqual([f3.url, f3.miniatura], ['https://www.camara.leg.br/midias/image/2026/12/img1.jpg', 'https://www.camara.leg.br/midias/image/2026/12/img1-768x473.jpg']);
  assert.strictEqual(f3.credito, 'Foto: Kayo Magalhães / Câmara dos Deputados (Agência Câmara)', 'leva a assinatura que a Câmara pede');
});

t('imagens: ordem do config; notícia da cena; conta própria da Cloudflare; pausa quando a cota acaba', () => {
  assert.deepStrictEqual(pr.ordemImagens({}, 0), pr.ORDEM_PADRAO);
  assert.ok(pr.ORDEM_PADRAO.indexOf('pixabay') === pr.ORDEM_PADRAO.length - 2, 'Pixabay é o último banco antes da IA');
  assert.deepStrictEqual(pr.ordemImagens({ imagens: 'banco' }, 1), ['agencias', 'temas', 'openverse', 'wikimedia', 'pixabay'], 'sem IA e sem vídeo fora da 1ª parte');
  assert.deepStrictEqual(pr.ordemImagens({ ordem_imagens: ['ia', 'pixabay', 'video'], fundo_video: false }, 0), ['ia', 'pixabay']);
  assert.deepStrictEqual(cfg.ordem_imagens, pr.ORDEM_PADRAO, 'o config.yml segue a ordem pedida (Pixabay por último antes da IA)');
  assert.strictEqual(cfg.tentativas_imagem, 2);
  const p = pautaTeste();
  const ctx = pr.contextoDaCena(p, p.roteiro.cenas[1]);
  assert.ok(ctx.fontes.includes('https://agenciabrasil.ebc.com.br/materia-1') && ctx.fontes.includes('https://senado.leg.br/materia-2'));
  assert.strictEqual(ctx.noticia.fato, 'Senado aprova projeto da reforma do setor elétrico.');
  const im = require('./imagens');
  const nova = im.contaImagens({ CF_IMAGENS_ACCOUNT_ID: 'contaNova', CF_IMAGENS_TOKEN: 'tokNovo', CF_ACCOUNT_ID: 'velha', CF_API_TOKEN: 'tokVelho' });
  assert.deepStrictEqual([nova.conta, nova.token], ['contaNova', 'tokNovo']);
  assert.ok(im.temContaImagens({ CF_ACCOUNT_ID: 'a', CF_API_TOKEN: 'b' }) && !im.temContaImagens({ CF_IMAGENS_ACCOUNT_ID: 'a' }));
  const salvo = { a: process.env.CF_ACCOUNT_ID, b: process.env.CF_API_TOKEN };
  process.env.CF_ACCOUNT_ID = 'velha'; process.env.CF_API_TOKEN = 'tokVelho';
  try {
    const velha = im.contaImagens({ CF_IMAGENS_ACCOUNT_ID: 'contaNova' });   // só um dos dois segredos novos: fica na antiga
    assert.deepStrictEqual([velha.conta, velha.token], ['velha', 'tokVelho']);
  } finally {
    if (salvo.a === undefined) delete process.env.CF_ACCOUNT_ID; else process.env.CF_ACCOUNT_ID = salvo.a;
    if (salvo.b === undefined) delete process.env.CF_API_TOKEN; else process.env.CF_API_TOKEN = salvo.b;
  }
  assert.ok(im.ehFaltaDeCota(new Error('Cloudflare: HTTP 429 {"errors":[]} → acabou a cota')) && !im.ehFaltaDeCota(new Error('Cloudflare: HTTP 500')));
  const est = { esgotada_em: '2026-12-07T00:35:00Z' };
  assert.ok(im.pausaDaCota(est, Date.parse('2026-12-07T03:00:00Z'), 4));
  assert.strictEqual(im.pausaDaCota(est, Date.parse('2026-12-07T05:00:00Z'), 4), null);
  assert.strictEqual(im.pausaDaCota(null, Date.now(), 4), null);
  assert.strictEqual(require('./servicos').mimeDaImagem(Buffer.from('RIFF0000WEBPVP8 ')), 'image/webp');
  assert.strictEqual(require('./servicos').mimeDaImagem(Buffer.from([0xff, 0xd8, 0xff, 0xe0])), 'image/jpeg');
});

t('abertura: corte para a 2ª imagem; cartão com foto aprovada atrás', () => {
  const an = require('./animacao'), abre = d => [{ tipo: 'gancho', duracao: d, fotos: [{ arquivo: 'a.jpg', inicio: 0, fim: d }] }];
  assert.deepStrictEqual(an.cortarAbertura(abre(4), { arquivo: 'b.jpg' }, 1.5)[0].fotos.map(f => [f.arquivo, f.inicio, f.fim]), [['a.jpg', 0, 1.5], ['b.jpg', 1.5, 4]]);
  for (const [d, seg, em] of [[2, { arquivo: 'b.jpg' }, 1.5], [4, { arquivo: 'a.jpg' }, 1.5], [4, null, 1.5], [4, { arquivo: 'b.jpg' }, 0]])
    assert.strictEqual(an.cortarAbertura(abre(d), seg, em)[0].fotos.length, 1, 'curta, repetida, sem 2ª imagem ou desligado: não corta');
  const tela = cartao => require('./visual').htmlAnimado({ tipo: 'cena', duracao: 3, legendas: [], fotos: [], dados: { tela: 'x', destaque: '10', editoria: 'economia', indice: 1, total: 1, cartao } });
  assert.ok(/id="fcart"/.test(tela({ icone: 'grafico', fundo: '/tmp/f.jpg' })) && /Imagem ilustrativa<\/div>/.test(tela({ icone: 'grafico', fundo: '/tmp/f.jpg' })));
  assert.ok(!/id="fcart" src/.test(tela({ icone: 'grafico' })));
});

t('acervo por tema: tema pelas palavras, descanso de dias e imagem recusada que não volta', () => {
  const tm = require('./temas'), lista = tm.lerTemas(), ids = [];
  for (const x of lista) for (const i of x.imagens) {
    ids.push(x.tema + i.id);
    assert.ok(/^https:/.test(i.url) && i.credito && i.licenca && i.foco >= 0 && i.foco <= 100, x.tema + ' ' + i.id);
    assert.ok(!/NC|ND/.test(i.licenca), 'licença que deixa usar e modificar');
  }
  assert.strictEqual(new Set(ids).size, ids.length);
  const nomes = cena => tm.temasDaCena(cena, {}, lista).map(x => x.tema);
  assert.deepStrictEqual(nomes({ tela: 'STJD marca data' }), ['julgamento']);
  assert.ok(nomes({ tela: 'Clube paga R$ 5 milhões' }).includes('dinheiro'));
  assert.deepStrictEqual(nomes({ tela: 'Técnico fala com a imprensa' }), [], 'sem tema claro, segue a busca normal');
  const agora = Date.parse('2026-12-28T12:00:00Z');
  const v = (id, dias, imagens, recusadas) => ({ id, video: { produzido_em: new Date(agora - dias * 86400000).toISOString(), imagens }, imagens_recusadas: recusadas });
  const m = tm.memoria([v('A', 2, [[{ id: 'pixabay:1' }, { id: 'agencia:9' }]]), v('B', 9, [[{ id: 'pixabay:2' }]], ['pixabay:3', 'tema:x']), v('C', 1, [[{ id: 'pixabay:4' }]], ['pixabay:5'])], 5, 'C', agora);
  assert.deepStrictEqual([...m.descansando], ['pixabay:1'], 'descansa a recente; a foto da matéria, a antiga e a própria pauta não');
  assert.deepStrictEqual([...m.recusadas], ['pixabay:3'], 'recusada em outra pauta não volta; a do acervo só sai com duas recusas');
  assert.strictEqual(tm.memoria([v('A', 1, [[{ id: 'p' }]])], 0, 'C', agora).descansando.size, 0, '0 desliga o descanso');
  const todas = tm.candidatas({ tela: 'Rodada do Brasileirão' }, {}, new Set(), new Map(), lista).filter(x => x.tema === 'estádio');
  assert.ok(todas.length > 1);
  assert.notStrictEqual(tm.candidatas({ tela: 'Rodada do Brasileirão' }, {}, new Set(), new Map([[todas[0].id, agora]]), lista)[0].id, todas[0].id, 'a que saiu por último vai para o fim');
  assert.ok(!tm.candidatas({ tela: 'Rodada do Brasileirão' }, {}, new Set([todas[0].id]), new Map(), lista).some(x => x.id === todas[0].id));
  const cena = { noticia: 1, tela: 'x', imagem_mostra: 'plenário em Brasília', imagem_evita: 'Capitólio' };
  const pedido = require('./imagens').pedidoConferencia ? String(require('./imagens').pedidoConferencia({ tipo: 'foto', noticia: pr.contextoDaCena(pautaTeste(), cena).noticia })) : '';
  assert.ok(/PRECISA MOSTRAR: plenário em Brasília/.test(pedido) && /NÃO PODE APARECER: Capitólio/.test(pedido), 'o roteiro diz à conferência o que procurar e o que recusar');
});

t('acervo: imagem aprovada volta no refazer; termos novos mudam a chave; giro velho é apagado', () => {
  const ac = require('./acervo');
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'varzeiro-acervo-'));
  try {
    const cena = { noticia: 3, editoria: 'esportes', imagens: ['soccer stadium'], imagem_ia: 'a stadium' };
    const k1 = ac.chave(cena, 0);
    assert.strictEqual(k1, ac.chave(Object.assign({}, cena), 0), 'a mesma cena dá a mesma chave');
    assert.notStrictEqual(k1, ac.chave(cena, 1));
    assert.notStrictEqual(k1, ac.chave(Object.assign({}, cena, { imagens: ['football fans'] }), 0), 'trocar os termos (revisor ou Igor) troca a imagem');
    const origem = path.join(pasta, 'origem.mp4'); fs.writeFileSync(origem, 'video');
    assert.ok(ac.guardar('G261207-1', k1, { arquivo: origem, credito: 'Pixabay / x', id: 'pixabayv:1', banco: 'video', video: true, conferida: true }, path.join(pasta, 'acervo')));
    const lida = ac.ler('G261207-1', k1, path.join(pasta, 'novo', 'foto0-0.jpg'), path.join(pasta, 'acervo'));
    assert.ok(lida.arquivo.endsWith('foto0-0.mp4') && fs.readFileSync(lida.arquivo, 'utf8') === 'video');
    assert.deepStrictEqual([lida.id, lida.video, lida.do_acervo], ['pixabayv:1', true, true]);
    assert.strictEqual(ac.ler('G261207-1', 'n9-f0-x', path.join(pasta, 'y.jpg'), path.join(pasta, 'acervo')), null);
    assert.strictEqual(ac.limpar(2, Date.now(), path.join(pasta, 'acervo')), 0);
    assert.strictEqual(ac.limpar(2, Date.now() + 3 * 86400000, path.join(pasta, 'acervo')), 1);
  } finally { fs.rmSync(pasta, { recursive: true, force: true }); }
  // o refazer só troca a imagem reclamada e nunca repete a recusada
  const p = pautaTeste();
  const porCena = [[{ id: 'openverse:a' }], [{ id: 'wikimedia:b' }], [{ id: 'pixabay:c' }, { id: 'pixabay:d' }]];
  const r1 = pr.imagensReclamadas(p, { motivos: ['no vídeo: 30s, a imagem da cena 3 mostra outro esporte'], trocas: [] }, porCena);
  assert.deepStrictEqual(r1, { noticias: [p.roteiro.cenas[2].noticia], ids: ['pixabay:c', 'pixabay:d'] });
  const r2 = pr.imagensReclamadas(p, { motivos: ['no vídeo: 00:21 o número da tela está errado'], trocas: [{ cena: 1, termos: 'x' }] }, porCena);
  assert.deepStrictEqual(r2.ids, ['openverse:a'], 'erro de texto não troca imagem; a troca pedida sim');
  const r3 = pr.imagensReclamadas(Object.assign({}, p, { categoria: 'atemporal' }), { motivos: [], trocas: [{ cena: 1, termos: 'x' }] }, porCena);
  assert.deepStrictEqual(r3, { noticias: [], ids: ['openverse:a'] }, 'estoque: troca só a imagem recusada, não as das outras partes');
  assert.deepStrictEqual(pr.creditosDasImagens([[{ credito: 'A / CC0' }, { credito: '', ia: true }], [{ credito: 'A / CC0' }, null]]), ['A / CC0']);
  // os créditos vão na legenda das redes
  const comCredito = Object.assign(pautaTeste(), { video: { creditos: ['Eurico Zimbres / CC BY-SA 2.5', 'Foto: Saulo Cruz/Agência Senado'] } });
  assert.ok(r.legendaRede(comCredito, 'instagram').includes('Imagens: Eurico Zimbres / CC BY-SA 2.5 · Foto: Saulo Cruz/Agência Senado'));
  assert.ok(!r.legendaRede(pautaTeste(), 'instagram').includes('Imagens:'));
  // o workflow traz e leva o acervo (cache do GitHub) e passa os segredos da conta própria da Cloudflare
  const wf = require('js-yaml').load(fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'producao.yml'), 'utf8'));
  const passos = wf.jobs.video.steps;
  const iRest = passos.findIndex(x => x.uses === 'actions/cache/restore@v4'), iProd = passos.findIndex(x => x.run === 'node robo/producao.js'),
    iSave = passos.findIndex(x => x.uses === 'actions/cache/save@v4');
  assert.ok(iRest >= 0 && iRest < iProd && iProd < iSave, 'acervo: trazer antes, guardar depois');
  assert.strictEqual(passos[iSave].with.path, '.acervo');
  assert.ok(/always\(\)/.test(passos[iSave].if), 'guarda mesmo se a produção falhar');
  assert.ok(passos[iProd].env.CF_IMAGENS_TOKEN && passos[iProd].env.CF_IMAGENS_ACCOUNT_ID);
  assert.ok(fs.readFileSync(path.join(__dirname, '..', '.gitignore'), 'utf8').includes('.acervo/'), 'o acervo nunca vai para o git');
});

t('cartões: editorias do config viram tela de texto e números, sem foto; o ícone segue o assunto', () => {
  // motor (config do Giro 60: política e economia)
  const cfgG = { cartoes: { 'política': 'colunas', economia: 'grafico' } };
  assert.deepStrictEqual(v.cartaoDaCena(cfgG, { editoria: 'Política', tela: 'Senado aprova reforma' }), { icone: 'colunas' });
  assert.deepStrictEqual(v.cartaoDaCena(cfgG, { editoria: 'economia', destaque: '+0,4%', tela: 'Inflação sobe' }), { icone: 'grafico' });
  assert.strictEqual(v.cartaoDaCena(cfgG, { editoria: 'política', tela: 'STF julga lei da dosimetria' }).icone, 'balanca');
  assert.strictEqual(v.cartaoDaCena(cfgG, { editoria: 'economia', destaque: 'R$ 56 bi', tela: 'Governo libera' }).icone, 'moeda');
  assert.strictEqual(v.cartaoDaCena(cfgG, { editoria: 'esportes', tela: 'x' }), null);
  // VARzeiro de verdade: só arbitragem vira cartão, com apito
  assert.deepStrictEqual(cfgReal.cartoes, { arbitragem: 'apito' });
  assert.deepStrictEqual(v.cartaoDaCena(cfgReal, { editoria: 'arbitragem', tela: 'VAR anula gol' }), { icone: 'apito' });
  assert.strictEqual(v.cartaoDaCena(cfgReal, { editoria: 'Brasileirão', tela: 'x' }), null);
  assert.strictEqual(require('./fotos').reservaDaEditoria('arbitragem'), 'soccer referee');
  assert.deepStrictEqual(v.cartaoDaCena({ cartoes: { arbitragem: 'apito' } }, { editoria: 'Arbitragem', tela: 'Juiz erra lance' }), { icone: 'apito' });
  assert.strictEqual(v.cartaoDaCena({ cartoes: { arbitragem: 'apito' } }, { editoria: 'arbitragem', tela: 'Cartão vermelho anulado' }).icone, 'cartoes');
  assert.ok(v.cartaoDaCena({ cartoes: ['economia'] }, { editoria: 'economia', tela: 'x' }));
  // a página do cartão: ícone, número grande, frase-chave; nenhuma foto; texto neutralizado
  const html = v.htmlAnimado({ tipo: 'cena', duracao: 4, legendas: [], fotos: [],
    dados: { tela: 'Inflação sobe', editoria: 'economia', destaque: '+0,4%', contexto: 'no mês <script>', cartao: { icone: 'grafico' }, indice: 1, total: 3 } });
  assert.ok(html.includes('class="cartao"') && html.includes('class="icone"') && html.includes('+0,4%') && html.includes('no mês &lt;script&gt;'));
  assert.ok(!html.includes('<img class="fx"') && !html.includes('id="cred"'), 'sem foto e sem rótulo de imagem');
  const parada = v.htmlTela('cena', { tela: 'Inflação sobe', editoria: 'economia', destaque: '+0,4%', contexto: 'no mês', cartao: { icone: 'grafico' } });
  assert.ok(parada.includes('+0,4%') && parada.includes('<svg') && !parada.includes('<img'));
  // o revisor não pede imagem para cena em cartão
  const rv = require('./revisor');
  const sozinho = Object.assign({}, cfg, cfgG, { revisor: 'sozinho' });
  const p = pautaTeste();   // cena 2 é de política
  const d = rv.decidirVideo(p, { checagem: { problemas: [], duracao: 50 } }, sozinho, new Date('2026-11-24T09:00:00Z'),
    { problemas: ['no vídeo: 14s, sem foto na notícia 2'], trocas: [{ cena: 2, termos: 'congress' }] });
  assert.deepStrictEqual(d.trocas, []);
  // o roteiro pede o destaque e a frase-chave
  assert.ok(/contexto/.test(require('./prompts').ROTEIRO) && /CARTÃO/.test(require('./prompts').REVISOR_VIDEO));
});


t('placar: a tela final diz a fonte dos resultados (ESPN), não "checados em 2 veículos"', () => {
  const fimPlacar = v.htmlTela('fechamento', { tela: 'Siga o *VARzeiro*', fonteFinal: 'Fonte: ESPN' });
  assert.ok(fimPlacar.includes('Fonte: ESPN') && !fimPlacar.includes('Checados'));
  const fimAnimado = v.htmlAnimado({ tipo: 'fechamento', duracao: 3, legendas: [], fotos: [], dados: { tela: 'Siga o *VARzeiro*', fonteFinal: 'Fonte: ESPN' } });
  assert.ok(fimAnimado.includes('Fonte: ESPN') && !fimAnimado.includes('Checados'));
  assert.ok(v.htmlTela('fechamento', { tela: 'Siga', rotulo: 'às 12h30' }).includes('Checados em 2 veículos'), 'o giro continua igual');
});

// ================================================================== largada (Cloudflare, 02/12/2026)
t('largada: cada horário do config.yml tem o cron de reserva no pautas.yml (Brasília = UTC−3)', () => {
  const yml = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'pautas.yml'), 'utf8');
  assert.ok(agd.largadas(cfgReal).length >= 3, 'faltam largadas nas edições do config.yml');
  for (const h of agd.largadas(cfgReal)) {
    const [hh, mm] = String(h).split(':').map(Number);
    assert.ok(yml.includes("cron: '" + mm + ' ' + ((hh + 3) % 24) + " * * *'"), 'sem cron de reserva para a largada ' + h);
  }
  assert.ok(/repository_dispatch:[\s\S]*largada/.test(yml), 'pautas.yml não atende a largada');
});

// ------------------------------------------------------------------ vigia de riscos (10/12/2026): dados/cotas.json
t('cotas: soma o uso do dia, zera na hora certa e guarda quando acabou', () => {
  const q = require('./cotas');
  const agora = new Date('2026-12-10T15:00:00Z');
  // primeira vez: arquivo vazio, 2 imagens e a cota do Gemini acabou
  const uso = { imagens: { usado: 116, esgotada_em: null, conta: 'cloudflare-abc123' }, gemini: { usado: 3, esgotada_em: '2026-12-10T14:00:00.000Z', conta: 'gemini-def456' } };
  const a = q.mesclar({}, uso, null, agora);
  assert.strictEqual(a.atualizado_em, '2026-12-10T15:00:00.000Z');
  const img = a.cotas.find(x => x.nome === 'Imagens (Cloudflare)');
  assert.deepStrictEqual(img, { nome: 'Imagens (Cloudflare)', usado: 116, limite: 10000, unidade: 'neurons',
    zera_em: '2026-12-11T00:00:00.000Z', esgotada_em: null, conta: 'cloudflare-abc123' });
  assert.strictEqual(a.cotas.find(x => x.nome === 'Texto (Gemini)').esgotada_em, '2026-12-10T14:00:00.000Z');
  assert.strictEqual(a.cotas.find(x => x.nome === 'Texto (Gemini)').zera_em, '2026-12-11T08:00:00.000Z', 'meia-noite na Califórnia (inverno: UTC-8)');
  assert.ok(!a.cotas.find(x => x.nome === 'Busca (Tavily)'), 'cota nunca usada não aparece');
  assert.deepStrictEqual(a.producao, { ultima_ok: null, falhas_seguidas: 0, ultimo_erro: '' });
  // mesma tarde: soma; a hora em que acabou continua lá
  const b = q.mesclar(a, { imagens: { usado: 58 } }, null, new Date('2026-12-10T20:00:00Z'));
  assert.strictEqual(b.cotas.find(x => x.nome === 'Imagens (Cloudflare)').usado, 174);
  assert.strictEqual(b.cotas.find(x => x.nome === 'Texto (Gemini)').usado, 3);
  assert.strictEqual(b.cotas.find(x => x.nome === 'Imagens (Cloudflare)').conta, 'cloudflare-abc123');
  // passou da meia-noite UTC (21h de Brasília): a Cloudflare zera, o Gemini (Califórnia) ainda não
  const d = q.mesclar(b, { imagens: { usado: 58 } }, null, new Date('2026-12-11T01:00:00Z'));
  assert.strictEqual(d.cotas.find(x => x.nome === 'Imagens (Cloudflare)').usado, 58);
  assert.strictEqual(d.cotas.find(x => x.nome === 'Texto (Gemini)').usado, 3);
  // Tavily: zera no dia 1º do mês
  assert.strictEqual(q.zeraEm('mes', agora), '2027-01-01T00:00:00.000Z');
  // serviço sem hora de zerar conhecida (Pixabay): conta por dia UTC
  const p1 = q.mesclar({}, { pixabay: { usado: 5 } }, null, agora);
  assert.strictEqual(p1.cotas[0].zera_em, null);
  assert.strictEqual(q.mesclar(p1, { pixabay: { usado: 1 } }, null, new Date('2026-12-10T22:00:00Z')).cotas[0].usado, 6);
  assert.strictEqual(q.mesclar(p1, { pixabay: { usado: 1 } }, null, new Date('2026-12-11T09:00:00Z')).cotas[0].usado, 1);
});

t('cotas: produção conta falhas seguidas (até as escondidas do Actions) e zera quando um vídeo fica pronto', () => {
  const q = require('./cotas');
  let e = q.mesclar({}, {}, { ok: false, erro: 'cota grátis de imagens da Cloudflare esgotada' }, new Date('2026-12-10T10:00:00Z'));
  e = q.mesclar(e, {}, { ok: false, erro: new Error('Gemini: HTTP 503') }, new Date('2026-12-10T11:00:00Z'));
  assert.strictEqual(e.producao.falhas_seguidas, 2);
  assert.strictEqual(e.producao.ultimo_erro, 'Gemini: HTTP 503');
  e = q.mesclar(e, {}, null, new Date('2026-12-10T12:00:00Z'));   // rodada sem produção (pautas): não mexe
  assert.strictEqual(e.producao.falhas_seguidas, 2);
  e = q.mesclar(e, {}, { ok: true }, new Date('2026-12-10T13:00:00Z'));
  assert.deepStrictEqual(e.producao, { ultima_ok: '2026-12-10T13:00:00.000Z', falhas_seguidas: 0, ultimo_erro: '' });
});

t('cotas: nunca grava chave (apelido da conta e erro limpo)', () => {
  const q = require('./cotas');
  const chave = 'AIzaSyD-exemploDeChaveFalsa1234567890abc';
  const ap = q.apelido('gemini', chave);
  assert.match(ap, /^gemini-[0-9a-f]{6}$/);
  assert.strictEqual(ap, q.apelido('gemini', chave), 'mesma chave, mesmo apelido (assim a Central vê cota dividida)');
  assert.notStrictEqual(ap, q.apelido('gemini', chave + 'x'));
  assert.strictEqual(q.apelido('pixabay', ''), 'pixabay-sem-chave');
  const sujo = q.limparErro('falhou https://pixabay.com/api/?key=12345-abcdef&q=bode com ' + chave + ' e Bearer tok.en.123');
  assert.ok(!sujo.includes(chave) && !sujo.includes('12345-abcdef') && !sujo.includes('tok.en.123'), sujo);
  assert.ok(q.limparErro('x'.repeat(10) + ' ' + 'y '.repeat(200)).length <= 120);
});

t('cotas: neurons por imagem e "429" que é cota do dia (Google, Cloudflare, Groq)', () => {
  const q = require('./cotas');
  assert.strictEqual(q.neuronsFlux(4), 58);
  assert.ok(q.ehCotaDiariaGoogle('HTTP 429 {"quotaId": "GenerateRequestsPerDayPerProjectPerModel-FreeTier"}'));
  assert.ok(q.ehCotaDiariaGoogle('Quota exceeded for metric: generativelanguage.googleapis.com/generate_requests_per_model_per_day'));
  assert.ok(!q.ehCotaDiariaGoogle('HTTP 429 GenerateRequestsPerMinutePerProjectPerModel-FreeTier'));
  assert.ok(q.ehCotaDiariaCloudflare('{"errors":[{"message":"you have used up your daily free allocation of 10,000 neurons","code":4006}]}'));
  assert.ok(!q.ehCotaDiariaCloudflare('{"errors":[{"message":"Capacity temporarily exceeded","code":3040}]}'));
  assert.ok(q.ehCotaDiariaGroq('Rate limit reached for model gpt-oss-120b on requests per day (RPD): Limit 1000, Used 1000'));
  assert.ok(!q.ehCotaDiariaGroq('Rate limit reached on tokens per minute (TPM): Limit 8000'));
});

t('cotas: grava dados/cotas.json no fim da rodada (arquivo de teste) e não grava sem nada anotado', () => {
  const q = require('./cotas');
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'cotas-'));
  const antes = Object.assign({}, q.CONFIG);
  try {
    Object.assign(q.CONFIG, { arquivo: path.join(pasta, 'dados', 'cotas.json'), ligado: true });
    assert.strictEqual(q.salvar(), null, 'nada anotado: não grava');
    q.contar('imagens', 58, 'cloudflare-abc123');
    q.esgotou('imagens', 'cloudflare-abc123', new Date('2026-12-10T12:00:00Z'));
    q.producao(false, 'cota grátis de imagens da Cloudflare esgotada');
    q.salvar(new Date('2026-12-10T12:00:01Z'));
    const lido = JSON.parse(fs.readFileSync(q.CONFIG.arquivo, 'utf8'));
    assert.strictEqual(lido.cotas[0].esgotada_em, '2026-12-10T12:00:00.000Z');
    assert.strictEqual(lido.producao.falhas_seguidas, 1);
    assert.strictEqual(q.salvar(), null, 'depois de gravar, a rodada começa do zero');
  } finally { Object.assign(q.CONFIG, antes); fs.rmSync(pasta, { recursive: true, force: true }); }
});

// ------------------------------------------------------------------ resumo da semana (15/12/2026, fase 2)
{
  const sm = require('./semana');
  const hz = require('./horizontal');
  const yt = require('./youtube_envio');
  const agora = new Date('2026-12-20T12:00:00Z');   // domingo, 9h de Brasília
  const fonteT = (n, dominio) => ({ n, dominio, url: 'https://' + dominio + '/m' + n, titulo: 't', trecho: 'x', completo: '' });
  const not = (n, assunto) => ({ n, assunto, manchete: assunto, editoria: 'Brasileirão', fontes: [fonteT(1, 'ge.globo.com'), fonteT(2, 'uol.com.br')],
    checagem: { fato_central: assunto, afirmacoes: [{ texto: assunto, status: 'CONFIRMADO', fontes: [1, 2] }], veredito: 'PASSA' } });
  const cenaT = (n, tela) => ({ noticia: n, editoria: 'Brasileirão', tela, destaque: '3 x 2', imagens: ['soccer ball'], imagem_prompt: 'soccer ball', fala: 'fala do giro ' + n });
  const giro = (id, criada, status, noticias, tipo = 'giro') => ({ id, criada_em: criada, status, edicao: { tipo },
    noticias, roteiro: { cenas: noticias.map(x => cenaT(x.n, 'Tela ' + id + ' ' + x.n)) } });
  const jogo = (id, liga, inicio, gm = 1, gv = 0) => ({ id, liga, competicao: liga === 'bra.1' ? 'Brasileirão' : 'Premier League', inicio, final: true,
    estado: 'post', mandante: 'Casa ' + String.fromCharCode(64 + Number(id)), visitante: 'Fora ' + String.fromCharCode(64 + Number(id)), gols_mandante: gm, gols_visitante: gv, penaltis: null });
  const pautas = [
    giro('V261215-1', '2026-12-15T13:00:00Z', 'video_aprovado', [not(1, 'Palmeiras contrata atacante uruguaio por oitenta milhões'), not(2, 'Corinthians demite técnico após derrota')]),
    giro('V261218-1', '2026-12-18T13:00:00Z', 'video_aprovado', [not(1, 'Corinthians demite técnico após derrota no clássico'), not(2, 'CBF divulga tabela do Brasileirão 2027')]),
    giro('V261219-1', '2026-12-19T13:00:00Z', 'descartada', [not(1, 'Assunto descartado não entra')]),
    giro('V261210-1', '2026-12-10T13:00:00Z', 'video_aprovado', [not(1, 'Notícia velha fora da janela')]),
    { id: 'V261219-2', criada_em: '2026-12-19T11:00:00Z', status: 'video_aprovado', edicao: { tipo: 'placar' }, placar: { dia: '2026-12-18' },
      roteiro: { cenas: [{ placar: { jogos: [jogo('1', 'eng.1', '2026-12-18T15:00:00Z'), jogo('2', 'eng.1', '2026-12-18T17:00:00Z'), jogo('3', 'bra.1', '2026-12-18T22:00:00Z')] } }] } },
    { id: 'V261220-1', criada_em: '2026-12-20T11:00:00Z', status: 'aprovada', edicao: { tipo: 'placar' }, placar: { dia: '2026-12-19' },
      roteiro: { cenas: [{ placar: { jogos: [jogo('2', 'eng.1', '2026-12-18T17:00:00Z'), jogo('4', 'eng.1', '2026-12-19T15:00:00Z'), jogo('5', 'eng.1', '2026-12-19T17:00:00Z')] } }] } },
  ];

  t('semana: id, período e giros da semana (só os que foram ao ar, dentro da janela, sem placar)', () => {
    assert.strictEqual(sm.idSemana(agora), 'S261220');
    assert.strictEqual(sm.rotuloSemana(agora, 7), '14 a 20/12');
    assert.strictEqual(sm.rotuloSemana(new Date('2026-12-02T15:00:00Z'), 7), '26/11 a 02/12');
    assert.deepStrictEqual(sm.girosDaSemana(pautas, agora, 7).map(p => p.id), ['V261215-1', 'V261218-1']);
  });

  t('semana: notícias sem repetir assunto (fica a mais nova), renumeradas, com a tela do giro', () => {
    const ns = sm.noticiasDaSemana(sm.girosDaSemana(pautas, agora, 7));
    assert.deepStrictEqual(ns.map(n => n.n), [1, 2, 3]);
    assert.deepStrictEqual(ns.map(n => n._pauta), ['V261215-1', 'V261218-1', 'V261218-1'], 'a demissão de 15/12 sai: voltou em 18/12');
    assert.strictEqual(ns[1]._cena.tela, 'Tela V261218-1 1');
    assert.ok(sm.blocoParaIA(ns).includes('NOTÍCIA 2 [Brasileirão] · foi ao ar na sexta, 18/12') && sm.blocoParaIA(ns).includes('Como saiu no giro: "fala do giro 1"'));
  });

  t('semana: placares da semana sem repetir jogo, os mais recentes de cada competição', () => {
    const js = sm.jogosDaSemana(pautas, agora, 7, 2);
    assert.deepStrictEqual(js.map(j => j.id).sort(), ['3', '4', '5'], 'Premier: só os 2 mais recentes; jogo 2 não repete');
    const cap = sm.capituloPlacares(js, [{ codigo: 'bra.1', nome: 'Brasileirão' }, { codigo: 'eng.1', nome: 'Premier League' }], 4, '2026-12-20', 9);
    assert.deepStrictEqual(cap.cenas.map(x => [x.noticia, x.capitulo]), [[4, 'Placares: Brasileirão'], [5, 'Placares: Premier League']]);
    assert.ok(cap.cenas[0].fala.startsWith('Agora, os placares que marcaram a semana.') && !/\d/.test(cap.cenas[0].fala));
    assert.deepStrictEqual(cap.noticias.map(n => n.n), [4, 5]);
    assert.strictEqual(cap.jogos.length, 3);
  });

  t('semana: o roteiro usa a tela do giro e a fala da IA; nada de notícia inventada ou repetida', () => {
    const ns = sm.noticiasDaSemana(sm.girosDaSemana(pautas, agora, 7));
    const k = sm.arrumarSemana({ gancho_fala: 'A semana teve demissão e contratação.', gancho_tela: 'A semana', titulo: 'Resumo da semana: tudo | VARzeiro',
      capa_texto: '*Palmeiras*', descricao: 'd', pergunta: 'Qual foi o assunto da semana? 👇', hashtags: ['futebol'],
      cenas: [{ noticia: 2, capitulo: 'Corinthians demite o técnico', fala: 'Fala longa.' }, { noticia: 2, fala: 'repetida' }, { noticia: 9, fala: 'inventada' },
        { noticia: 1, capitulo: '', fala: 'Outra.' }] }, ns, Object.assign({}, sm.PADRAO, { noticias_max: 8 }));
    assert.deepStrictEqual(k.cenas.map(x => x.noticia), [2, 1]);
    assert.strictEqual(k.cenas[0].tela, 'Tela V261218-1 1', 'tela do giro');
    assert.strictEqual(k.cenas[0].fala, 'Fala longa.', 'fala da IA');
    assert.strictEqual(k.cenas[1].capitulo, 'Tela V261215-1 1', 'sem capítulo: usa a manchete');
    assert.strictEqual(k.titulo, 'Resumo da semana: tudo | VARzeiro');
    assert.strictEqual(k.capa_texto, 'Palmeiras');
    assert.ok(k.fechamento_fala.endsWith('conta nos comentários: qual foi o assunto da semana?') && !/\d|👇/u.test(k.fechamento_fala));
  });

  t('semana: alertas graves travam o envio; na dúvida o capítulo sai (se sobrarem notícias)', () => {
    const { graves, avisos } = sm.separarAlertas(['notícia 2: detalhe sem fonte: minuto 40', 'abertura longa (13 palavras)', 'duração estimada de 600 s, fora da faixa']);
    assert.deepStrictEqual(graves, ['notícia 2: detalhe sem fonte: minuto 40']);
    assert.deepStrictEqual(avisos, ['duração estimada de 600 s, fora da faixa']);
    const rot = () => ({ cenas: [1, 2, 3, 4, 5].map(n => ({ noticia: n })).concat([{ noticia: 6, placar: {} }]) });
    // abertura, capa e título não prometem notícia que ficou de fora (Neymar na capa, 25/12)
    const pv = { gancho_fala: 'O Palmeiras venceu e teve Neymar no Santos.', gancho_tela: 'A semana', capa_texto: 'PALMEIRAS E NEYMAR', titulo: 'Palmeiras campeão | X', descricao: 'Palmeiras campeão. Neymar renovou.',
      cenas: [{ noticia: 1, fala: 'O Palmeiras venceu.', capitulo: 'Palmeiras campeão' }] };
    const fora = [{ n: 1, checagem: { fato_central: 'Palmeiras venceu' } }, { n: 2, checagem: { fato_central: 'Neymar renovou com o Santos' } }];
    assert.strictEqual(sm.semPromessaVazia(pv, fora).length, 3);
    assert.ok(!/neymar/i.test(JSON.stringify(pv))); assert.strictEqual(pv.capa_texto, 'Palmeiras campeão'); assert.strictEqual(pv.titulo, 'Palmeiras campeão | X');
    assert.deepStrictEqual(sm.semPromessaVazia(pv, fora), []);
    const c1 = sm.cortarCapitulos(rot(), ['notícia 2: opinião/adjetivo: x', 'título: detalhe sem fonte'], 4);
    assert.deepStrictEqual(c1.roteiro.cenas.map(x => x.noticia), [1, 3, 4, 5, 6]);
    assert.deepStrictEqual(c1.cortadas, [2]);
    assert.deepStrictEqual(c1.resto, ['título: detalhe sem fonte'], 'problema fora de capítulo continua travando');
    const c3 = sm.cortarCapitulos(rot(), ['detalhe sem fonte: cena 3: "as conversas continuam nos bastidores"'], 4);
    assert.deepStrictEqual(c3.cortadas, [3], '"cena 3" é a posição no roteiro (1º teste, 16/12)');
    assert.deepStrictEqual(c3.resto, []);
    const curto = { gancho_fala: 'Abertura curta.', cenas: [{ fala: 'palavra '.repeat(100) }, { placar: {}, fala: 'palavra '.repeat(400) }] };
    assert.ok(sm.curtoDemais(curto, sm.PADRAO) > 0, 'placar não conta para a duração das notícias');
    curto.cenas[0].fala = 'palavra '.repeat(500);
    assert.strictEqual(sm.curtoDemais(curto, sm.PADRAO), 0);
    const c2 = sm.cortarCapitulos(rot(), ['notícia 1: x', 'notícia 2: x'], 4);
    assert.strictEqual(c2.roteiro.cenas.length, 6, 'sobrariam 3: não corta, segura o envio');
    assert.strictEqual(c2.resto.length, 2);
  });

  t('semana: capítulos do YouTube (0:00, nada abaixo de 10 s) e o tempo do painel', () => {
    const segs = [{ tipo: 'gancho', cena: -1, duracao: 4 }, { tipo: 'cena', cena: 0, duracao: 20 }, { tipo: 'cena', cena: 0, duracao: 15 },
      { tipo: 'cena', cena: 1, duracao: 6 }, { tipo: 'cena', cena: 2, duracao: 40 }, { tipo: 'fechamento', cena: -2, duracao: 8 }];
    const caps = hz.capitulos(segs, { cenas: [{ capitulo: 'Palmeiras campeão' }, { tela: 'Gol *anulado*' }, { capitulo: 'Placares' }] });
    assert.deepStrictEqual(caps.painel.map(p => [p.tipo, p.inicio, p.fim]), [['gancho', 0, 4], ['cena', 4, 39], ['cena', 39, 45], ['cena', 45, 85], ['fechamento', 85, 93]]);
    assert.deepStrictEqual(caps.youtube, [{ inicio: 0, titulo: 'Palmeiras campeão' }, { inicio: 39, titulo: 'Gol anulado e Placares' }]);
    assert.strictEqual(hz.textoCapitulos(caps.youtube), '0:00 Palmeiras campeão\n0:39 Gol anulado e Placares');
    assert.strictEqual(hz.tempo(3725), '1:02:05');
    assert.strictEqual(hz.bitratePrevia(360), 891);
    assert.strictEqual(hz.bitratePrevia(10), 1500);
    assert.strictEqual(hz.bitratePrevia(5000), 250);
    assert.ok(hz.htmlPainel({ semana: '14 a 20/12', titulos: ['A', 'B'], atual: 1 }).includes('Capítulo 2 de 2'));
  });

  t('semana: descrição do YouTube e dados do envio (público, marcado como IA, Esportes)', () => {
    const d = sm.descricaoYoutube({ descricao: 'Tudo da semana.', pergunta: 'Qual? 👇', hashtags: ['brasileirao'] }, '0:00 A', [{ dominio: 'ge.globo.com', url: 'https://ge.globo.com/x' }], true);
    assert.ok(d.startsWith('Tudo da semana.') && d.includes('Capítulos:\n0:00 A') && d.includes('https://ge.globo.com/x') && d.includes('ESPN') && d.includes('#varzeiro'));
    const m = yt.metadados({ titulo: 'Resumo <da> semana', descricao: 'x', categoria: '17', tags: ['futebol'] });
    assert.strictEqual(m.snippet.title, 'Resumo da semana');
    assert.strictEqual(m.snippet.categoryId, '17');
    assert.strictEqual(m.status.privacyStatus, 'public');
    assert.strictEqual(m.status.containsSyntheticMedia, true);
    assert.strictEqual(yt.limpo('a'.repeat(120), 100).length, 100);
  });

  t('semana: narração em partes e mais fotos por capítulo longo', () => {
    assert.deepStrictEqual(pr.gruposDeBlocos(7, 3), [[0, 1, 2], [3, 4, 5], [6]]);
    assert.deepStrictEqual(pr.gruposDeBlocos(2, 3), [[0, 1]]);
    const segs = () => [{ tipo: 'cena', cena: 0, duracao: 40 }];
    assert.strictEqual(pr.planoDeFotos(segs()).get(0), 3, 'giro: no máximo 3');
    assert.strictEqual(pr.planoDeFotos(segs(), 6).get(0), 6, 'resumo: até 6');
  });
}

// largada.mjs é do Worker (módulo ES): carrega à parte e só então fecha a contagem
import('../cloudflare/largada.mjs').then(L => {
  t('largada: próxima no minuto certo, de hoje ou de amanhã, e nunca a mesma duas vezes', () => {
    const ms = s => Date.parse(s);
    assert.deepStrictEqual(L.horarios('05:37, 15:37,x,25:00'), ['05:37', '15:37']);
    // 02/12 às 4h (Brasília) = 07:00 UTC → a próxima é 5h37 de hoje = 08:37 UTC
    assert.strictEqual(new Date(L.proximaLargada('05:37,15:37', ms('2026-12-02T07:00:00Z'))).toISOString(), '2026-12-02T08:37:00.000Z');
    // 23h de Brasília (02:00 UTC do dia 3) → amanhã 5h37 = 03/12 08:37 UTC
    assert.strictEqual(new Date(L.proximaLargada('05:37,15:37', ms('2026-12-03T02:00:00Z'))).toISOString(), '2026-12-03T08:37:00.000Z');
    assert.strictEqual(L.proximaLargada('', ms('2026-12-02T07:00:00Z')), null);
    // despertador tocou 3 min depois: ainda dá a largada; se já foi dada, não repete; 40 min depois, deixa para a reserva
    const v = L.largadaVencida('05:37', ms('2026-12-02T08:40:00Z'));
    assert.strictEqual(new Date(v).toISOString(), '2026-12-02T08:37:00.000Z');
    assert.strictEqual(L.largadaVencida('05:37', ms('2026-12-02T08:40:00Z'), v), null);
    assert.strictEqual(L.largadaVencida('05:37', ms('2026-12-02T09:17:00Z')), null);
  });
  return filmagemComDefeito();
}).then(() => {
  return testesReserva().then(testesConferencia);
}).then(() => {
  return testesModelos();
}).then(async () => {
  await testeVideoSemTelegram();
  await testeYoutubeDireto();
  await testeErrosDoAr();
  console.log('\n' + n + ' testes passaram.');
}).catch(e => { console.error(e); process.exit(1); });

// 04/12/2026: se a filmagem animada falha (cena que não fica pronta, Chrome que não abre), o erro VOLTA para a produção,
// que monta com as telas paradas. Antes, a queixa do FFmpeg estourava solta e derrubava o robô (sem plano B).
async function filmagemComDefeito() {
  const anim = require('./animacao');
  const cena = { tipo: 'gancho', duracao: 1, legendas: [], fotos: [], dados: { tela: 'x' }, inicioGlobal: 0 };
  const destino = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'teste-filma-')), 'sem-som.mp4');
  const naoFicaPronta = async () => ({ close: async () => {}, newPage: async () => ({
    goto: async () => {}, waitForFunction: async () => { throw new Error('Timeout 20000ms exceeded'); } }) });
  await assert.rejects(anim.filmar([cena], destino, 24, naoFicaPronta), /cena 1 \(gancho\) não ficou pronta/);
  await assert.rejects(anim.filmar([cena], destino, 24, async () => { throw new Error('Chrome não encontrado'); }), /Chrome não encontrado/);
  await new Promise(ok => setTimeout(ok, 300));   // dá tempo de um erro solto do FFmpeg aparecer (e derrubar o teste)
  n++; console.log('✅ animação: filmagem com defeito devolve o erro de verdade (para voltar às telas paradas)');
}

// Conferência das imagens de IA (04/12/2026, veio do Sabia Não): gerador e conferente de mentira, sem internet.
// ------------------------------------------------------------------ modelos de cartão por tipo de notícia (15/12/2026)
async function testesModelos() {
  const M = require('./modelos');
  const ta = async (nome, f) => { await f(); n++; console.log('✅ ' + nome); };
  const noticia = { n: 1, fontes: [fonte(1, 'ge.globo.com', 'Palmeiras acerta a contratação de Pedro, do Flamengo', 'O clube paga R$ 80 milhões e o contrato vai até 2030.')] };
  await ta('modelos: o que não está nas matérias sai do cartão; sem o essencial, a cena volta a ser de foto', async () => {
    const cena = { modelo: 'Contratacao', carimbo: 'acertado', nome: 'Pedro', de: 'Flamengo', para: 'Palmeiras', destaque: 'R$ 80 mi',
      detalhes: ['até 2030', 'até 2031', 'R$ 80 mi'], itens: ["12' Gabigol"] };
    const cortes = M.arrumar(cena, noticia, {});
    assert.strictEqual(cena.modelo, 'contratacao');
    assert.strictEqual(cena.carimbo, 'ACERTADO');
    assert.deepStrictEqual(cena.detalhes, ['até 2030', 'R$ 80 mi'], '2031 não está nas matérias');
    assert.deepStrictEqual(cena.itens, [], 'Gabigol não está nas matérias');
    assert.ok(cortes.some(x => /2031/.test(x)) && cortes.some(x => /Gabigol/.test(x)));
    // carimbo fora da lista do modelo vira o primeiro dela (nunca "CULPADO" num cartão de investigação)
    const inv = { modelo: 'investigacao', carimbo: 'CULPADO', nome: 'Pedro' };
    M.arrumar(inv, noticia, {});
    assert.strictEqual(inv.carimbo, 'INVESTIGADO');
    // destino inventado: sem "para" a contratação não faz sentido → volta a ser cena de foto
    const sem = { modelo: 'contratacao', nome: 'Pedro', para: 'Corinthians' };
    assert.ok(M.arrumar(sem, noticia, {}).some(x => /volta a ser de foto/.test(x)));
    assert.strictEqual(sem.modelo, '');
    assert.strictEqual(M.doCartao(sem), null);
    // modelo desconhecido ou desligado no config: nada de cartão
    // nome com hífen ("Atlético-MG") bate com o texto das matérias; número que as matérias não dizem ("1º") não
    assert.ok(M.apareceNasFontes('Atlético-MG', 'Após investidas, Atlético-MG renova com Cuello'));
    // posição e número por extenso nas matérias confirmam o algarismo do cartão (16/12/2026)
    assert.ok(M.apareceNasFontes('1º Palmeiras', 'O Palmeiras lidera o ranking'));
    assert.ok(M.apareceNasFontes('2º Flamengo', 'O Flamengo ocupa a segunda posição'));
    assert.ok(M.apareceNasFontes('6 seleções', 'CBF negocia com seis seleções europeias'));
    assert.ok(!M.apareceNasFontes('3º Palmeiras', 'O Palmeiras lidera o ranking'), 'posição que as matérias não dizem');
    assert.ok(!M.apareceNasFontes('1 gol', 'O Palmeiras lidera o ranking'), '"lidera" só confirma posição, não quantidade');
    assert.ok(!M.apareceNasFontes('1 gol', 'Ele fez um gol'), '"um" é artigo: não confirma o 1');
    // negociação confirmada: lista do que está na mesa, carimbo diz que não está fechado
    const neg = { modelo: 'negociacao', carimbo: 'FECHADO', itens: ['Suécia', 'Polônia', 'Alemanha'], detalhes: ['6 seleções'] };
    M.arrumar(neg, { fontes: [fonte(1, 'ge.globo.com', 'CBF negocia com seis seleções', 'Suécia e Polônia estão entre as opções.')] }, {});
    assert.strictEqual(neg.carimbo, 'EM NEGOCIAÇÃO');
    assert.deepStrictEqual(neg.itens, ['Suécia', 'Polônia'], 'Alemanha não está nas matérias');
    assert.deepStrictEqual(neg.detalhes, ['6 seleções']);
    const x = { modelo: 'foto', nome: 'Pedro' }; M.arrumar(x, noticia, {}); assert.strictEqual(x.modelo, '');
    const y = { modelo: 'lesao', nome: 'Pedro' }; M.arrumar(y, noticia, { modelos: false }); assert.strictEqual(y.modelo, '');
  });
  await ta('modelos: o carimbo não afirma mais que a fala (casos reais de 17 a 24/12)', async () => {
    const f = M.carimboHonesto;
    assert.strictEqual(f('renovacao', 'RENOVOU', 'E segundo jornais estrangeiros, Carlo Ancelotti não pretende deixar o comando da Seleção Brasileira.'), '');
    assert.strictEqual(f('contratacao', 'ACERTADO', 'O atacante Richarlison chegou a um acordo verbal para defender o Trabzonspor, da Turquia.'), 'EM NEGOCIAÇÃO');
    assert.strictEqual(f('titulo', 'CAMPEÃO', 'A Libertadores definiu todos os quarenta e sete classificados.'), 'CLASSIFICADO');
    assert.strictEqual(f('renovacao', 'RENOVOU', 'O Santos negocia a renovação de Neymar.'), 'EM NEGOCIAÇÃO');
    assert.strictEqual(f('renovacao', 'RENOVOU', 'Neymar não renovou com o Santos.'), '');
    assert.strictEqual(f('tecnico_fora', 'DEMITIDO', 'O técnico deixou o clube em comum acordo.'), 'FORA');
    // os que estavam certos continuam iguais
    assert.strictEqual(f('renovacao', 'RENOVOU', 'O Atlético-MG garantiu a renovação de contrato do atacante Cuello. A investida do futebol russo foi superada.'), 'RENOVOU');
    assert.strictEqual(f('contratacao', 'ANUNCIADO', 'O atacante Richarlison foi anunciado pelo Trabzonspor, deixando o Tottenham.'), 'ANUNCIADO');
    assert.strictEqual(f('contratacao', 'ACERTADO', 'Após longa negociação, o Grêmio acertou a contratação de Bruno Rodrigues.'), 'ACERTADO');
    assert.strictEqual(f('titulo', 'CAMPEÃO', 'O Palmeiras conquistou a Copa do Brasil.'), 'CAMPEÃO');
    assert.strictEqual(f('classificacao', 'TABELA', 'O Flamengo pode assumir a ponta.'), 'TABELA');
    const cena = { modelo: 'renovacao', carimbo: 'RENOVOU', nome: 'Pedro', para: 'Palmeiras', fala: 'Pedro não pretende sair.' };
    assert.ok(M.arrumar(cena, noticia, {}).some(x => /não confirma o carimbo/.test(x)));
    assert.strictEqual(cena.modelo, '');
  });
  await ta('modelos: o roteiro confere o cartão e os cortes viram aviso (não grave) no Telegram', async () => {
    const k = pa.arrumarRoteiro({ cenas: [{ noticia: 1, imagens: ['a'], imagem_ia: '', modelo: 'contratacao', nome: 'Pedro', de: 'Flamengo',
      para: 'Palmeiras', detalhes: ['R$ 99 mi'] }] }, [noticia], r.serieDaEdicao('manhã'), 1, {});
    assert.strictEqual(k.cenas[0].modelo, 'contratacao');
    assert.ok(k.cartao_avisos.length === 1 && /99/.test(k.cartao_avisos[0]));
    assert.ok(r.travas(Object.assign({ gancho_fala: 'Pedro no Palmeiras.' }, k), [noticia], cfg).some(a => /tirado do cartão/.test(a)));
    assert.ok(!/palavra proibida|culpad|condena|crime|opini|sem fonte|não aparece nas matérias/i.test(k.cartao_avisos[0]), 'aviso não é grave');
  });
  await ta('modelos: a tela de cada desenho sai sem quebrar e escapa o texto', async () => {
    for (const chave of M.CHAVES) {
      const cena = { modelo: chave, carimbo: '', nome: 'Pedro <b>', de: 'A', para: 'B', itens: ['Pedro 21', '2º Flamengo 80 pts', 'V'], detalhes: ['até 2030'], destaque: '6 semanas', contexto: 'fora' };
      const cart = M.doCartao(Object.assign(cena, { carimbo: M.MODELOS[chave].carimbos[0] }));
      const dados = { tela: 'x', editoria: 'brasileirao', destaque: '6 semanas', contexto: 'fora', cartao: cart, indice: 1, total: 3 };
      const anim = v.htmlAnimado({ tipo: 'cena', duracao: 3, legendas: [], fotos: [], dados });
      assert.ok(anim.includes('class="carimbo"') && anim.includes('class="contador"') && !anim.includes('Pedro <b>'), chave);
      assert.ok(v.htmlTela('cena', Object.assign({ legenda: 'oi' }, dados)).includes('"parado":true'), chave + ' parado');
    }
    // etiquetas só com dado (16/12/2026): "investida russa" e "Cuello fica" não aparecem; "até 2029" sim
    const ren = M.doCartao({ modelo: 'renovacao', carimbo: 'RENOVOU', nome: 'Cuello', para: 'até 2029', detalhes: ['investida russa', '3 anos'] });
    const telaRen = v.htmlAnimado({ tipo: 'cena', duracao: 3, legendas: [], fotos: [], dados: { tela: 'x', editoria: 'mercado da bola', destaque: 'Cuello fica', cartao: ren, indice: 1, total: 3 } });
    assert.ok(telaRen.includes('<i>3 anos</i>') && !telaRen.includes('investida russa') && !telaRen.includes('<i>Cuello fica</i>'));
    // cartão de modelo vence a regra da editoria; sem modelo, a arbitragem continua com o apito
    assert.strictEqual(v.cartaoDaCena(cfgReal, { modelo: 'lesao', editoria: 'arbitragem', nome: 'Pedro' }).desenho, 'numero');
    assert.deepStrictEqual(v.cartaoDaCena(cfgReal, { editoria: 'arbitragem', tela: 'VAR anula gol' }), { icone: 'apito' });
    assert.strictEqual(v.cartaoDaCena(Object.assign({}, cfgReal, { modelos: false }), { modelo: 'lesao', editoria: 'brasileirao', nome: 'P' }), null);
  });
  await ta('modelos: tabela, sequência e próximo jogo vêm da ESPN (resposta falsa, sem internet)', async () => {
    const time = (id, nome) => ({ id, displayName: nome });
    const tabela = { children: [{ standings: { entries: [
      { team: time('1', 'Flamengo'), stats: [{ name: 'rank', value: 1 }, { name: 'points', value: 82 }, { name: 'rankChange', value: 1 }] },
      { team: time('2', 'Palmeiras'), stats: [{ name: 'rank', value: 2 }, { name: 'points', value: 80 }] },
      { team: time('3', 'Athletico Paranaense'), stats: [{ name: 'rank', value: 3 }, { name: 'points', value: 70 }] }] } }] };
    const jogo = (d, a, b, ga, gb, feito) => ({ date: d, competitions: [{ status: { type: { completed: feito } }, venue: { fullName: 'Maracanã' },
      competitors: [{ homeAway: 'home', team: a, score: ga == null ? undefined : { value: ga } }, { homeAway: 'away', team: b, score: gb == null ? undefined : { value: gb } }] }] });
    const fla = time('1', 'Flamengo'), pal = time('2', 'Palmeiras'), cap = time('3', 'Athletico Paranaense');
    const calendario = { events: [jogo('2026-12-01T22:00Z', fla, pal, 2, 1, true), jogo('2026-12-04T22:00Z', cap, fla, 1, 1, true),
      jogo('2026-12-07T22:00Z', fla, cap, 0, 1, true), jogo('2099-01-10T23:30Z', pal, fla, null, null, false)] };
    const ler = async url => /standings/.test(url) ? tabela : calendario;
    const cfgM = { placar: { ligas: [{ codigo: 'bra.1', nome: 'Brasileirão' }], nomes: { 'Athletico Paranaense': 'Athletico-PR' } } };
    const k = { cenas: [{ modelo: 'classificacao', nome: 'Athletico-PR', liga: 'Brasileirão' }, { modelo: 'sequencia', nome: 'Flamengo', liga: 'bra.1' },
      { modelo: 'proximo_jogo', nome: 'Flamengo', liga: 'Brasileirão' }, { modelo: 'classificacao', nome: 'Santos', liga: 'Brasileirão', itens: [] }] };
    const avisos = await M.completar(cfgM, k, ler);
    assert.deepStrictEqual(k.cenas[0].espn.tabela.map(l => l.time), ['Flamengo', 'Palmeiras', 'Athletico-PR']);
    assert.strictEqual(k.cenas[0].espn.time, 'Athletico-PR');
    assert.deepStrictEqual(k.cenas[1].itens, ['V', 'E', 'D'], 'do mais antigo ao mais recente');
    assert.deepStrictEqual([k.cenas[2].de, k.cenas[2].para], ['Palmeiras', 'Flamengo']);
    assert.ok(k.cenas[2].detalhes.includes('Maracanã'));
    // time que não está na tabela e sem itens das matérias: volta a ser cena de foto, com aviso
    assert.strictEqual(k.cenas[3].modelo, '');
    assert.ok(avisos.length === 1 && /Santos/.test(avisos[0]) && /volta a ser de foto/.test(avisos[0]));
    // ESPN fora do ar: fica com o que veio das matérias
    const k2 = { cenas: [{ modelo: 'classificacao', nome: 'Flamengo', liga: 'Brasileirão', itens: ['1º Flamengo 82 pts'] }] };
    const av2 = await M.completar(cfgM, k2, async () => { throw new Error('HTTP 503'); });
    assert.ok(k2.cenas[0].modelo === 'classificacao' && /fica com os dados das matérias/.test(av2[0]));
    assert.ok(M.mesmoTime('Atlético-MG', 'Atlético Mineiro') && !M.mesmoTime('Atlético-MG', 'Athletico-PR'));
  });
}

async function testesConferencia() {
  const im = require('./imagens');
  const ta = async (nome, f) => { await f(); n++; console.log('✅ ' + nome); };
  const cfgImg = extra => Object.assign({}, c.lerConfig(), { conferir_imagens: true, tentativas_imagem: 3 }, extra);
  const falso = respostas => {
    const pedidos = []; let i = 0;
    return { pedidos, gerar: async (p, d) => { pedidos.push(p); return d; },
      conferir: async () => { const r = respostas[i++]; if (r instanceof Error) throw r; return r; } };
  };
  await ta('conferência da imagem: só aprova quando a IA diz "aprovada" com todas as letras', async () => {
    assert.deepStrictEqual(im.lerVeredito({ aprovada: true, problemas: [] }), { aprovada: true, problemas: [] });
    assert.deepStrictEqual(im.lerVeredito({ aprovada: false, problemas: ['pessoa com três braços'] }).problemas, ['pessoa com três braços']);
    assert.strictEqual(im.lerVeredito({ aprovada: false, problemas: [] }).problemas.length, 1);
    assert.strictEqual(im.lerVeredito(null).aprovada, false);
    assert.strictEqual(im.lerVeredito({ aprovada: 'sim' }).aprovada, false);
    assert.ok(im.ESTILO.includes('one head each'), 'o estilo pede anatomia normal');
    assert.ok(require('./prompts').CONFERE_IMAGEM.includes('anatomia'));
  });
  await ta('imagem reprovada é gerada de novo, com reforço de anatomia, até passar', async () => {
    im.CONFERENCIA.desligada = false;
    const f = falso([{ aprovada: false, problemas: ['corpos fundidos'] }, { aprovada: true, problemas: [] }]);
    const res = await im.gerarConferida('a goat', 'x.jpg', { cfg: cfgImg(), gerar: f.gerar, conferir: f.conferir });
    assert.deepStrictEqual([res.aprovada, res.tentativas], [true, 2]);
    assert.deepStrictEqual(f.pedidos, ['a goat', 'a goat' + im.REFORCO]);
  });
  await ta('imagem que nunca passa: para nas tentativas do config e devolve reprovada (a cena vai para a foto de banco)', async () => {
    im.CONFERENCIA.desligada = false;
    const ruim = { aprovada: false, problemas: ['cavalo no lugar da cabra'] };
    const f = falso([ruim, ruim, ruim, ruim]);
    const res = await im.gerarConferida('a goat', 'x.jpg', { cfg: cfgImg(), gerar: f.gerar, conferir: f.conferir });
    assert.strictEqual(f.pedidos.length, 3);
    assert.strictEqual(res.aprovada, false);
    assert.deepStrictEqual(res.problemas, ['cavalo no lugar da cabra']);
  });
  await ta('conferência fora do ar: o vídeo segue e para de conferir; conferir_imagens: false nem confere', async () => {
    im.CONFERENCIA.desligada = false;
    const f = falso([new Error('HTTP 429')]);
    assert.strictEqual((await im.gerarConferida('a goat', 'x.jpg', { cfg: cfgImg(), gerar: f.gerar, conferir: f.conferir })).aprovada, true);
    assert.strictEqual(im.CONFERENCIA.desligada, true);
    im.CONFERENCIA.desligada = false;
    const f2 = falso([]);
    const res = await im.gerarConferida('a goat', 'x.jpg', { cfg: cfgImg({ conferir_imagens: false }), gerar: f2.gerar, conferir: f2.conferir });
    assert.deepStrictEqual([res.aprovada, res.tentativas, f2.pedidos.length], [true, 1, 1]);
  });
  await testesBancos(ta);
}

// Bancos de imagem com conferência (07/12/2026): banco, internet e IA de mentira (nada sai da máquina).
async function testesBancos(ta) {
  const im = require('./imagens');
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'giro-bancos-'));
  const buscarDeVerdade = c.buscar, openverseDeVerdade = ft.BANCOS.openverse, wikiDeVerdade = ft.BANCOS.wikimedia;
  // "internet" falsa: qualquer endereço devolve uns bytes com o próprio endereço dentro
  c.buscar = async url => ({ ok: true, status: 200, arrayBuffer: async () => Buffer.from('img:' + url), text: async () => '' });
  try {
    await ta('bancos: confere cada candidata contra a notícia; reprovada não volta; aprovada é baixada inteira', async () => {
      ft.BANCOS.openverse = async () => [
        { id: 'openverse:praia', tipo: 'foto', url: 'https://x/praia.jpg', miniatura: 'https://x/praia-p.jpg', credito: 'A / CC BY 2.0' },
        { id: 'openverse:fogo', tipo: 'foto', url: 'https://x/fogo.jpg', miniatura: 'https://x/fogo-p.jpg', credito: 'B / CC0' }];
      const vistos = [];
      const conferir = async (arquivo, cand) => { vistos.push(fs.readFileSync(arquivo, 'utf8')); return { aprovada: cand.id !== 'openverse:praia', problemas: ['praia em notícia de queimada'], conferida: true }; };
      const evitar = new Set();
      const f = await ft.buscarImagem({ termo: 'amazon rainforest fire', destino: path.join(pasta, 'a.jpg'), evitar, banco: 'openverse', conferir });
      assert.deepStrictEqual(vistos, ['img:https://x/praia-p.jpg', 'img:https://x/fogo-p.jpg'], 'a conferência olha a miniatura');
      assert.strictEqual(fs.readFileSync(f.arquivo, 'utf8'), 'img:https://x/fogo.jpg', 'a aprovada é baixada inteira');
      assert.deepStrictEqual([f.credito, f.conferida, f.banco], ['B / CC0', true, 'openverse']);
      assert.ok(evitar.has('openverse:praia') && evitar.has('openverse:fogo'));
      // teto de conferências por imagem: sem conta sobrando, nem tenta
      assert.strictEqual(await ft.buscarImagem({ termo: 'x', destino: path.join(pasta, 'b.jpg'), banco: 'openverse', conferir, conta: { feitas: 6 }, maxConferencias: 6 }), null);
      // banco que precisa de chave (Pixabay) fica de fora sem ela
      const chave = process.env.PIXABAY_API_KEY; delete process.env.PIXABAY_API_KEY;
      assert.ok(!ft.bancoDisponivel('pixabay') && !ft.bancoDisponivel('video') && ft.bancoDisponivel('wikimedia'));
      if (chave) process.env.PIXABAY_API_KEY = chave;
    });
    await ta('imagem da cena: segue a ordem do config; tudo reprovado cai na IA conferida; cota esgotada pula a IA', async () => {
      ft.BANCOS.openverse = async () => [{ id: 'openverse:ruim', tipo: 'foto', url: 'https://x/r.jpg', miniatura: 'https://x/r.jpg', credito: 'R / CC0' }];
      ft.BANCOS.wikimedia = async () => [{ id: 'wikimedia:boa', tipo: 'foto', url: 'https://x/w.jpg', miniatura: 'https://x/w-p.jpg', credito: 'W / CC BY-SA 4.0' }];
      const p = pautaTeste();
      const cfgX = Object.assign({}, cfg, { ordem_imagens: ['openverse', 'wikimedia', 'ia'], conferir_imagens: true, conferencias_max: 99 });
      const salvo = { conferir: im.conferirImagem };
      im.CONFERENCIA.desligada = false; im.CONFERENCIA.semGemini = false; im.CONFERENCIA.feitas = 0;
      const pedidos = [];
      // a conferência de verdade é trocada por uma falsa que reprova tudo do Openverse
      const conferirCandidata = im.conferirCandidata;
      im.conferirCandidata = async (arq, ctx) => { pedidos.push(ctx); return { aprovada: !/r\.jpg/.test(fs.readFileSync(arq, 'utf8')), problemas: ['outro assunto'], conferida: true }; };
      try {
        const f = await pr.imagemDaCena(p, p.roteiro.cenas[2], 0, 'soccer stadium', path.join(pasta, 'c.jpg'), new Set(), cfgX);
        assert.strictEqual(f.banco, 'wikimedia');
        assert.strictEqual(pedidos[0].noticia.fato, p.noticias.find(n => n.n === p.roteiro.cenas[2].noticia).checagem.fato_central, 'compara com a notícia');
        assert.strictEqual(pedidos[0].descricao, 'soccer stadium');
        // 22/12/2026: conferência fora do ar → foto de banco que ninguém olhou não entra (nem baixa); com a conferência desligada no config, entra
        const falsa = im.conferirCandidata, ordemBancos = Object.assign({}, cfgX, { ordem_imagens: ['openverse', 'wikimedia'] });
        im.conferirCandidata = async () => ({ aprovada: true, problemas: [], conferida: false });
        const tentar = cf => pr.imagemDaCena(p, p.roteiro.cenas[2], 0, 'soccer stadium', path.join(pasta, 'n.jpg'), new Set(), cf);
        assert.strictEqual(await tentar(ordemBancos), null, 'sem conferir, fica de fora');
        assert.ok(await tentar(Object.assign({}, ordemBancos, { conferir_imagens: false })), 'só entra se a conferência foi desligada de propósito');
        im.conferirCandidata = falsa; im.CONFERENCIA.desligada = true;
        const antes = pedidos.length; assert.strictEqual(await tentar(ordemBancos), null); assert.strictEqual(pedidos.length, antes);
        // acervo por tema (28/12/2026): aprovado a olho, vale mesmo com a conferência fora do ar
        const tm = require('./temas'), buscar = tm.buscar; let recebeu;
        tm.buscar = async o => { recebeu = o; return { id: 'tema:x', arquivo: o.destino }; };
        try { assert.strictEqual((await tentar(Object.assign({}, cfgX, { ordem_imagens: ['openverse', 'temas'] }))).id, 'tema:x'); assert.ok(recebeu.conferir); } finally { tm.buscar = buscar; }
        const olhar = nota => tm.buscar({ cena: { tela: 'teste' }, noticia: {}, destino: path.join(pasta, 't.jpg'), evitar: new Set(), conferir: async () => nota,
          baixar: async () => true, temas: [{ tema: 't', palavras: ['teste'], imagens: [{ id: '1', url: 'u', credito: 'c' }] }] });
        assert.strictEqual((await olhar({ aprovada: true, conferida: false })).id, 'tema:1');
        assert.strictEqual(await olhar({ aprovada: false, problemas: ['outro país'] }), null, 'não combina com esta notícia: não entra');
        im.CONFERENCIA.desligada = false;
        // cota esgotada há pouco e nada nos bancos: não chama a Cloudflare, devolve null (a produção usa a foto genérica)
        ft.BANCOS.wikimedia = async () => [];
        const env = { a: process.env.CF_ACCOUNT_ID, t: process.env.CF_API_TOKEN };
        process.env.CF_ACCOUNT_ID = 'conta'; process.env.CF_API_TOKEN = 'tok';
        const estado = c.lerJson(im.ARQ_COTA, null);
        im.marcarCota(new Date().toISOString());
        try {
          assert.strictEqual(await pr.imagemDaCena(p, p.roteiro.cenas[2], 0, 'soccer stadium', path.join(pasta, 'd.jpg'), new Set(), cfgX), null);
          assert.strictEqual(im.USO.cota_esgotada, true);
        } finally {
          if (estado) c.salvarJson(im.ARQ_COTA, estado); else im.liberarCota();
          if (env.a === undefined) delete process.env.CF_ACCOUNT_ID; else process.env.CF_ACCOUNT_ID = env.a;
          if (env.t === undefined) delete process.env.CF_API_TOKEN; else process.env.CF_API_TOKEN = env.t;
        }
      } finally { im.conferirCandidata = conferirCandidata; im.conferirImagem = salvo.conferir; }
    });
    await ta('conferência: teto por vídeo; a IA recebe o tipo da imagem e a notícia', async () => {
      im.CONFERENCIA.desligada = false; im.CONFERENCIA.feitas = 0;
      let chamadas = 0;
      const conferir = async () => { chamadas++; return { aprovada: false, problemas: ['x'] }; };
      const cfgT = Object.assign({}, cfg, { conferir_imagens: true, conferencias_max: 2 });
      for (let i = 0; i < 4; i++) await im.conferirCandidata('x.jpg', {}, { cfg: cfgT, conferir });
      assert.strictEqual(chamadas, 2, 'depois do teto, passa sem conferir');
      assert.deepStrictEqual(await im.conferirCandidata('x.jpg', {}, { cfg: cfgT, conferir }), { aprovada: true, problemas: [], conferida: false });
      im.CONFERENCIA.feitas = 0;
      const txt = im.pedidoConferencia({ tipo: 'video', descricao: 'forest fire', noticia: { manchete: 'Amazônia tem pior novembro', fato: '21 mil focos.', editoria: 'Brasil' } });
      assert.ok(txt.includes('QUADRO de amostra de um VÍDEO') && txt.includes('NOTÍCIA: Amazônia tem pior novembro — 21 mil focos.') && txt.includes('BUSCA USADA: forest fire'));
      assert.ok(im.pedidoConferencia('a goat').includes('imagem GERADA POR IA') && im.pedidoConferencia('a goat').includes('DESCRIÇÃO PEDIDA: a goat'));
      const P = require('./prompts');
      assert.ok(/outro esporte/.test(P.CONFERE_IMAGEM) && /escudo/.test(P.CONFERE_IMAGEM) && /anatomia/.test(P.CONFERE_IMAGEM), 'o prompt cita os erros reais e mantém a anatomia');
    });
  } finally {
    c.buscar = buscarDeVerdade; ft.BANCOS.openverse = openverseDeVerdade; ft.BANCOS.wikimedia = wikiDeVerdade;
    fs.rmSync(pasta, { recursive: true, force: true });
  }
}

// ------------------------------------------------------------------ 🧯 estoque de reserva (22/12/2026: robo/reserva.js e robo/atemporal.js)
async function testesReserva() {
  const rsv = require('./reserva'), at = require('./atemporal'), P = require('./prompts'), pd = require('./producao'), pt = require('./pautas'), s = require('./servicos');
  const cfg = c.lerConfig(), t = (n, f) => { f(); console.log('✅ reserva: ' + n); }, ta = async (n, f) => { await f(); console.log('✅ reserva: ' + n); };
  const cfgA = r.cfgDoFormato(cfg, { formato: 'atemporal' });
  const SLOT = '2026-12-22T15:30:00.000Z', agora = new Date('2026-12-22T17:05:00.000Z');
  const nova = (id, x = {}) => Object.assign({ id, reserva: true, categoria: 'atemporal', status: 'video_aprovado', video: { duracao: 40 }, criada_em: '2026-12-20T10:00:00Z',
    vence_em: '2027-02-01T10:00:00Z', edicao: { nome: 'reserva', texto: 'reserva', publicar_em: null, formato: 'atemporal' }, roteiro: { titulo: 'O tema', cenas: [] }, historico: [] }, x);
  const velha = nova('V261219-9', { criada_em: '2026-12-19T10:00:00Z' });
  const giro = x => Object.assign({ id: 'V261222-1', status: 'aprovada', edicao: { publicar_em: SLOT } }, x);

  t('horário vazio usa a mais antiga; publicado, agendado ou fora da janela não usa', () => {
    const plano = (pautas, quando = agora) => rsv.plano(cfg, pautas, quando);
    assert.deepStrictEqual(plano([nova('V261220-9'), velha]).map(x => [x.slot, x.pauta.id]), [[SLOT, 'V261219-9']]);
    assert.strictEqual(plano([velha, giro({ redes: { instagram: { quando: SLOT } } })]).length, 0, 'já saiu');
    assert.strictEqual(plano([velha, giro({ agendado: agora.toISOString() })]).length, 0, 'está agendado');
    assert.strictEqual(plano([velha, giro()]).length, 1, 'pauta parada sem vídeo não cobre o horário');
    assert.strictEqual(plano([velha], new Date(Date.parse(SLOT) + 30 * 60000)).length, 0, 'cedo demais: a notícia ainda pode sair');
    assert.strictEqual(plano([velha], new Date(Date.parse(SLOT) + 5 * 3600000)).length, 0, 'tarde demais');
    assert.deepStrictEqual(plano([]), [{ slot: SLOT, pauta: null }], 'estoque vazio só fica no log');
    assert.strictEqual(plano([nova('x', { vence_em: '2026-12-21T00:00:00Z' })])[0].pauta, null, 'vencida não sai');
    assert.strictEqual(rsv.plano(Object.assign({}, cfg, { reserva: { ativo: false } }), [velha], agora).length, 0);
  });
  t('só os horários do giro contam, e o despertador é aceito pela Cloudflare', () => {
    assert.deepStrictEqual(rsv.horarios(cfg, agora).map(x => x.slice(11, 16)), ['15:30', '22:00'], 'notícias (12h30) e tática (19h)');
    const d = rsv.despertadores(cfg, new Date('2026-12-22T06:00:00Z'));
    assert.ok(d.length >= 1 && d.every(x => /^V\d{6}-\d+$/.test(x.id)), JSON.stringify(d));
  });
  t('estoque completo não pede mais; em produção também conta; usada vira post normal', () => {
    assert.strictEqual(rsv.faltaReserva(cfg, [1, 2].map(i => nova('a' + i)), agora), true);
    assert.strictEqual(rsv.faltaReserva(cfg, [1, 2, 3].map(i => nova('a' + i, { status: 'aprovada', video: null })), agora), false);
    const p = rsv.usar(nova('a'), SLOT, agora);
    assert.ok(!p.reserva && p.agendado === agora.toISOString() && p.edicao.publicar_em === SLOT && p.edicao.formato === 'atemporal');
    assert.strictEqual(rsv.plano(cfg, [p, velha], agora).length, 0, 'a mesma falha não gasta duas reservas');
  });
  t('na produção a reserva fica por último, e o editor nunca a agenda sozinho', () => {
    const base = { status: 'aprovada', video: null, vence_em: '2027-02-01T10:00:00Z' };
    const fila = pd.filaDeProducao([nova('R', Object.assign({ aprovada_em: '2026-12-20T00:00:00Z' }, base)), Object.assign({ id: 'N', aprovada_em: '2026-12-22T00:00:00Z' }, base)], agora);
    assert.deepStrictEqual(fila.map(p => p.id), ['N', 'R']);
    assert.strictEqual(k.planoDoRevisor(nova('R', { revisor_agendar: agora.toISOString() }), cfg, agora), null);
  });
  t('temas: nunca usados primeiro; barrado espera 30 dias e usado 120', () => {
    const T = [{ tema: 'a' }, { tema: 'b' }, { tema: 'c' }], reg = (tema, data, resultado) => ({ tema, data, resultado });
    const ids = regs => at.escolherTemas(T, regs, agora).map(x => x.tema).join('');
    assert.strictEqual(ids([]), 'abc');
    assert.strictEqual(ids([reg('a', '2026-12-10T00:00:00Z', 'barrada')]), 'bc');
    assert.strictEqual(ids([reg('a', '2026-11-10T00:00:00Z', 'barrada'), reg('b', '2026-11-10T00:00:00Z', 'aprovada')]), 'ca');
    const todos = at.lerTemas();
    assert.ok(todos.length >= 20 && new Set(todos.map(x => x.tema)).size === todos.length);
    for (const x of todos) assert.ok(x.tema && x.busca && cfg.editorias.includes(x.editoria), 'tema com problema: ' + JSON.stringify(x));
  });

  const cenaIA = i => ({ fala: 'Esta é a parte de número ' + ['um', 'dois', 'três', 'quatro', 'cinco'][i] + ', com uma informação nova sobre o tema que todo mundo entende bem.',
    tela: 'Parte *nova*', destaque: 'Regra', contexto: 'o que ela diz', imagens: ['old book'], imagem_ia: 'an old book on a table' });
  const doIA = () => ({ gancho_fala: 'Quase ninguém sabe disso.', gancho_tela: 'A *origem*', partes: [0, 1, 2, 3, 4].map(cenaIA), titulo: 'O tema', descricao: 'Sobre o tema.', pergunta: 'Sabia?', hashtags: ['tema'] });
  const noticias = [{ n: 1, manchete: 'O tema?', assunto: 'O tema?', editoria: cfg.editorias[0], fato: 'x', checagem: { afirmacoes: [] }, fontes: [{ titulo: 'x', trecho: 'y', dominio: 'a.com', url: 'https://a.com' }] }];
  t('roteiro: 4 partes do mesmo tema, com nome próprio e despedida sem dia nem horário', () => {
    const k2 = at.arrumarAtemporal(doIA(), noticias, cfgA);
    assert.strictEqual(k2.cenas.length, 4); assert.strictEqual(k2.serie, 'Curiosidade da bola'); assert.ok(k2.cenas.every(x => x.noticia === 1));
    assert.strictEqual(k2.fechamento_fala || k2.fechamento, r.SERIES.atemporal.fala);
    assert.deepStrictEqual(r.travas(k2, noticias, cfgA).filter(a => /notícia\(s\)|não diz de qual|proibida/.test(a)), []);
    assert.strictEqual(v.cartaoDaCena(cfgA, Object.assign({}, k2.cenas[0], { editoria: 'arbitragem' })), null, 'no estoque, a parte tem foto');
    k2.cenas[2].destaque = 'mil novecentos e cinquenta e q';
    assert.ok(r.travas(k2, noticias, cfgA).some(a => /cena 3: número por extenso/.test(a)), 'destaque por extenso (visto em V261222-2)');
    // caso real V261222-4: o roubo foi "meses antes da Copa"; "meses depois do roubo" ninguém disse
    const F = [Object.assign({}, noticias[0], { checagem: { afirmacoes: [{ status: 'CONFIRMADO', texto: 'O troféu foi roubado meses antes do início da Copa de 1966.' }] } })];
    const tempo = fala => r.travas(Object.assign({}, k2, { cenas: [Object.assign({}, k2.cenas[0], { fala })] }), F, cfgA).filter(a => /não aparece nas matérias: tire/.test(a)).length;
    assert.strictEqual(tempo('Meses depois, um cão chamado Pickles achou a taça.'), 1);
    assert.strictEqual(tempo('A taça sumiu meses antes da Copa.'), 0); assert.strictEqual(tempo('Reunião a cada quarenta e cinco dias.'), 0);
    k2.cenas[2].destaque = 'mil dias'; assert.ok(!r.travas(k2, noticias, cfgA).some(a => /por extenso/.test(a)));
    k2.cenas[1].fala += ' Isso mudou este ano.'; 
    assert.ok(r.travas(k2, noticias, cfgA).some(a => /palavra proibida \(envelhece/.test(a)));
    assert.ok(!r.travas(k2, noticias, cfg).some(a => /envelhece/.test(a)), 'no giro normal "este ano" pode');
    const leg = r.legendaRede({ id: 'x', categoria: 'atemporal', roteiro: k2, noticias });
    assert.ok(/Neste vídeo/.test(leg) && !/Neste giro|Cada notícia/.test(leg), leg);
  });
  t('o que envelhece é barrado; data histórica não', () => {
    for (const x of ['Hoje a taxa é outra', 'neste mês', 'em 2026', 'dois mil e vinte e seis', 'no ano passado', 'na semana que vem']) assert.ok(r.oQueEnvelhece([x]).length, x);
    for (const x of ['em mil novecentos e setenta', 'em 1970', 'quarenta e cinco dias', 'todo ano', 'esta regra vale para todos']) assert.deepStrictEqual(r.oQueEnvelhece([x]), [], x);
  });
  t('a checagem do estoque só perde a exigência de ser recente', () => {
    assert.ok(P.CHECAGEM.includes('e é de fato recente') && !P.CHECAGEM_ATEMPORAL.includes('e é de fato recente') && P.CHECAGEM_ATEMPORAL.includes('continua valendo'));
    assert.strictEqual(cfg.atemporal, undefined, 'o giro normal não muda');
    assert.strictEqual(r.cfgDoFormato(cfg, { edicao: { nome: 'x' } }).atemporal, undefined);
  });
  await ta('busca do estoque sem limite de data; a do giro continua só com notícia recente', async () => {
    const antes = c.buscar, chave = process.env.TAVILY_API_KEY, corpos = []; process.env.TAVILY_API_KEY = 'x';
    c.buscar = async (u, o) => { corpos.push(JSON.parse(o.body)); return { ok: true, status: 200, json: async () => ({ results: [] }), text: async () => '{}' }; };
    try { await s.pesquisar('selic', cfgA); await s.pesquisar('selic', cfg); }
    finally { c.buscar = antes; if (chave === undefined) delete process.env.TAVILY_API_KEY; else process.env.TAVILY_API_KEY = chave; }
    assert.ok(corpos[0].topic === 'general' && !corpos[0].days && !corpos[0].start_date);
    assert.ok(corpos[1].topic === 'news' && (corpos[1].days || corpos[1].start_date));
  });
  await ta('escrever usa o formato do estoque (também quando o editor manda refazer)', async () => {
    const antes = s.gemini; let sistema = '';
    s.gemini = async (_c, sis) => { sistema = sis; return doIA(); };
    try { const k2 = await pt.escrever(cfg, noticias, { nome: 'reserva', publicar_em: null, formato: 'atemporal' }); assert.strictEqual(k2.cenas.length, 4); }
    finally { s.gemini = antes; }
    assert.ok(sistema === P.ROTEIRO_ATEMPORAL.replace(/\{MIN\}/g, 35).replace(/\{MAX\}/g, 75) && !/\{M/.test(sistema));
  });
  await ta('cliques: cobre o horário uma vez só, avisa e marca o despertador', async () => {
    const avisos = [], salvas = [], marcados = [], m = { pautas: [velha, nova('V261220-9')], salvar: p => salvas.push(p.id), avisar: async x => avisos.push(x), buffer: async () => {}, marcar: async id => marcados.push(id) };
    await k.cobrirHorarios(cfg, agora, m); await k.cobrirHorarios(cfg, agora, m);
    assert.deepStrictEqual(salvas, ['V261219-9']); assert.ok(avisos.length === 1 && /sobraram: 1/.test(avisos[0]) && marcados.length);
  });
}

// ------------------------------------------------------------------ estilos visuais (24/12/2026)
{
  const est = require('./estilos'), assertE = require('assert');
  const cfgE = { estilos: { ativo: true, lista: ['natural', 'jornal', 'cordel', 'pixel', 'papel3d'], folga_papel3d_min: 90 } };
  t('estilos: o rodízio só repete depois de passar por todos', () => {
    const lista = ['a', 'b', 'c', 'd'], usados = [];
    for (let i = 0; i < 8; i++) { const e = est.rodizio(lista, usados, 'P' + i); assertE.ok(!usados.slice(0, 3).includes(e), e + ' repetiu cedo'); usados.unshift(e); }
    assertE.strictEqual(new Set(usados.slice(0, 4)).size, 4);
  });
  t('estilos: notícia triste só leva estilo sóbrio, e desligado é sempre natural', () => {
    for (let i = 0; i < 20; i++) assertE.ok(['natural', 'jornal'].includes(est.escolher(cfgE, { id: 'P' + i, texto: 'Acidente deixa dois mortos na estrada' })));
    for (let i = 0; i < 20; i++) assertE.strictEqual(est.escolher({ estilos: { ativo: false, lista: ['pixel'] } }, { id: 'P' + i, texto: 'x' }), 'natural');
  });
  t('estilos: assunto sério (violência, crime, doença, preconceito, desaparecimento, demissão em massa, fome) só leva estilo sóbrio', () => {
    for (const x of ['Homem é baleado no Rio', 'Tiroteio deixa feridos', 'Violência contra a mulher cresce', 'Casos de câncer aumentam', 'Jogador sofre racismo', 'Criança desaparecida', 'Agressão em escola',
      'Empresa demite mil pessoas', 'Fome avança no país', 'Epidemia de dengue', 'Prisão por tráfico', 'Ex-prefeito é preso em Goiás', 'Jovem morre em acidente']) {
      assertE.ok(est.assuntoSerio(x), 'escapou: ' + x);
      for (let i = 0; i < 10; i++) assertE.ok(['natural', 'jornal'].includes(est.escolher({ estilos: { ativo: true, lista: ['bonecos', 'natural', 'quadrinho', 'jornal', 'palco'] } }, { id: 'P' + i, texto: x })));
    }
    for (const x of ['O goleiro cobra o tiro de meta', 'As cabras são presas fáceis para o leão', 'Técnico demitido após a derrota', 'Plantas utilizam a luz', 'O gasto do Senado subiu', 'Remédio para prisão de ventre', ''])
      assertE.ok(!est.assuntoSerio(x), 'barrou à toa: ' + x);
  });
  t('estilos: foto de agência de notícias nunca é redesenhada', () => {
    assertE.strictEqual(est.podeAdaptar({ banco: 'agencias' }), false);
    assertE.strictEqual(est.podeAdaptar({ banco: 'wikimedia' }), true);
    assertE.strictEqual(est.podeAdaptar(null), false);
  });
  t('estilos: o cenário do papel 3D sai do assunto e o crédito avisa que a imagem foi adaptada', () => {
    const { cenarioDe } = require('fabrica/robos/papel3d/papel3d');
    assertE.strictEqual(cenarioDe('Flamengo vence no estádio'), 'estadio');
    assertE.strictEqual(cenarioDe('Dólar cai e juros sobem'), 'dinheiro');
    assertE.strictEqual(cenarioDe('Salário mínimo sobe em janeiro'), 'dinheiro');   // já caiu no mar: "salá" + "rio"
    assertE.strictEqual(cenarioDe('Navio encalha na praia'), 'mar');
    assertE.ok(/imagem adaptada/.test(est.creditoModificado('Autor / CC BY 4.0')));
    assertE.ok(!est.creditoModificado(''));
  });
  t('estilos: a capa do vídeo já começa com a imagem pronta', () => {
    assertE.strictEqual(est.inicioDaSequencia('gancho', { laco: 12, quadros_fps: 12 }, 0), -1);
    assertE.strictEqual(est.inicioDaSequencia('cena', { laco: 12, quadros_fps: 12 }, 3), 3);
  });
}

// ------------------------------------------------------------------ cenas criadas pela fala (24/12/2026): bonecos, palco e peças 3D
{
  const d = require('fabrica/robos/encena/diretor'), est = require('./estilos'), assertC = require('assert');
  const ITENS = [{ fala: 'O salário mínimo sobe para 1.743 reais em janeiro.', tela: 'Salário *sobe*' }, { fala: 'O Flamengo venceu o Santos por 3 a 2 no estádio.', tela: 'Virada' }];
  t('cenas: texto na tela só se estiver no roteiro, e com o acento do roteiro', () => {
    assertC.strictEqual(d.textoDito('SALARIO', ITENS[0], 12), 'Salário'); assertC.strictEqual(d.textoDito('1.743', ITENS[0], 12), '1.743');
    assertC.strictEqual(d.textoDito('salário dobra', ITENS[0], 20), ''); assertC.strictEqual(d.conferirBonecos({ lugar: 'rua', placa: 'GOLPE' }, ITENS[0]).placa, '');
  });
  t('cenas: placar só com times e resultado ditos na fala, na ordem certa', () => {
    const r = d.conferirPecas({ peca: 'placar', lado_a: 'Santos', lado_b: 'Flamengo' }, ITENS[1]);
    assertC.deepStrictEqual([r.casa, r.fora, r.gols[0]], ['FLAMENGO', 'SANTOS', [0, 3, 2]]);
    assertC.strictEqual(d.conferirPecas({ peca: 'placar', lado_a: 'Santos', lado_b: 'Flamengo' }, { fala: 'Ontem o Flamengo perdeu do Santos por 3 a 2.', tela: 'Derrota' }).peca, 'painel');
    assertC.strictEqual(d.conferirPecas({ peca: 'placar', lado_a: 'salário', lado_b: 'janeiro' }, ITENS[0]).peca, 'painel');
  });
  t('cenas: a balança fica equilibrada no canal que não toma partido', () => {
    const it = { fala: 'Você reclama ou aguenta?', tela: '' }, r = { peca: 'balanca', lado_a: 'reclama', lado_b: 'aguenta', pesa: 'a' };
    assertC.strictEqual(d.conferirPecas(r, it, { neutro: true }).pesos, 3); assertC.deepStrictEqual(d.conferirPecas(r, it).pesos, [4, 2]);
  });
  t('cenas: tudo que o diretor pode pedir existe no desenho, e as figuras existem', () => {
    const src = fs.readFileSync(require.resolve('fabrica/robos/encena/bonecos.js'), 'utf8'), palco = fs.readFileSync(require.resolve('fabrica/robos/encena/palco.js'), 'utf8'), kit = fs.readFileSync(require.resolve('fabrica/robos/encena/pecas3d.js'), 'utf8');
    d.LUGARES.concat(d.PAPEIS, d.ACOES, d.HUMORES).forEach(x => assertC.ok(new RegExp('\\b' + x + ':').test(src), x));
    d.CENARIOS.forEach(x => assertC.ok(new RegExp('\\b' + x + ':').test(palco), x)); d.PECAS.forEach(x => assertC.ok(kit.includes('CENAS.' + x + ' ='), x));
    const lugares = src.slice(src.indexOf('const LUGARES')), pecas = [...lugares.matchAll(/tem: \[([^\]]+)\]/g)].flatMap(m => m[1].replace(/'/g, '').split(', ')); pecas.forEach(x => assertC.ok(new RegExp('\\b' + x + '\\(G\\)').test(src), x));
    d.PISTAS.concat([[0, 'rua', 'dia', 'pessoa', 'speech-balloon'], [0, 'rua', 'dia', 'pessoa', 'eyes'], [0, 'rua', 'dia', 'pessoa', 'megaphone'], [0, 'rua', 'dia', 'pessoa', 'newspaper']]).forEach(x => {   // a reserva só pode usar o que existe
      assertC.ok(d.LUGARES.includes(x[1]) && d.CENARIOS.includes(x[2]) && d.PAPEIS.includes(x[3]), String(x)); assertC.strictEqual(d.acharFigura(x[4]), x[4]); });
    ['', 'oi', 'a burocracia quer controlar a sua tela'].forEach(fala => assertC.ok(d.conferirPalco(null, { fala, tela: '' }, 7).elementos.length, fala));
    ['money-bag', 'soccer-ball', 'octopus', 'red-heart'].forEach(x => assertC.strictEqual(d.acharFigura(x), x)); assertC.strictEqual(d.acharFigura('constructor'), '');
  });
  t('cenas: o cartão de texto vira cena só nos estilos que criam; se falhar, o cartão volta', () => {
    const pasta = fs.mkdtempSync(path.join(require('os').tmpdir(), 'cartao-')), novo = () => [[{ arquivo: 'a.jpg' }], [], [], []], cs = () => [null, { icone: 'moeda' }, { desenho: 'tabela' }, null];
    let f = novo(), k = cs();
    assertC.deepStrictEqual(est.cartoesParaCena('jornal', f, k, () => 2, pasta), []); assertC.strictEqual(f[1].length, 0);
    const l = est.cartoesParaCena('palco', f, k, () => 2, pasta);   // o cartão de modelo e a notícia com gráfico, mapa ou placar ficam
    assertC.deepStrictEqual(l, [1]); assertC.deepStrictEqual(f.map(x => x.length), [1, 2, 0, 0]); assertC.notStrictEqual(f[1][0].arquivo, f[1][1].arquivo);
    est.fecharCartoes(l, 'natural', f, k); assertC.deepStrictEqual([f[1], k[1]], [[], { icone: 'moeda' }]);
    est.cartoesParaCena('palco', f, k, () => 1, pasta); est.fecharCartoes(l, 'palco', f, k); assertC.strictEqual(k[1], null); assertC.strictEqual(f[1].length, 1);
  });
  t('cenas: não entram em notícia triste nem quando o editor mandou refazer; a abertura começa do 1º quadro', () => {
    const cfg = { estilos: { ativo: true, lista: ['natural', 'bonecos', 'palco', 'pecas3d'] } };
    for (let i = 0; i < 12; i++) assertC.strictEqual(est.escolher(cfg, { id: 'T' + i, texto: 'Incêndio deixa dois mortos' }), 'natural');
    assertC.strictEqual(est.decidir(cfg, { id: 'P', estilo: 'bonecos', roteiro: {}, revisor_video: { refeitos: 1 } }, '/nao-existe'), 'natural');
    assertC.strictEqual(est.inicioDaSequencia('gancho', { laco: 60, inteira: true }, 0), 0);
  });
}
async function testeCenasSemIA() {
  const d = require('fabrica/robos/encena/diretor'), assertC = require('assert'), ITENS = [{ fala: 'O salário mínimo sobe para 1.743 reais em janeiro.', tela: 'Salário *sobe*' }, { fala: 'O Flamengo venceu o Santos por 3 a 2 no estádio.', tela: 'Virada' }];
    for (const ia of [null, async () => { throw new Error('fora do ar'); }, async () => ({ partes: [{ lugar: 'xis', pessoas: 'oi' }, null] })]) {
      const b = await d.receitas('bonecos', ITENS, { id: 'P1', ia }), p = await d.receitas('palco', ITENS, { id: 'P1', ia }), k = await d.receitas('pecas3d', ITENS, { id: 'P1', ia });
      assertC.deepStrictEqual(b.map(r => r.lugar), ['escritorio', 'estadio']); assertC.ok(b.every(r => r.pessoas.length + r.objetos.length));
      assertC.ok(p.every(r => r.elementos.length && r.elementos[0].entra === 'ja_esta')); assertC.notStrictEqual(p[0].elementos[0].peca, p[1].elementos[0].peca);
      assertC.ok(k.every(r => r.peca === 'painel' && r.linhas.every(l => l.length <= 9)));
    }
  n++; console.log('✅ cenas: sem IA (ou com a IA fora do ar) a cena sai das palavras da fala, e dois assuntos dão cenas diferentes');
}

// ------------------------------------------------------------------ vídeo longo em tela cheia (25/12/2026, robo/longo)
async function testeLongo() {
  const L = require('./longo/longo'), canal = require('./longo/canal'), R = require('./longo/palco-receita'), { dirigir, instrucao } = require('./longo/diretor'), sinc = require('./longo/sincronia');
  const pal = (s, i0, passo = 0.4) => s.split(' ').map((p, i) => ({ p, ini: i0 + i * passo, fim: i0 + i * passo + 0.35 }));
  const CENAS = [{ noticia: 7, editoria: 'x', capitulo: 'Um', tela: 'Um', destaque: '43 *mil*', fala: 'O governo publicou a regra nova na sexta-feira e ela vale para todo o país. A mudança começa em janeiro e segue até o fim do ano que vem.' },
    { noticia: 3, editoria: 'y', capitulo: 'Um título comprido que foi cortado no mei', tela: 'Dois', placar: { competicao: 'Italiano', jogos: [{ mandante: 'Roma', visitante: 'Juventus', gols_mandante: 0, gols_visitante: 3, penaltis: null }] }, fala: 'O segundo assunto da semana foi a chuva forte.' }];
  const reg = { id: 'S1', semana: '19/12 a 25/12', noticias: [], roteiro: { titulo: 'Resumo', cenas: CENAS } };
  const falas = ['A semana começou assim.'].concat(CENAS.map(x => x.fala), ['Até domingo que vem.']);
  const blocos = falas.map((texto, i) => ({ tipo: !i ? 'gancho' : i > CENAS.length ? 'fechamento' : 'cena', cena: i - 1, texto, frases: [{ tela: 'Tela *' + i + '*' }] }));
  const horas = falas.map(f => pal(f, 0)), base = L.linhaDoTempo(blocos, horas.map(h => h[h.length - 1].fim + 0.2), horas, CENAS);
  base.forEach(x => { const cn = x.tipo === 'cena' ? CENAS[x.cena] : null; x.quadro = cn && canal.quadro(cn, reg, {}); x.ficha = canal.ficha(x.tipo, cn, reg, {}); x.papel = cn && cn.papel; x.noticia = cn && cn.noticia; });
  const linha = L.partirCenas(base), caps = L.capitulosDaLinha(linha, ['Um', 'Dois', 'Três']);
  // capítulos na ordem do roteiro; a fala comprida vira mais de uma cena; nenhum segundo se perde; placar e pergunta são do código
  assert.deepStrictEqual(caps.map(x => x.numero), [0, 1, 2, 0]);
  assert.ok(linha.length > base.length); assert.ok(Math.abs(linha.reduce((a, x) => a + x.dur, 0) - base.reduce((a, x) => a + x.dur, 0)) < 0.01);
  const ls = L.lotes(linha, 4); assert.deepStrictEqual([].concat(...ls).sort((a, b) => a - b), linha.map((x, i) => (x.quadro ? -1 : i)).filter(i => i >= 0));
  // o que o canal não usa é recusado pelo código e nem é oferecido à IA
  const conf = e => R.conferirReceita({ cenario: 'sala', elementos: [e] }, 'a lei foi aprovada', { humores: [], proibir: canal.PROIBIR });
  for (const e of [{ especial: 'selo', texto: 'bom' }, { especial: 'balao', texto: 'oi' }, { peca: 'monkey' }, { peca: 'clown-face' }, { peca: 'grinning-face' }]) assert.strictEqual(conf(e).receita.elementos.length, 0, JSON.stringify(e));
  assert.strictEqual(conf({ peca: 'classical-building' }).receita.elementos.length, 1);
  const sis = instrucao([], canal.REGRAS, canal.PROIBIR); assert.ok(sis.includes('REGRAS DESTE CANAL')); assert.ok(!/· selo|· balao|multidao \{|MASCOTE|tentaculos/.test(sis));
  assert.ok(R.temDesenhos() && R.svgDaFigura('judge').includes('<path'), 'os desenhos vêm no próprio repositório');
  // consertos do código: fundo que não é do assunto, objeto atrás do cartão, gente tombando e o "mil" esquecido no contador
  const cons = L.consertar({ cenario: 'laboratorio', elementos: [{ peca: 'busts-in-silhouette', x: 95, tam: 40, quantos: 1, acoes: [{ faz: 'tomba' }] }] }, 'o salário subiu', 0);
  assert.strictEqual(cons.cenario, 'quadro'); assert.ok(50 + (cons.elementos[0].x - 50) * 1.25 - 8 + 20 <= 93); assert.strictEqual(cons.elementos[0].acoes[0].faz, 'balanca');
  assert.strictEqual(L.consertar({ cenario: 'dia', elementos: [{ peca: 'airplane', x: 35, tam: 40, quantos: 1, acoes: [{ faz: 'tomba' }] }] }, 'voo cancelado', 0).elementos[0].acoes[0].faz, 'balanca');
  assert.strictEqual(R.grandeza(265, 'mais de duzentos e sessenta e cinco mil trabalhadores'), 'mil'); assert.strictEqual(R.grandeza(43, 'quarenta e três gols'), '');
  // direção sem internet + página pronta (sem cena em branco)
  const boa = { cenario: 'cidade', elementos: [{ id: 'a', peca: 'classical-building', x: 40, tam: 40 }], passagem: 'onda' }, d = await dirigir({ titulo: 'x', cenas: linha.map(x => ({ fala: x.fala, tela: x.tela })) }, { perguntar: async () => ({ cenas: linha.map(() => JSON.parse(JSON.stringify(boa))) }), humores: [], proibir: canal.PROIBIR });
  assert.strictEqual(d.relatorio.reserva.length, 0);
  const prontas = L.preparar(linha, d.receitas); assert.strictEqual(prontas.filter(x => x.novoCap).length, 2); assert.ok(prontas.every(x => !x.receita.mascote && x.legendas.length));
  assert.ok(L.html(prontas, caps).includes('PALCO.deitar()')); assert.strictEqual(L.cenaDaCapa(prontas).receita.elementos.length, 1);
  assert.strictEqual(sinc.encaixar(['um', 'dois.', 'três'], { ini: 0, fim: 2, pausas: [{ a: 1, b: 1.3 }] }).length, 3);
  // placar exato, escrito pelo código (a IA não toca nele); bicho no lugar de clube não entra
  const pl = prontas.find(x => x.quadro); assert.deepStrictEqual([pl.quadro.jogos[0].gm, pl.quadro.jogos[0].gv, pl.receita.elementos.length], [0, 3, 0]); assert.ok(pl.ficha.fonte.includes('ESPN'));
  for (const p of ['pig-face', 'rooster', 'eagle', 'lion']) assert.strictEqual(conf({ peca: p }).receita.elementos.length, 0, p);
  n++; console.log('✅ vídeo longo em tela cheia: capítulos, cenas, regras do canal e página');
}

// 25/12/2026: nada de tela preta no começo/fim nem de tela parada (VARzeiro teve 14 s parados em notícia sem foto)
async function testeTelaViva() {
  const v = require('./visual'), an = require('./animacao'), video = require('./video');
  assert.ok(!/fade/.test(video.filtroImagem()), 'a imagem não escurece no começo nem no fim');
  let nav; try { nav = await v.abrirNavegador(); } catch (e) { console.log('   (sem Chrome aqui: a tela viva é conferida no GitHub)'); return; }
  try {
    let p = null;   // página nova para cada tela, como na filmagem
    const foto = async t => { await p.evaluate(x => window.setT(x), t); return (await p.screenshot({ clip: { x: 0, y: 0, width: 1080, height: 1300 } })).toString('base64'); };
    const cena = (tipo, dados) => ({ tipo, duracao: 12, inicioGlobal: 0, fotos: [], legendas: [{ inicio: 0, fim: 12, palavras: an.palavrasComTempo('uma fala qualquer', 0, 12) }], dados });
    const abre = async html => { if (p) await p.close(); p = await nav.newPage({ viewport: { width: 1080, height: 1920 } }); await p.setContent(html); await p.waitForFunction(() => document.body.dataset.pronto === '1', null, { timeout: 15000 }); };
    const dados = { tela: 'Título de teste', editoria: 'x', indice: 1, total: 3, rotulo: 'sex, 25/12' };
    await abre(v.htmlAnimado(cena('gancho', dados))); await p.evaluate(() => window.setT(0));
    assert.ok(await p.evaluate(() => [...document.querySelectorAll('.w')].every(w => Number(getComputedStyle(w).opacity) === 1)), 'a abertura nasce com o título na tela');
    for (const html of [v.htmlAnimado(cena('cena', dados)), v.htmlAnimado(cena('fechamento', dados)), v.htmlAnimado(cena('cena', { ...dados, cartao: { icone: 'bola' }, destaque: '2 x 1' })), v.htmlPlacar(cena('cena', { placar: { titulo: 'Jogos', jogos: [{ mandante: 'A', visitante: 'B', gols_mandante: 1, gols_visitante: 0 }] } }))]) { await abre(html); assert.notStrictEqual(await foto(6), await foto(8), 'a tela sem foto continua se mexendo'); }
  } finally { await nav.close(); }
  n++; console.log('✅ vídeo: abertura pronta no quadro 0, sem escurecer e sem tela parada');
}

// 25/12/2026: melhorias que vêm da fábrica (conserto do vídeo, aprender com os números, cortes do resumo)
function testeMelhorias() {
  const rv = require('./revisor'), cfg0 = Object.assign({}, c.lerConfig(), { revisor: 'sozinho' });
  const pauta = refeitos => ({ id: 'X1', status: 'aprovada', roteiro: { cenas: [{ noticia: 1, fala: 'a', tela: 'b' }] }, noticias: [], revisor_video: { refeitos } });
  const res = refazer => ({ checagem: { problemas: [], avisos: refazer, refazer } });
  assert.strictEqual(rv.decidirVideo(pauta(0), res([]), cfg0).acao, 'aprovar');
  const d = rv.decidirVideo(pauta(0), res(['imagem parada por 9,0 s (a partir de 3,0 s)']), cfg0);
  assert.ok(d.acao === 'refazer' && /conserto não resolveu/.test(d.motivos[0]), 'defeito que ficou refaz o vídeo');
  assert.strictEqual(rv.decidirVideo(pauta(1), res(['imagem parada por 9,0 s (a partir de 3,0 s)']), cfg0).acao, 'aprovar', 'só refaz uma vez: depois publica com aviso');
  assert.strictEqual(typeof c.lerConfig().aprender, 'boolean');
  const texto = fs.readFileSync(path.join(__dirname, 'pautas.js'), 'utf8');
  for (const para of ['tema', 'abertura']) assert.ok(texto.includes("licoesDoRobo(c, '" + para + "'"), 'a IA recebe o que rendeu: ' + para);
  assert.strictEqual(typeof require('fabrica/robos/aprender').licoesDoRobo(c, 'tema', { log: () => {} }), 'string');
  assert.ok(Number(c.lerConfig().semana.cortes) >= 0 && require('fabrica/robos/cortes').fazer);
  n++; console.log('✅ melhorias: defeito que sobra refaz uma vez, e a IA recebe o que rendeu no canal');
}

t('tática: vídeo sem lista de imagens é registrado, aprovado e agendado (o erro de 29 e 30/12 travava aqui)', () => {
  const p = { id: 'V261230-2', categoria: 'tatica', status: 'com_video', criada_em: '2026-12-30T19:43:00Z', vence_em: '2026-12-31T05:43:00Z', video: { file_id: 'x', duracao: 29 }, noticias: [], fontes: [],
    edicao: { nome: 'tatica', tipo: 'tatica', publicar_em: '2026-12-30T22:00:00.000Z' }, roteiro: { titulo: 'Como jogava', gancho_fala: 'g', cenas: [1, 2] } };
  const res = { checagem: { duracao: 29.4 }, trilha: { titulo: 'trilha própria' }, imagensPorCena: [] };   // o que o tatica.js devolve
  const reg = pr.registroDoVideo(p, res, '0.7');
  assert.strictEqual(reg.imagens, 0); assert.strictEqual(reg.trilha, null); assert.strictEqual(reg.cenas, 2);
  assert.strictEqual(pr.registroDoVideo(p, { ...res, imagens: ['a', 'b'] }, '1').imagens, 2, 'giro continua contando');
  const quando = '2026-12-30T19:48:10.000Z';
  assert.ok(k.aplicarAcao(p, 'va', '16h48', quando).salvar); assert.strictEqual(p.status, 'video_aprovado');
  p.revisor_agendar = quando;
  assert.ok(JSON.stringify(k.planoDoRevisor(p, cfgReal, [p], new Date(quando))).includes('2026-12-30T22:00:00.000Z'), 'agenda para as 19h');
});
// 27/12/2026: pilotos de tática (pasta confronto/)
t('confronto: 11 de cada lado sem ninguém tapado, destaques existem, falas nos dois idiomas sem placar e votação no fim', () => {
  const { VIDEOS } = require('../confronto/duelo'), T = require('../confronto/times.json');
  const { ELENCO } = require('../confronto/duelo');
  for (const [nome, blocos] of Object.entries(VIDEOS)) {
    const [ta, tb] = ELENCO[nome], camisas = { A: Object.keys(T[ta].jogadores), B: tb ? Object.keys(T[tb].jogadores) : [] };
    assert.strictEqual(blocos[blocos.length - 1].tipo, 'voto', nome + ': o público escolhe o próximo');
    for (const o of blocos[blocos.length - 1].opcoes) assert.strictEqual(o.times.length, nome === 'dois-duelos' ? 2 : 1, nome + ': a votação oferece o mesmo tipo de vídeo (duelo só no duelo)');
    for (const [i, b] of blocos.entries()) {
      const onde = nome + ' bloco ' + i; assert.ok(b.pt && b.en, onde + ' sem fala');
      if (tb) assert.ok(!/\d+ ?[ax] ?\d+|vence|ganha|\bwins?\b/i.test(b.pt + ' ' + b.en), onde + ': duelo não prevê placar nem vencedor');
      for (const q of b.quadros || (b.estado ? [b] : [])) {
        for (const e of [q.estado, q.antes].filter(Boolean)) {
          for (const l in e) assert.deepStrictEqual(Object.keys(e[l]).sort(), camisas[l].slice().sort(), onde);
          const todos = Object.keys(e).flatMap(l => Object.entries(e[l]).map(([n, p]) => [l + n, ...p]));
          for (const [k, a] of todos.entries()) for (const z of todos.slice(k + 1)) assert.ok(Math.abs(a[1] - z[1]) >= 6 || Math.abs(a[2] - z[2]) >= 6, `${onde}: ${a[0]} em cima de ${z[0]}`);
        }
        for (const f of [...(q.olha || []), ...(q.corre || []), ...(q.passe || []), ...(q.ligar || []), q.bola].filter(Boolean)) assert.ok(q.estado[f[0]][f.slice(1)], onde + ': ' + f);
      }
    }
  }
});

t('tática: todo movimento funciona em toda formação (11 em campo, ninguém em cima de ninguém, dentro do campo)', () => {
  const m = require('../confronto/movimentos'), lugares = Object.fromEntries(Array.from({ length: 11 }, (_, i) => [i + 1, i + 1]));
  for (const formacao of Object.keys(m.BASES)) {
    const time = { formacao, lugares };
    assert.deepStrictEqual(m.linhasDe(time).map(l => l.length), formacao.split('-').map(Number), formacao + ': linhas');
    for (const movimento of Object.keys(m.MOVIMENTOS)) for (const lado of ['dir', 'esq']) {
      const b = m.montarBloco(time, { movimento, lado, pt: 'x', en: 'x' }), pos = Object.entries(b.estado.A), onde = [formacao, movimento, lado].join(' ');
      assert.strictEqual(pos.length, 11, onde);
      for (const [n, [x, y]] of pos) assert.ok(x >= 4 && x <= 96 && y >= 4 && y <= 92, onde + ': ' + n + ' fora do campo');
      for (const [i, [n, a]] of pos.entries()) for (const [k, z] of pos.slice(i + 1)) assert.ok(Math.abs(a[0] - z[0]) >= 6 || Math.abs(a[1] - z[1]) >= 6, onde + ': ' + n + ' em cima de ' + k);
    }
  }
  assert.throws(() => m.montarBloco({ formacao: '4-3-3', lugares }, { movimento: 'inventado' }), /não existe/);
});
t('giro: placares de ontem entram no fim, sem duplicar, com os números certos, e a voz lê no máximo 3', () => {
  const pl = require('./placar'), jogo = (id, liga, m, gm, gv, v) => ({ id, liga, competicao: liga === 'bra.1' ? 'Brasileirão' : 'Premier League', inicio: '2026-12-26T1' + id + ':00:00Z', mandante: m, visitante: v, gols_mandante: gm, gols_visitante: gv, penaltis: null });
  const ligas = [{ codigo: 'bra.1', nome: 'Brasileirão' }, { codigo: 'eng.1', nome: 'Premier League' }];
  const jogos = [jogo('1', 'eng.1', 'Arsenal', 3, 2, 'Fulham'), jogo('2', 'bra.1', 'Santos', 1, 0, 'Bahia'), jogo('3', 'eng.1', 'Everton', 0, 0, 'Leeds'), jogo('4', 'eng.1', 'Chelsea', 1, 1, 'Brentford')];
  const p = { noticias: [{ n: 1 }, { n: 2 }], placar_ontem: { dia: '2026-12-26', fonte: 'espn', jogos }, roteiro: { gancho_fala: 'a', fechamento_fala: 'b', cenas: [{ noticia: 2, fala: 'x', tela: 'x' }] } };
  pl.porPlacares(p, { duracao_max_seg: 75, placar: { ligas } }); pl.porPlacares(p, { duracao_max_seg: 75, placar: { ligas } });
  assert.strictEqual(p.roteiro.cenas.length, 2); const cena = p.roteiro.cenas[1];
  assert.strictEqual(cena.noticia, 3); assert.strictEqual(cena.placar.jogos.length, 4); assert.strictEqual(p.limites.duracao_max_seg, 95);
  assert.match(cena.fala, /No Brasileirão: Santos um, Bahia zero\. Na Premier League: Arsenal três, Fulham dois\. Chelsea um, Brentford um\. O outro placar está na tela\./);
  assert.strictEqual(pl.porPlacares({ placar_ontem: null, roteiro: { cenas: [] } }).roteiro.cenas.length, 0);
});

// 22/12/2026: vídeo pronto e aprovado não se perde porque o Telegram caiu
async function testeVideoSemTelegram() {
  testeMelhorias();
  await testeTelaViva();
  await testeLongo();
  await testeCenasSemIA();
  const caiu = async () => { throw new Error('Telegram (sendVideo): sem conexão (fetch failed)'); };
  assert.deepStrictEqual(await c.videoNoTelegram({}, 'v.mp4', true, caiu), {}, 'aprovado pelo editor: o vídeo segue');
  await assert.rejects(c.videoNoTelegram({}, 'v.mp4', false, caiu), /sem conexão/, 'quem aprova é o Igor: sem mensagem não há botão');
  assert.strictEqual((await c.videoNoTelegram({}, 'v.mp4', true, async (m, x, a) => ({ message_id: m === 'sendVideo' && a.video === 'v.mp4' ? 7 : 0 }))).message_id, 7);
  n++; console.log('✅ produção: Telegram fora do ar não joga fora o vídeo aprovado');
}

// 28/12/2026: YouTube pela API primeiro, Buffer de reserva (veio do E Você?)
async function testeYoutubeDireto() {
  const k = require('./cliques'), avisos = [], enviados = [], reg = [];
  const nova = x => Object.assign(pautaTeste(), { id: 'X261226-9', status: 'video_aprovado', video: { duracao: 40 }, vence_em: '2026-12-27T03:00:00Z' }, x);
  const base = { salvar: () => {}, avisar: async t => avisos.push(t), registrar: d => reg.push(d), buscarVideo: async () => ({ arquivo: 'v.mp4' }) };
  const antesJ = c.acrescentarJsonl; c.acrescentarJsonl = () => {};
  try {
    // o YouTube recusado pelo Buffer não impede o TikTok
    let p = nova();
    const buffer = { canais: async () => [{ id: 'y', service: 'youtube', name: 'Y' }, { id: 't', service: 'tiktok', name: 'T' }], linkPublico: async () => 'u',
      criarPost: async d => { if (d.servico === 'youtube') throw new Error('LimitReachedError (1)'); return { id: 'tt' }; } };
    const rec = await k.bufferAutomatico(p, '2026-12-26T22:00:00Z', [{ servico: 'youtube', nome: 'Y' }, { servico: 'tiktok', nome: 'T' }], Object.assign({ buffer }, base));
    assert.deepStrictEqual(rec.map(x => x.servico), ['youtube']); assert.strictEqual(p.buffer_auto.tiktok.id, 'tt'); assert.ok(!p.buffer_auto.youtube);
    // marca o horário; o que já está no Buffer nesse horário fica lá; mudou o horário, sai do Buffer
    p = nova({ buffer_auto: { youtube: { id: 'a', quando: '2026-12-26T15:00:00Z' } } }); const apagados = [], apagar = async id => apagados.push(id);
    assert.strictEqual(await k.marcarYoutube(p, '2026-12-26T15:00:00Z', apagar), false); assert.ok(!p.youtube_pendente);
    assert.strictEqual(await k.marcarYoutube(p, '2026-12-26T22:00:00Z', async () => { throw new Error('caiu'); }), false, 'não apagou: não duplica');
    assert.strictEqual(await k.marcarYoutube(p, '2026-12-26T22:00:00Z', apagar), true); assert.deepStrictEqual(apagados, ['a']);
    // antes da hora não vai; na hora vai uma vez só
    const m = Object.assign({ pautas: [p], publicar: async d => { enviados.push(d); return { id: 'yt1', url: 'https://youtu.be/yt1' }; } }, base);
    await k.enviarYoutube(cfg, new Date('2026-12-26T21:00:00Z'), m); assert.strictEqual(enviados.length, 0);
    await k.enviarYoutube(cfg, new Date('2026-12-26T22:01:00Z'), m); await k.enviarYoutube(cfg, new Date('2026-12-26T22:30:00Z'), m);
    assert.strictEqual(enviados.length, 1); assert.strictEqual(p.redes.youtube.id, 'yt1'); assert.ok(enviados[0].descricao.length > 20);
    assert.strictEqual(reg[0].via, 'youtube_api');
    // API falhou: tenta de novo e, na 3ª, vai pelo Buffer; erro sem jeito vai na 1ª; Buffer recusou, pacote à mão
    const reservas = [], manuais = [];
    const falha = (msg, extra) => Object.assign({}, m, { publicar: async () => { throw new Error(msg); }, pacoteManual: async (pp, qq, redes) => manuais.push(redes),
      reservaBuffer: async pp => { reservas.push(pp.id); return { ok: true }; } }, extra);
    const q = nova({ youtube_pendente: { quando: '2026-12-26T22:00:00Z' } }); avisos.length = 0;
    for (let i = 0; i < 7; i++) await k.enviarYoutube(cfg, new Date('2026-12-26T22:05:00Z'), falha('caiu', { pautas: [q] }));
    assert.strictEqual(reservas.length, 1); assert.ok(!q.youtube_pendente); assert.strictEqual(avisos.length, 2); assert.ok(/Buffer, publicando agora/.test(avisos[1]));
    const q2 = nova({ youtube_pendente: { quando: '2026-12-26T22:00:00Z' } }); reservas.length = 0;
    await k.enviarYoutube(cfg, new Date('2026-12-26T22:05:00Z'), falha('login no Google: 400 invalid_grant', { pautas: [q2] }));
    assert.strictEqual(reservas.length, 1);
    const q3 = nova({ youtube_pendente: { quando: '2026-12-26T22:00:00Z', falhas: 2 } });
    await k.enviarYoutube(cfg, new Date('2026-12-26T22:05:00Z'), falha('caiu', { pautas: [q3], reservaBuffer: async () => ({ ok: false, motivo: 'LimitReachedError' }) }));
    assert.deepStrictEqual(manuais, [['youtube']]);
    assert.ok(k.semJeitoNaApi('envio: 403 quotaExceeded') && !k.semJeitoNaApi('fetch failed'));
    // a reserva de verdade publica agora só o YouTube
    const criados = [], bufOk = Object.assign({}, buffer, { criarPost: async d => { criados.push(d); return { id: 'yb' }; } });
    const res = await k.youtubePeloBuffer(nova(), { buffer_auto: { youtube: 'Y', tiktok: 'T' } }, Object.assign({ buffer: bufOk }, base));
    assert.ok(res.ok); assert.strictEqual(criados.length, 1); assert.strictEqual(criados[0].quando, null);
    // cancelou o agendamento: o YouTube direto também não sai
    const s = nova({ agendado: '2026-12-26T22:00:00Z', youtube_pendente: { quando: '2026-12-26T22:00:00Z' } });
    k.aplicarAcao(s, 'a0', '09h00', '2026-12-26T12:00:00Z'); assert.ok(!s.youtube_pendente);
  } finally { c.acrescentarJsonl = antesJ; }
  n++; console.log('✅ YouTube direto: API primeiro, uma vez só; API recusou → Buffer; Buffer recusou → pacote à mão');
}
async function testeErrosDoAr() { // 31/12/2026: erros achados na conferência dos vídeos do dia (V261231-1 e V261231-2) + marcação de IA na Meta
  const r = require('./regras'), pl = require('./placar'), tt = require('./tatica'), meta = require('./meta');
  const nomes = c.lerConfig().placar.nomes;
  assert.strictEqual(pl.comNomes({ mandante: 'Conventry City', visitante: 'Brentford', gols_mandante: 1 }, nomes).mandante, 'Coventry City');
  const perdida = (ressalvas, fala) => r.ressalvaPerdida({ cenas: [{ noticia: 1, fala }] }, [{ n: 1, checagem: { ressalvas } }]);
  const falta = 'Falta a assinatura final do contrato.';
  assert.ok(/cena 1.*sem fonte/.test(perdida(falta, 'Vasco e São Paulo acertaram o empréstimo do atacante Adson.')[0]));
  assert.deepStrictEqual(perdida(falta, 'Vasco e São Paulo acertaram o empréstimo de Adson. Falta só assinar.'), []);
  assert.deepStrictEqual(perdida('Trata-se de uma sondagem, não de contratação fechada.', 'Rodrigo Caetano foi procurado pelo Atlético.'), []);
  assert.deepStrictEqual(perdida('A duração do contrato aparece em uma fonte só.', 'O Bahia contratou o zagueiro.'), [], 'ressalva sobre fonte não é negócio pendente');
  const fato = tt.efeitoComoFato;
  assert.ok(fato('Júnior virava armador. A Holanda ficava sem saber quem marcar.', 'Holanda 74'));
  assert.ok(!fato('Júnior virava armador. A Holanda ficaria sem saber quem marcar.', 'Holanda 74'));
  assert.ok(!fato('Quando atacava, Júnior saía da lateral.', 'Holanda 74'), 'o jeito de jogar do próprio time é fato');
  // Instagram e Facebook recebem a marcação oficial de IA (sem internet: a Meta é de mentira)
  const arq = require('path').join(require('os').tmpdir(), 'vz-rotulo-' + process.pid + '.mp4'), antes = c.buscar, env = {}, corpos = [];
  for (const [k, v] of [['META_TOKEN', 'teste'], ['IG_USER_ID', ''], ['FB_PAGE_ID', '']]) { env[k] = process.env[k]; process.env[k] = v; }
  require('fs').writeFileSync(arq, 'x');
  c.buscar = async (url, o = {}) => {
    if (o.method === 'POST' && o.body instanceof URLSearchParams) corpos.push([url, o.body]);
    const j = /\/me\?/.test(url) ? { id: 'P', instagram_business_account: { id: 'I' } } : /(media|video_reels)\?/.test(url) ? { data: [] }
      : { id: 'X', video_id: 'V', uri: 'https://envio', upload_url: 'https://envio', status_code: 'FINISHED' };
    return { ok: true, status: 200, json: async () => j };
  };
  try { await meta.publicarInstagram(arq, 'legenda'); await meta.publicarFacebook(arq, 'legenda'); }
  finally { c.buscar = antes; require('fs').rmSync(arq, { force: true }); for (const k of Object.keys(env)) if (env[k] === undefined) delete process.env[k]; else process.env[k] = env[k]; }
  const ia = f => corpos.find(f)[1].get('is_ai_generated');
  assert.strictEqual(ia(([u]) => /\/I\/media$/.test(u)), 'true');
  assert.strictEqual(ia(([, b]) => b.get('upload_phase') === 'finish'), 'true');
  n++; console.log('✅ Coventry certo, ressalva não some da fala, duelo é suposição e a Meta recebe a marcação de IA');
}
require('./teste-redator');   // redator final (29/12/2026)
