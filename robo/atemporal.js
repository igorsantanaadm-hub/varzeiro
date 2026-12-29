// 🧯 Robô VARzeiro — VÍDEO ATEMPORAL PARA O ESTOQUE (22/12/2026)
// Notícia estraga em horas, então não dá para guardar giro. A reserva é outro formato: "Curiosidade da bola", UM tema que não envelhece,
// em 4 partes. Passa pela MESMA checagem do giro (2 veículos ou 1 fonte oficial), pelo mesmo editor e pela mesma produção.
// Os temas ficam em reserva_temas.yml (dá para editar pelo site do GitHub). Quando ela sai, quem decide é o robo/reserva.js.
// Uso: node robo/atemporal.js → se falta vídeo no estoque, faz UM (workflow "Estoque de reserva").
const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const c = require('./comum');
const r = require('./regras');
const s = require('./servicos');
const P = require('./prompts');
const rsv = require('./reserva');

const ARQ_TEMAS = path.join(c.RAIZ, 'reserva_temas.yml');
const ARQ_REGISTRO = path.join(c.RAIZ, 'dados', 'reserva.jsonl');   // o que já foi tentado: { data, tema, resultado, id, motivo }
const DIA = 86400000, TENTATIVAS = 3, MIN_FATOS = 4;
const EDICAO = () => ({ nome: 'reserva', texto: 'reserva', publicar_em: null, formato: 'atemporal' });

const lerTemas = () => (yaml.load(fs.readFileSync(ARQ_TEMAS, 'utf8')) || {}).temas || [];
// Próximos temas (puro, testável): nunca usados primeiro. Barrado volta só depois de 30 dias; usado, só depois de 120.
function escolherTemas(temas, registros, agora = new Date(), quantos = TENTATIVAS) {
  const ultimo = t => registros.filter(x => x.tema === t.tema).map(x => ({ em: Date.parse(x.data), ok: x.resultado === 'aprovada' })).sort((a, b) => b.em - a.em)[0];
  return temas.map((t, i) => ({ t, i, u: ultimo(t) }))
    .filter(x => !x.u || new Date(agora).getTime() - x.u.em > (x.u.ok ? 120 : 30) * DIA)
    .sort((a, b) => (a.u ? a.u.em : 0) - (b.u ? b.u.em : 0) || a.i - b.i).slice(0, quantos).map(x => x.t);
}

// O código confere o roteiro da IA (puro, testável): 1 tema, até 4 partes, despedida que não fala em dia nem horário
function arrumarAtemporal(k, noticias, cfg = {}) {
  const tema = noticias[0] || {};
  k.cenas = (k.partes || k.cenas || []).slice(0, r.PARTES_ATEMPORAL).map(x => Object.assign({}, x, { noticia: tema.n, editoria: tema.editoria || '' }));
  delete k.partes;
  k = require('./pautas').arrumarRoteiro(k, noticias, r.SERIES.atemporal, r.PARTES_ATEMPORAL, cfg);
  k.formato = 'atemporal';
  return k;
}

async function escreverAtemporal(cfg, noticias, extra) {
  const parte = { type: 'OBJECT', properties: { fala: { type: 'STRING' }, tela: { type: 'STRING' }, destaque: { type: 'STRING' },
    contexto: { type: 'STRING' }, imagens: { type: 'ARRAY', items: { type: 'STRING' } }, imagem_ia: { type: 'STRING' }, imagem_mostra: { type: 'STRING' }, imagem_evita: { type: 'STRING' } },
    required: ['fala', 'tela', 'destaque', 'contexto', 'imagens', 'imagem_ia', 'imagem_mostra', 'imagem_evita'] };
  const schema = { type: 'OBJECT', properties: { gancho_fala: { type: 'STRING' }, gancho_tela: { type: 'STRING' }, partes: { type: 'ARRAY', items: parte },
    titulo: { type: 'STRING' }, descricao: { type: 'STRING' }, pergunta: { type: 'STRING' }, hashtags: { type: 'ARRAY', items: { type: 'STRING' } } },
    required: ['gancho_fala', 'gancho_tela', 'partes', 'titulo', 'descricao', 'pergunta', 'hashtags'] };
  const pedido = 'TEMA: ' + noticias[0].manchete + '\nFECHAMENTO FIXO (já incluído pelo sistema, conte no tempo): "' + r.SERIES.atemporal.fala + '"\n\n' +
    require('./pautas').blocoNoticias(noticias) + (extra ? '\n\n' + extra : '');
  const sistema = P.ROTEIRO_ATEMPORAL.replace(/\{MIN\}/g, cfg.duracao_min_seg).replace(/\{MAX\}/g, cfg.duracao_max_seg);
  return arrumarAtemporal(await s.gemini(cfg, sistema, pedido, schema, 0.6, 'Roteiro atemporal'), noticias, cfg);
}

// Um tema → pauta aprovada pelo editor, ou { motivo } se não passou. Erro de IA ou de busca sobe (o tema não é queimado).
async function tentar(cfg, tema, agora) {
  const pt = require('./pautas'), rv = require('./revisor');
  const x = { titulo: tema.tema, assunto: tema.busca || tema.tema, editoria: tema.editoria, nota: 10, veiculo: '', link: '' };
  const fontes = await pt.pesquisarNoticia(cfg, x);
  if (!fontes.length) return { motivo: 'não achei fonte' };
  const k = await pt.checar(cfg, x, fontes);
  if (k.veredito !== 'PASSA') return { motivo: 'checagem: ' + k.motivo };
  const confirmados = k.afirmacoes.filter(a => a.status === 'CONFIRMADO').length;
  if (confirmados < MIN_FATOS) return { motivo: 'só ' + confirmados + ' fato(s) confirmado(s); preciso de ' + MIN_FATOS };
  x.veiculo = r.nomeVeiculo(fontes[0].dominio); x.link = fontes[0].url;
  const noticias = [Object.assign(pt.noticiaAprovada(x, k, fontes), { n: 1 })];
  const edicao = EDICAO(), roteiro = await pt.escrever(cfg, noticias, edicao);
  const iso = agora.toISOString(), id = c.novoId(pt.proximoNumero(agora), agora);
  const pauta = { id, criada_em: iso, status: 'aguardando', categoria: 'atemporal', reserva: true, edicao,
    vence_em: new Date(agora.getTime() + rsv.cfgReserva(cfg).validade_dias * DIA).toISOString(),
    tema: tema.tema, noticias, noticias_fora: [], roteiro, duracao_estimada: r.estimarDuracao(roteiro),
    alertas: r.travas(roteiro, noticias, cfg).concat(await pt.revisar(cfg, roteiro, noticias)),
    historico: [{ ts: iso, acao: 'criada para o estoque de reserva' }] };
  // sem "descartes_edicao": aqui o editor nunca aprova "com o que tem". Na dúvida, tenta outro tema.
  const d = await rv.revisarPauta(cfg, pauta);
  if (d.acao !== 'aprovar') return { motivo: 'editor: ' + (d.motivos || []).join(' · ').slice(0, 300) };
  // a IA da revisão fora do ar deixaria passar só com as travas do código: para o giro serve, para o estoque não há pressa
  if ((d.avisos || []).some(a => /IA da revisão não respondeu/i.test(a))) throw new Error('a IA da revisão não respondeu');
  return { pauta };
}

async function principal() {
  try {
    const base = c.lerConfig(), agora = new Date(), pt = require('./pautas'), rv = require('./revisor');
    if (rv.modo(base) !== 'sozinho') { c.log('o editor não está no modo "sozinho": o estoque não é feito'); return; }
    if (!rsv.faltaReserva(base, pt.lerPautas(), agora)) { c.log('estoque de reserva completo (ou desligado): nada a fazer'); return; }
    const cfg = r.cfgDoFormato(base, EDICAO()), registro = o => c.acrescentarJsonl(ARQ_REGISTRO, Object.assign({ data: agora.toISOString() }, o));
    const temas = escolherTemas(lerTemas(), c.lerJsonl(ARQ_REGISTRO), agora);
    if (!temas.length) { await c.telegram('🧯 VARzeiro: acabaram os temas do estoque de reserva. Acrescente alguns em reserva_temas.yml.'); return; }
    for (const tema of temas) {
      c.log('reserva: tentando "' + tema.tema + '"');
      const { pauta, motivo } = await tentar(cfg, tema, agora);
      if (!pauta) { c.log('  não passou: ' + motivo); registro({ tema: tema.tema, resultado: 'barrada', motivo: String(motivo).slice(0, 300) }); continue; }
      const res = require('./cliques').aplicarAcao(pauta, 'ap', c.horaBR(), agora.toISOString());
      if (!res.salvar) throw new Error('a pauta não aceitou a aprovação: ' + res.aviso);
      pauta.historico.push({ ts: new Date().toISOString(), acao: 'aprovada pelo agente revisor' });
      c.salvarJson(path.join(c.ARQ.pautas, pauta.id + '.json'), pauta);
      registro({ tema: tema.tema, resultado: 'aprovada', id: pauta.id });
      // os fatos aprovados ficam no registro; a memória de assuntos (temas) não: senão o giro evitaria a notícia do mesmo tema
      for (const reg of res.registros || []) if (reg.arquivo === 'noticias') c.acrescentarJsonl(c.ARQ.noticias, reg.dados);
      if (!(await c.dispararWorkflow('producao.yml', {}))) c.log('não consegui chamar a produção: a próxima rodada dos cliques chama');
      c.log('🧯 ' + pauta.id + ' aprovada para o estoque: ' + pauta.roteiro.titulo);
      return;
    }
    c.log('nenhum dos ' + temas.length + ' temas passou hoje; amanhã tenta outros');
  } catch (e) {
    // sem estoque novo hoje não é urgente: tenta de novo amanhã
    await c.avisarErro('estoque de reserva', e);
    process.exitCode = 1;
  }
}

module.exports = { escolherTemas, arrumarAtemporal, escreverAtemporal, lerTemas, principal };
if (require.main === module) principal();
