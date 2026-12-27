# 🧠 Duelo tático dos sonhos (piloto, 27/12/2026)

Times históricos frente a frente: **como o time X lidaria com o ponto forte do time Y?** Sem placar, sem notas e sem lance inventado
(a 1ª versão tinha, e o Igor não gostou). Se der certo, vira canal próprio, em português e inglês.
**Não publica nada** e não entra em nenhum horário do VARzeiro.

- `times.json`: os times, a formação e **como cada um jogava, com a fonte de cada afirmação**.
- `duelo.js`: o roteiro. Para cada bloco, onde fica cada jogador, o que é riscado no quadro e a fala em `pt` e `en`.
- `cena.html`: o desenho (quadro tático + bonecos em pixel art) · `efeitos.py`: os sons, feitos por conta.
- `piloto.js`: junta tudo. `node confronto/piloto.js pt` (ou `en`; com `--quadros` só tira fotos das cenas). Sai em `saida/confronto/`.

## Receita de um vídeo
1. As duas formações. 2. Três duelos: ponto forte de um → resposta do outro. 3. "Você é o técnico": uma decisão com A ou B, cada uma com seu preço.

Como cada time jogava é fato e precisa de fonte; a resposta do outro time é análise nossa (por isso o "lidaria").

## Cuidados
Sem escudo, uniforme oficial nem rosto de jogador (bonecos genéricos). No vídeo, jogador é só o número da camisa.
Fonte Jersey 10 (licença OFL, grátis). Voz Kokoro (não gasta cota).
