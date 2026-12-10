// 🔑 Robô VARzeiro — CONFERÊNCIA DIÁRIA DO TOKEN DA META (21h37)
// 07/12/2026 (pedido do Igor): o resumo noturno no Telegram foi desligado. Sobrou só o alerta que importa:
// se o META_TOKEN estiver vencido, inválido ou com data para vencer, avisa (lição do Sabia: venceu sem ninguém
// perceber até a publicação falhar). Token bom = nenhuma mensagem.
const c = require('./comum');

// O que dizer sobre o token (puro, testável): null = está tudo certo, não manda nada
function avisoToken(v) {
  if (v && v.valido && v.nunca) return null;
  return '🔑 VARzeiro — ' + require('./meta').textoValidade(v);
}

async function principal() {
  try {
    if (!process.env.META_TOKEN) { c.log('sem META_TOKEN: nada a conferir'); return; }
    const v = await require('./meta').validadeToken();
    const aviso = avisoToken(v);
    c.log(aviso || 'token da Meta ok (nunca expira)');
    if (aviso) await c.telegram(aviso);
  } catch (e) {
    await c.avisarErro('conferência do token da Meta', e);
    process.exit(1);
  }
}

module.exports = { avisoToken };

// roda só depois de exportar: assim um módulo que pede este de volta (require circular) já acha as funções
if (require.main === module) principal();
