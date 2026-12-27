// 🕗 Agenda de publicação (Instagram e Facebook) — regras puras, sem internet (dá para testar).
// Baseado no Robô Jararaca. Fuso de Brasília: UTC−3 o ano todo (o Brasil não tem mais horário de verão).
const c = require('./comum');

const MAX_DIAS = 60;
const DIAS_CURTOS = { dom: 0, seg: 1, ter: 2, qua: 3, qui: 4, sex: 5, sab: 6 };

// data em Brasília (ano, mês, dia) + hora:minuto → ISO em UTC
const emBR = (ano, mes, dia, hora, min) => new Date(Date.UTC(ano, mes - 1, dia, hora + 3, min, 0));

// "07:30" e "18:30": hoje, ou amanhã se já passou
function quandoHora(hora, agora = new Date(), minuto = 0) {
  const p = c.partesBR(agora);
  let d = emBR(p.ano, p.mes, p.dia, hora, minuto);
  if (d.getTime() <= agora.getTime() + 60000) d = new Date(d.getTime() + 86400000);
  return d.toISOString();
}

// As edições do config.yml, em ordem de horário de publicação:
// [{ nome: 'dia', tipo: 'giro', hora: 12, minuto: 30, texto: '12:30', largada: { hora: 10, minuto: 37, texto: '10:37' }, atraso_max_min, ... }]
// tipo: "giro" (notícias do dia), "placar" (resultados de ontem) "fechamento" (resultados da noite, só jogos encerrados) ou "tatica" (robo/tatica.js).
// Sem "largada" no config, a rodada começa 2 h antes da publicação. "atraso_max_min": até quantos minutos DEPOIS do
// horário da edição uma rodada atrasada ainda vale (a edição sai na hora, sem pular para o dia seguinte).
const ATRASO_PADRAO = { tatica: 180, giro: 180, placar: 120, fechamento: 40 };
const hm = (txt, padrao) => {
  const [h, m] = String(txt || padrao).split(':').map(Number);
  return { hora: h, minuto: m || 0, texto: String(txt || padrao) };
};
function edicoes(cfg) {
  const lista = (cfg.edicoes || [{ nome: 'manhã', publica: '07:30' }, { nome: 'noite', publica: '18:30' }]).map(e => {
    const pub = hm(e.publica, '07:30');
    const tipo = ['placar', 'fechamento', 'tatica'].includes(e.tipo) ? e.tipo : 'giro';
    const larg = e.largada ? hm(e.largada) : (() => { const t = (pub.hora * 60 + pub.minuto - 120 + 1440) % 1440;
      return { hora: Math.floor(t / 60), minuto: t % 60, texto: String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0') }; })();
    return Object.assign({}, e, { nome: String(e.nome || ''), tipo, hora: pub.hora, minuto: pub.minuto, texto: pub.texto, largada: larg,
      atraso_max_min: Number.isFinite(e.atraso_max_min) ? e.atraso_max_min : ATRASO_PADRAO[tipo] });
  });
  return lista.sort((a, b) => a.hora * 60 + a.minuto - (b.hora * 60 + b.minuto));
}

// Horários em que a recepção da Cloudflare acorda o robô (Brasília), sem repetir: largadas + repescagens de cada edição.
// 11/12/2026: as repescagens ficavam só no cron do GitHub, que às vezes nem roda; a rodada das 10h37 travou e o giro não saiu.
// Uma repescagem cai na edição da largada mais recente (edicaoDaRodada); se o vídeo já existe, a rodada só confere e para.
function largadas(cfg) {
  if (Array.isArray(cfg.largadas) && cfg.largadas.length && !(cfg.edicoes || []).some(e => e.largada)) return cfg.largadas.map(String);
  const horas = [];
  for (const e of edicoes(cfg)) horas.push(e.largada.texto, ...(Array.isArray(e.repescagens) ? e.repescagens.map(String) : []));
  return [...new Set(horas.filter(h => /^([01]\d|2[0-3]):[0-5]\d$/.test(h)))].sort();
}

// Uma edição num dia: largada (começo da rodada) e publicação, em milissegundos. A publicação é no mesmo dia da largada
// (ou no dia seguinte, se o horário dela for mais cedo que o da largada: ex. largada 23h20, publica 0h10).
function ocorrencia(e, p, dia) {
  const larg = emBR(p.ano, p.mes, p.dia, e.largada.hora, e.largada.minuto).getTime() + dia * 86400000;
  let pub = emBR(p.ano, p.mes, p.dia, e.hora, e.minuto).getTime() + dia * 86400000;
  if (pub < larg) pub += 86400000;
  return { larg, pub };
}
const instancia = (e, pub) => ({ nome: e.nome, tipo: e.tipo, texto: e.texto, publicar_em: new Date(pub).toISOString() });

// A qual edição pertence uma rodada feita agora? (corrigido em 07/12/2026)
// Antes: "a próxima edição a mais de 20 min" — uma rodada que atrasava (ou rodava ao meio-dia) caía na edição do DIA SEGUINTE.
// Agora: a edição cuja LARGADA foi a mais recente (até 15 min antes dela, por causa do relógio) e cujo horário ainda não
// passou mais do que "atraso_max_min". Rodada atrasada continua na edição dela (o revisor publica na hora, se ainda valer).
// nomeForcado (botão "Run workflow" com a edição escolhida): essa edição, hoje (ou amanhã, se a de hoje já passou do limite).
// Devolve { nome, tipo, texto, publicar_em (ISO) } ou null (nenhuma edição para esta hora).
function edicaoDaRodada(cfg, agora = new Date(), nomeForcado = '') {
  const p = c.partesBR(agora), t = agora.getTime();
  const lista = edicoes(cfg);
  if (nomeForcado) {
    const e = lista.find(x => x.nome === nomeForcado || x.tipo === nomeForcado);
    if (!e) return null;
    for (const dia of [-1, 0, 1]) {
      const o = ocorrencia(e, p, dia);
      if (o.pub + e.atraso_max_min * 60000 >= t && o.larg - 18 * 3600000 <= t) return instancia(e, o.pub);
    }
    return null;
  }
  let melhor = null;
  for (const dia of [-1, 0]) for (const e of lista) {
    const o = ocorrencia(e, p, dia);
    if (o.larg - 15 * 60000 <= t && t <= o.pub + e.atraso_max_min * 60000 && (!melhor || o.larg > melhor.larg)) melhor = { e, larg: o.larg, pub: o.pub };
  }
  return melhor ? instancia(melhor.e, melhor.pub) : null;
}

// As próximas edições de um tipo (hoje, amanhã…), em ordem, ainda dentro do horário (para o /pauta escolher o giro)
function proximas(cfg, agora = new Date(), tipo = 'giro', quantas = 3) {
  const p = c.partesBR(agora), saida = [];
  for (let dia = 0; dia <= 3 && saida.length < quantas; dia++) for (const e of edicoes(cfg).filter(x => x.tipo === tipo)) {
    const o = ocorrencia(e, p, dia);
    if (o.pub + e.atraso_max_min * 60000 >= agora.getTime() && saida.length < quantas) saida.push(instancia(e, o.pub));
  }
  return saida;
}

// Próximo horário de edição que ainda não tem outro vídeo agendado
function proximoLivre(cfg, ocupados = [], agora = new Date()) {
  const usados = new Set(ocupados.map(iso => new Date(iso).toISOString()));
  const p = c.partesBR(agora);
  for (let i = 0; i <= MAX_DIAS; i++) {
    for (const e of edicoes(cfg)) {
      const d = new Date(emBR(p.ano, p.mes, p.dia, e.hora, e.minuto).getTime() + i * 86400000);
      if (d.getTime() > agora.getTime() + 10 * 60000 && !usados.has(d.toISOString())) return d.toISOString();
    }
  }
  return null;
}

// Horário escrito: "19h", "19:30", "hoje 21h", "amanhã 8h", "sex 18h30", "22/11 9h", "22/11/2026 09:00".
// Sem dia: hoje, ou amanhã se a hora já passou. Dia da semana: a próxima vez que ele cair.
// Devolve { iso } ou { erro } (o erro vai direto para o Telegram, então é escrito para gente).
function interpretarHorario(texto, agora = new Date()) {
  let t = String(texto || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
  const p = c.partesBR(agora);
  let ano = p.ano, mes = p.mes, dia = p.dia, regra = 'livre';
  const dm = t.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?\b/);
  if (dm) {
    dia = Number(dm[1]); mes = Number(dm[2]);
    if (dm[3]) ano = Number(dm[3].length === 2 ? '20' + dm[3] : dm[3]);
    regra = 'data'; t = t.replace(dm[0], ' ');
  } else if (/\bhoje\b/.test(t)) regra = 'hoje';
  else if (/\bamanha\b/.test(t)) regra = 'amanha';
  else {
    const ds = t.match(/\b(dom|seg|ter|qua|qui|sex|sab)[a-z-]*/);
    if (ds) { regra = 'semana:' + DIAS_CURTOS[ds[1]]; t = t.replace(ds[0], ' '); }
  }
  const hm = t.match(/\b(\d{1,2})\s*(?:h|:)\s*(\d{2})?\b/);
  if (!hm) return { erro: 'não achei a hora. Escreva com "h" ou ":", por exemplo "19h", "18h30" ou "sex 9:15".' };
  const hora = Number(hm[1]), min = Number(hm[2] || 0);
  if (hora > 23 || min > 59) return { erro: 'hora inválida: ' + hm[0].trim() };
  let d = emBR(ano, mes, dia, hora, min);
  if (regra === 'data') {
    const chk = new Date(Date.UTC(ano, mes - 1, dia));
    if (chk.getUTCMonth() !== mes - 1 || chk.getUTCDate() !== dia) return { erro: 'data inválida: ' + dm[0] };
  }
  if (regra === 'amanha') d = new Date(d.getTime() + 86400000);
  if (regra === 'livre' && d <= agora) d = new Date(d.getTime() + 86400000);
  if (regra.startsWith('semana:')) {
    const alvo = Number(regra.split(':')[1]);
    let mais = (alvo - p.semana + 7) % 7;
    if (mais === 0 && d <= agora) mais = 7;
    d = new Date(d.getTime() + mais * 86400000);
  }
  if (d.getTime() <= agora.getTime() + 60000) return { erro: 'esse horário já passou (' + diaHoraBR(d.toISOString()) + ').' };
  if (d.getTime() > agora.getTime() + MAX_DIAS * 86400000) return { erro: 'só dá para agendar até ' + MAX_DIAS + ' dias à frente.' };
  return { iso: d.toISOString() };
}

// "qui., 26/11, 19:00"
const diaHoraBR = iso => new Intl.DateTimeFormat('pt-BR', { timeZone: c.FUSO, weekday: 'short', day: '2-digit', month: '2-digit',
  hour: '2-digit', minute: '2-digit' }).format(new Date(iso));

module.exports = { quandoHora, edicoes, largadas, edicaoDaRodada, proximas, proximoLivre, interpretarHorario, diaHoraBR, MAX_DIAS };
