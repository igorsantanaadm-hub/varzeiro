// 🧯 Robô VARzeiro — ESTOQUE DE RESERVA (22/12/2026, veio do E Você?)
// O robô mantém vídeos atemporais prontos e aprovados pelo editor (robo/atemporal.js). Um tempo depois do horário do giro ele
// confere: não saiu nem está agendado nada? Sai a reserva mais antiga. Notícia atrasada tem preferência: por isso a espera é longa.
// Regras puras (sem internet, dá para testar). Quem publica são os cliques.
const c = require('./comum');
const ag = require('./agenda');

const MIN = 60000, DIA = 86400000;
function cfgReserva(cfg) {
  return Object.assign({ ativo: false, minimo: 3, espera_min: 90, janela_horas: 4, validade_dias: 45 }, (cfg && cfg.reserva) || {});
}
const noAr = p => !!(p.redes && (p.redes.instagram || p.redes.facebook));
const viva = (p, agora) => !(p.vence_em && Date.parse(p.vence_em) < new Date(agora).getTime());
// prontas para sair, da mais antiga para a mais nova
const prontas = (pautas, agora = new Date()) => pautas.filter(p => p.reserva && p.status === 'video_aprovado' && p.video && !p.agendado && !noAr(p) && viva(p, agora))
  .sort((a, b) => String(a.criada_em).localeCompare(String(b.criada_em)));
// quantas existem, contando as que ainda estão virando vídeo (para não encomendar demais)
const noEstoque = (pautas, agora = new Date()) => pautas.filter(p => p.reserva && p.status !== 'descartada' && !noAr(p) && viva(p, agora)).length;
const faltaReserva = (cfg, pautas, agora = new Date()) => { const r = cfgReserva(cfg); return !!r.ativo && noEstoque(pautas, agora) < r.minimo; };

// os horários dos giros e da tática de um dia (Brasília), em ISO. Placar e fechamento não contam: em dia sem jogo é normal não sair nada.
function horarios(cfg, agora = new Date()) {
  const p = c.partesBR(new Date(agora));
  const textos = ag.edicoes(cfg).filter(e => !e.tipo || ['giro', 'tatica'].includes(e.tipo)).map(e => e.texto);
  return [...new Set(textos)].map(t => { const [hh, mm] = t.split(':').map(Number); return new Date(Date.UTC(p.ano, p.mes - 1, p.dia, hh + 3, mm || 0)).toISOString(); }).sort();
}
// Horário coberto = algo já foi ao ar perto dele, está agendado perto dele, ou a pauta dele está no ar/agendada.
// Só estar pronto NÃO cobre: vídeo parado esperando aprovação é justamente um dos casos em que nada saía.
function coberto(slotIso, pautas, cfg) {
  const s = Date.parse(slotIso), de = s - 90 * MIN, ate = s + cfgReserva(cfg).janela_horas * 60 * MIN;
  const perto = iso => { const t = Date.parse(iso || ''); return t >= de && t <= ate; };
  // reserva que já foi usada neste horário também conta: se a rede recusou a publicação, não adianta gastar as outras
  return pautas.some(p => p.status !== 'descartada' && (p.usada_no_lugar === slotIso || perto(p.agendado) || (p.edicao && p.edicao.publicar_em === slotIso && (noAr(p) || !!p.agendado)) ||
    Object.values(p.redes || {}).some(x => x && perto(x.quando))));
}
// O que fazer agora: [{ slot, pauta }] — pauta null = horário vazio e estoque vazio
function plano(cfg, pautas, agora = new Date()) {
  const r = cfgReserva(cfg), t = new Date(agora).getTime();
  if (!r.ativo) return [];
  const fila = prontas(pautas, agora);
  return horarios(cfg, agora).filter(s => t >= Date.parse(s) + (r.espera_min - 1) * MIN && t <= Date.parse(s) + r.janela_horas * 60 * MIN && !coberto(s, pautas, cfg))
    .map(slot => ({ slot, pauta: fila.shift() || null }));
}
// transforma a reserva na publicação daquele horário (sai já; se a rede falhar, valem as novas tentativas de sempre)
function usar(p, slot, agora = new Date()) {
  const iso = new Date(agora).toISOString();
  delete p.reserva; delete p.revisor_agendar;
  p.usada_no_lugar = slot;
  p.edicao = Object.assign({}, p.edicao, { nome: 'reserva', texto: 'reserva', publicar_em: slot });   // o formato fica
  p.agendado = iso;
  (p.historico = p.historico || []).push({ ts: iso, acao: 'reserva usada no horário de ' + slot });
  return p;
}
// Despertadores: o Worker da Cloudflare só aceita "V" + data + número, então o alarme usa um número que pauta nenhuma alcança
// (9012 = conferência do horário das 12h). Ele só chama os cliques; quem decide é o plano() acima.
function despertadores(cfg, agora = new Date()) {
  const r = cfgReserva(cfg), t = new Date(agora).getTime();
  if (!r.ativo) return [];
  return [0, 1].flatMap(d => horarios(cfg, new Date(t + d * DIA))).map(s => ({ s, quando: Date.parse(s) + r.espera_min * MIN }))
    .filter(x => x.quando > t + MIN && x.quando <= t + DIA)
    .map(x => { const p = c.partesBR(new Date(x.s)), z = n => String(n).padStart(2, '0');
      return { id: 'V' + z(p.ano % 100) + z(p.mes) + z(p.dia) + '-90' + z(p.hora), quando: new Date(x.quando).toISOString() }; });
}
module.exports = { cfgReserva, prontas, noEstoque, faltaReserva, horarios, coberto, plano, usar, despertadores };
