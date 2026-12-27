# 🧠 Tática com times históricos (pilotos, 27/12/2026)

Como jogavam os grandes times, e como um lidaria com o ponto forte do outro. **Sem placar, sem notas e sem lance inventado**
(a 1ª versão tinha, e o Igor não gostou). Se der certo, vira canal próprio. **Não publica nada** e não entra nos horários do VARzeiro.

| Vídeo | O que é |
|---|---|
| `como-jogavam` | Sem duelos: um time por vez no quadro, e a ideia que os dois têm em comum |
| `dois-duelos` | Dois problemas, duas respostas, com "antes e depois" |

- `times.json`: uniforme, visual de cada boneco e **como cada time jogava, com a fonte de cada afirmação**.
- `duelo.js`: os roteiros (posições, riscos no quadro, câmera e a fala em `pt` e `en`).
- `cena.html`: o desenho em pixel art · `efeitos.py`: os sons, feitos por conta · `piloto.js`: junta tudo.
- Rodar: `node confronto/piloto.js dois-duelos` (com `--quadros` só tira fotos das cenas). Sai em `saida/confronto/`.

## Um canal, dois idiomas
A imagem é uma só: na tela, apenas nomes, números, siglas e A/B/C. As duas narrações têm a mesma duração. Por vídeo saem o MP4 em
português, o MP4 em inglês, a faixa `-en.m4a` (para o YouTube Studio → Idiomas) e as legendas `.srt` dos dois.

## Cuidados
- Nomes e uniformes reais foram autorizados pelo Igor **só para este projeto** (nas edições do VARzeiro a regra não mudou). Nunca escudo, marca, patrocinador nem foto.
- Como cada time jogava é fato e precisa de fonte; a resposta do outro time é análise nossa.
- Fonte Jersey 10 (licença OFL, grátis). Voz Kokoro (não gasta cota).
