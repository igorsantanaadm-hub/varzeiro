# ⚽ Confronto dos sonhos (piloto, 27/12/2026)

Partidas fictícias entre times históricos. Ideia do Igor; se der certo, vira canal próprio (português e inglês).
**Não publica nada** e não entra em nenhum horário do VARzeiro.

- `times.json`: os times, os dados reais e as notas da casa.
- `simulador.js`: das notas ao placar. A semente é o confronto + edição: o mesmo jogo dá sempre o mesmo resultado.
- `roteiro.js`: falas e textos da tela em `pt` e `en`, escritos pelo código.
- `cena.html`: o desenho (quadro tático + bonecos em pixel art) · `efeitos.py`: o som do estádio, feito por conta.
- `piloto.js`: junta tudo. `node confronto/piloto.js pt` (ou `en`; com `--quadros` só tira fotos das cenas). Sai em `saida/confronto/`.

## As notas
- **Ataque e defesa são calculados**: gols por jogo do time ÷ média da competição dele. 75 = time médio; o dobro de gols da média = +17.
- **Meio e goleiro são "nota da casa"** (opinião): não há estatística comparável de 1970. É o que o público discute.
- Regras do canal: campo neutro e preparo físico igual.

## Cuidados
Sem escudo, uniforme oficial nem rosto de jogador (bonecos genéricos). No vídeo, jogador é só o número da camisa.
Antes de publicar: conferir os números de camisa e os gols por jogador do Barcelona (`peso_gols` em `times.json`).
Fonte Jersey 10 (licença OFL, grátis). Voz Kokoro (não gasta cota).
