# 🧠 Tática com times históricos (pilotos, 27/12/2026)

Como jogavam os grandes times, e como um lidaria com o ponto forte do outro. **Sem placar, sem notas e sem lance inventado**
(a 1ª versão tinha, e o Igor não gostou). Decisão de 27/12/2026: será o **2º post do dia do VARzeiro** (o 1º é o giro de notícias).
Quem monta e publica é o `robo/tatica.js`; os vídeos desta pasta (`piloto.js`) são só os testes feitos à mão.

| Vídeo | O que é |
|---|---|
| `como-jogavam` | Sem duelos: um time por vez no quadro, e a ideia que os dois têm em comum |
| `dois-duelos` | Modelo DUELO: dois problemas, duas respostas, com "antes e depois" |
| `holanda-74` | Modelo TIME HISTÓRICO: um time só, montado com os movimentos prontos |
| `barcelona-hoje` | Modelo TIME EM ALTA: escalação, formação e números da ESPN + como joga |

- `times.json`: uniforme, visual de cada boneco e **como cada time jogava, com a fonte de cada afirmação**.
- `duelo.js`: os roteiros (posições, riscos no quadro, câmera e a fala em `pt` e `en`).
- `movimentos.js`: **movimentos prontos** ("centroavante recua", "linha alta"…) para 7 formações. O roteiro escolhe; o código põe cada jogador no lugar.
- `respostas.js`: os duelos (o problema que cada movimento cria e a resposta pronta do outro time).
- `render.js`: o motor (voz, quadros e som → MP4), usado pelo robô e pelo piloto.
- `cena.html`: o desenho em pixel art · `efeitos.py`: os sons, feitos por conta · `piloto.js`: junta tudo.
- Rodar: `node confronto/piloto.js dois-duelos` (com `--quadros` só tira fotos das cenas). Sai em `saida/confronto/`.

## Idiomas
O padrão é **português com legenda na tela**. O inglês já está escrito em cada roteiro: `--en` faz o mesmo vídeo em inglês, com legenda em
inglês; `--dois` faz uma imagem só, sem legenda, com as duas narrações do mesmo tamanho (a faixa `-en.m4a` vai para o YouTube Studio → Idiomas).

## Cuidados
- Nomes e uniformes reais foram autorizados pelo Igor **só para este projeto** (nas edições do VARzeiro a regra não mudou). Nunca escudo, marca, patrocinador nem foto.
- Como cada time jogava é fato e precisa de fonte; a resposta do outro time é análise nossa.
- Fonte Jersey 10 (licença OFL, grátis). Voz Kokoro (não gasta cota).
