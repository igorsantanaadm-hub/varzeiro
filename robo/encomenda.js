// 📝 Robô VARzeiro — PAUTA SOB ENCOMENDA (03/12/2026)
// Você manda o fato (pelo /pauta no Telegram ou pelo botão "Run workflow" do GitHub) e o robô faz com ele o MESMO caminho
// de uma manchete do RSS: triagem (nota da linha editorial) → pesquisa → checagem em 2 veículos (regras.js → aplicarRegras).
// O VARzeiro faz 1 giro por dia com 3 a 5 notícias, então o pedido NÃO vira um vídeo à parte: se passar na checagem,
// vira notícia OBRIGATÓRIA no próximo giro (pautas.js), onde o roteiro, as travas e o editor (revisor.js) tratam ela
// igual às outras (na dúvida, fica de fora). As regras não afrouxam: se não passar, o robô explica o motivo no Telegram.
// Notícia estraga: o pedido vale X horas (config.yml → janela_horas_extra, a mesma idade máxima de uma manchete no giro).
//
// Roda em dois tempos (workflow "Pauta sob encomenda"):
//   node robo/encomenda.js           → checa e grava dados/encomendas/<id>.json
//   (o workflow salva no GitHub)
//   node robo/encomenda.js --enviar  → manda o resultado no Telegram. Só depois de salvar: o aviso nunca promete o que não ficou gravado.
const fs = require('fs');
const path = require('path');
const c = require('./comum');
// Vigia de riscos (10/12/2026): a encomenda roda fora da fila "dados" e não salva a pasta dados/; por isso não
// grava dados/cotas.json (senão o arquivo ficaria alterado no meio do git pull). O gasto dela não entra na conta.
if (require.main === module) require('./cotas').CONFIG.ligado = false;   // só quando a encomenda é o programa (cliques e pautas também carregam este arquivo)
const r = require('./regras');
const s = require('./servicos');
const P = require('./prompts');
const ag = require('./agenda');
const pautas = require('./pautas');

const LIMITE = 500;   // tamanho máximo do pedido (caracteres)

// Limpa o texto do pedido. Devolve '' se não sobrou nada.
function limparPedido(texto) {
  return String(texto || '').replace(/\s+/g, ' ').trim().slice(0, LIMITE);
}

// ID do pedido: E<AAMMDD>-<n> (ex.: E261203-1). Nunca repete: olha os arquivos que já existem na pasta.
function novoIdEncomenda(agora = new Date(), existentes = []) {
  const prefixo = c.novoId(0, agora).replace(/^V/, 'E').replace(/-0$/, '-');
  let maior = 0;
  for (const a of existentes) if (a.startsWith(prefixo)) maior = Math.max(maior, parseInt(a.slice(prefixo.length), 10) || 0);
  return prefixo + (maior + 1);
}
const arquivosDaPasta = () => fs.existsSync(c.ARQ.encomendas) ? fs.readdirSync(c.ARQ.encomendas) : [];

// Até quando o pedido pode entrar num giro (puro, testável)
const venceEm = (cfg, agora = new Date()) => new Date(agora.getTime() + (cfg.janela_horas_extra || 24) * 3600000).toISOString();

// Em qual edição o pedido deve entrar: o próximo GIRO (as edições de placar não levam notícia) que ainda não foi
// montado (puro, testável). 07/12/2026: antes usava edicaoDaRodada, que agora só responde na hora da largada.
function proximaEdicao(cfg, agora, todasPautas) {
  return ag.proximas(cfg, agora, 'giro', 3).find(e => !pautas.jaTemGiro(todasPautas, e)) || null;
}

// Texto do aviso no Telegram (puro, testável)
function textoAviso(e, edicao) {
  const cab = '📝 Pauta sob encomenda: "' + e.pedido.slice(0, 200) + '" (' + e.id + ')\n';
  if (e.status !== 'pendente') return cab + '❌ Não passou, então não entra no giro.\nMotivo: ' + e.motivo +
    '\n\nSe quiser, mande de novo com o fato do jeito que as matérias contam (quem, o quê, placar), com /pauta.';
  const k = e.noticia.checagem;
  const veic = r.fontesUsadas(k, e.noticia.fontes).map(f => r.nomeVeiculo(f.dominio));
  // o giro é montado umas 2 h antes da publicação: se o pedido vence antes disso, avisa já
  const cedo = edicao && Date.parse(edicao.publicar_em) - 2 * 3600000 >= Date.parse(e.vence_em);
  return cab + '✅ Passou na checagem: ' + k.fato_central + (veic.length ? ' (' + [...new Set(veic)].join(', ') + ')' : '') +
    (cedo ? '\n⚠️ Mas vence (' + ag.diaHoraBR(e.vence_em) + ') antes do próximo giro (' + ag.diaHoraBR(edicao.publicar_em) + '): não vai dar tempo de entrar.'
      : '\nEntra como notícia obrigatória no próximo giro' + (edicao ? ' (' + ag.diaHoraBR(edicao.publicar_em) + ')' : '') +
        '. O editor revisa como as outras (na dúvida, fica de fora). Vale até ' + ag.diaHoraBR(e.vence_em) + '.');
}

// ------------------------------------------------------------------ 1º tempo: checar e gravar
async function montar() {
  const cfg = c.lerConfig();
  const pedido = limparPedido(process.env.PAUTA);
  if (!pedido) { await c.telegram('⚠️ Pauta sob encomenda: o pedido veio vazio. Ex.: /pauta Palmeiras anuncia novo técnico'); return; }
  const agora = new Date();
  const e = { id: novoIdEncomenda(agora, arquivosDaPasta()), pedido, origem: process.env.ORIGEM || 'github',
    pedida_em: agora.toISOString(), vence_em: venceEm(cfg, agora), avisado: false };
  const barrar = motivo => { Object.assign(e, { status: 'barrada', motivo }); c.log('barrada: ' + motivo); };
  let passo = 'entender o pedido';
  try {
    c.log('pedido ' + e.id + ': ' + pedido);
    const resp = await s.gemini(cfg, P.ENCOMENDA, 'PEDIDO DO DONO DO CANAL: ' + pedido,
      { type: 'OBJECT', properties: { manchete: { type: 'STRING' } }, required: ['manchete'] }, 0.3, 'Encomenda');
    // o pedido vira uma "manchete" no mesmo formato das do RSS e segue o mesmo caminho
    const x = { id: 1, titulo: String(resp.manchete || pedido).trim().slice(0, 200), veiculo: 'pedido do Igor', link: '', data: agora.getTime() };
    e.manchete = x.titulo;
    c.log('→ ' + x.titulo);
    if (r.ehSondagem(x.titulo)) barrar('é sondagem ("procurado", "interesse", "pode ser"): só entra quando o clube anunciar ou acertar');
    if (r.ehLance(x.titulo)) barrar('é sobre um lance ou golaço: sem a imagem do lance (direitos de transmissão) não dá para mostrar');
    else if (r.naoENoticia(x.titulo)) barrar('parece não-notícia (palpite, aposta, vídeo de melhores momentos…), que o giro não aceita');
    else {
      passo = 'triagem';
      // os pedidos que já estão na fila contam como "já usados": o mesmo fato não entra 2 vezes
      const usados = pautas.assuntosUsados(cfg).concat(pautas.separarEncomendas(pautas.lerEncomendas(), agora).validas
        .map(p => p.noticia.assunto + ' ' + p.noticia.manchete));
      const [escolhida] = await pautas.triagem(cfg, [x], usados);
      if (!escolhida) barrar('a triagem deu nota ' + (x.nota != null ? x.nota : '?') + ' de 10 (o mínimo é 5). Especulação ("sonda", "interesse"), ' +
        'opinião, outro esporte, futebol feminino ou fato que já saiu num giro recente (ou já está na fila) não entram.');
      else {
        passo = 'pesquisa';
        const fontes = await pautas.pesquisarNoticia(cfg, x);
        if (!fontes.length) barrar('não achei matéria sobre isso nos veículos (redes sociais e fóruns não contam).');
        else {
          passo = 'checagem';
          const k = await pautas.checar(cfg, x, fontes);
          if (k.veredito !== 'PASSA') barrar('a checagem não confirmou. ' + k.motivo + (k.ressalvas ? '\nO que as matérias dizem: ' + k.ressalvas : ''));
          else Object.assign(e, { status: 'pendente', noticia: pautas.noticiaAprovada(x, k, fontes) });
        }
      }
    }
    c.salvarJson(path.join(c.ARQ.encomendas, e.id + '.json'), e);
    c.log('pedido ' + e.id + ' gravado (' + e.status + '); o aviso vai para o Telegram depois de salvar no GitHub');
  } catch (err) {
    await c.avisarErro('pauta sob encomenda — ' + passo, new Error(err.message + '\nO pedido "' + pedido.slice(0, 200) + '" não foi checado: mande /pauta de novo mais tarde.'));
    process.exitCode = 1;
  }
}

// ------------------------------------------------------------------ 2º tempo: mandar no Telegram
async function enviar() {
  const cfg = c.lerConfig();
  const edicao = proximaEdicao(cfg, new Date(), pautas.lerPautas());
  for (const e of pautas.lerEncomendas().filter(p => p.avisado === false)) {
    try {
      await c.telegram(textoAviso(e, edicao));
      e.avisado = true;
      pautas.salvarEncomenda(e);
    } catch (err) {
      await c.avisarErro('pauta sob encomenda — Telegram (' + e.id + ')', err);
      process.exitCode = 1;
    }
  }
}

module.exports = { limparPedido, LIMITE, novoIdEncomenda, venceEm, proximaEdicao, textoAviso };

// roda só depois de exportar: assim um módulo que pede este de volta (require circular) já acha as funções
if (require.main === module) (process.argv.includes('--enviar') ? enviar() : montar());
