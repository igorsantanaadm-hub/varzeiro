# ⚽ Robô VARzeiro

As notícias e os resultados do futebol em vídeos curtos, checados em 2 veículos, com humor de resenha e sem torcer.
Três edições por dia: **8h** placar de ontem · **12h30** giro das notícias · **23h50** fechamento da noite (só em dia de jogo).
Os placares vêm da API pública da ESPN, em cartões só com texto (sem escudo).

1. **10h37** — o robô lê o Google News de esportes, a IA escolhe o que o torcedor quer saber (resultados, mercado da bola,
   arbitragem, seleção…) e cada notícia é checada em 2 veículos independentes (ou fonte oficial).
2. De 3 a 5 notícias viram um roteiro de 30 a 75 s, na ordem de impacto.
3. O **editor automático** (`robo/revisor.js`) confere o roteiro, manda produzir, assiste o vídeo e agenda para **12h30**:
   Instagram e Facebook pela Meta, YouTube e TikTok pelo Buffer. O Igor só recebe os avisos no Telegram.
4. **Pauta sob encomenda**: `/pauta <fato>` no Telegram (ou Actions → "Pauta sob encomenda"). O robô checa na hora pelo mesmo
   caminho; se passar, vira notícia obrigatória no próximo giro (vale 24 h); se não, explica o motivo.

Para ligar: `docs/configurar.md`. Regras e arquitetura: `CLAUDE.md`. Cotas grátis: `docs/custos.md`.

Testes (sem internet e sem chaves): `npm test`.
