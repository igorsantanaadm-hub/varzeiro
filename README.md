# ⚽ Robô VARzeiro

As notícias e os resultados do futebol num vídeo curto por dia, checados em 2 veículos, com humor de resenha e sem torcer.

1. **10h37** — o robô lê o Google News de esportes, a IA escolhe o que o torcedor quer saber (resultados, mercado da bola,
   arbitragem, seleção…) e cada notícia é checada em 2 veículos independentes (ou fonte oficial).
2. De 3 a 5 notícias viram um roteiro de 30 a 75 s, na ordem de impacto.
3. O **editor automático** (`robo/revisor.js`) confere o roteiro, manda produzir, assiste o vídeo e agenda para **12h30**:
   Instagram e Facebook pela Meta, YouTube e TikTok pelo Buffer. O Igor só recebe os avisos no Telegram.

Para ligar: `docs/configurar.md`. Regras e arquitetura: `CLAUDE.md`. Cotas grátis: `docs/custos.md`.

Testes (sem internet e sem chaves): `npm test`.
