# Diário de bordo — VARzeiro

## 02/12/2026 — nasce o robô
- Criado a partir do motor do Giro 60 (pedido do Igor): futebol, 1 giro por dia às 12h30, editor automático, repo público.
- Linha: notícias e resultados, humor de resenha sem torcer; imagens sem escudo, uniforme, logo ou rosto (direitos).
- Fontes: Google News Esportes + buscas (Brasileirão, Libertadores, seleção, mercado, arbitragem, Europa, feminino).
- Tavily com `start_date` (o `days` parou de filtrar em 02/12). Testes do motor usam edições de exemplo; o config real tem teste próprio.
- Fase 2 combinada: curiosidades 1×/semana e resumo longo da semana. Memes de terceiros ficaram de fora (direitos).

## 02/12/2026 — aviso de IA e tela final
- Pedido do Igor: "Vídeo narrado por IA" sai da legenda do TikTok e do YouTube (o Buffer já liga a marcação de IA da rede).
  Fica no Instagram e no Facebook, porque a API da Meta não tem essa marcação. Ficou a frase da checagem em todas.
- Tela final e tela sem imagem ainda mostravam o texto/"60" do Giro 60; agora com a frase e o símbolo do canal.

## 02/12/2026 — [motor] largada pela Cloudflare
- O horário automático do GitHub atrasava as pautas (Giro 60: 5h37 virou 7h58). Agora a recepção (Worker) tem uma
  "largada": no horário de config.yml → largadas, chama a "Pautas da edição" na hora (repository_dispatch "largada").
- O cron do pautas.yml fica de reserva; se o giro da edição já existe, a rodada só confere e para. Lógica em
  cloudflare/largada.mjs (testada); a instalação grava os horários no wrangler.toml. Precisa rodar "Instalar a recepção".

## 03/12/2026 — pauta sob encomenda (/pauta)
- `/pauta <fato>` no Telegram chama o workflow "Pauta sob encomenda" (`robo/encomenda.js`): o pedido vira manchete e passa pela
  mesma triagem, pesquisa e checagem do RSS. Como o vídeo é um giro de 3 a 5 notícias, ele não vira vídeo à parte: vira notícia
  OBRIGATÓRIA no próximo giro (`dados/encomendas/E<AAMMDD>-<n>.json`), e o editor revisa e pode cortar como as outras.
- Vale `janela_horas_extra` (24 h). Ficou fora do roteiro ou giro descartado: volta para a fila. Grupo de concorrência próprio.

## 04/12/2026 — [motor] filmagem animada caía sempre (e o plano B não rodava)
- Sintoma: toda "Produzir vídeo" falhava com "FFmpeg (filmagem): Output file does not contain any stream" (ex.: e-voce 47316566232, varzeiro 47317003069).
- Causa 1: na página da cena animada (visual.js → SCRIPT_ANIM), o trecho do vídeo de fundo usava `$('video.fx').map`; `$` pega UM elemento
  (ou nada), só `$$` pega a lista. Dava erro em TODA cena, com ou sem vídeo, a página nunca ficava "pronta" e o Chrome desistia em 20 s,
  antes do 1º quadro. Por isso o FFmpeg reclamava de vídeo vazio. Corrigido para `$$`. O Sabia Não não tem esse trecho (grava os quadros em arquivo).
- Causa 2: em `filmar`, a queixa do FFmpeg ficava solta (promessa rejeitada sem ninguém esperando) e o Node encerrava o robô inteiro,
  mesmo com a produção já indo para as telas paradas. Agora o erro de verdade volta para a produção, o FFmpeg é encerrado e o plano B roda.
- Testes novos: a página animada não usa `$(...).map`; `filmar` com cena que não fica pronta ou sem Chrome devolve o erro sem derrubar o processo.

## 04/12/2026 — [motor] conferência das imagens de IA
- Veio do Sabia Não (lá saiu cabra de duas cabeças e um cavalo num vídeo de cabras: prompt sem o nome do bicho e dois bichos colados, que o FLUX-schnell funde).
- Agora cada imagem de IA é conferida logo depois de gerada (imagens.gerarConferida): o Gemini olha a imagem (reserva: Groq que enxerga) e reprova sujeito errado, bicho a mais, anatomia errada, rosto reconhecível e letras/logos. Refaz até tentativas_imagem (3); não passou, a cena usa a foto de banco, como já fazia.
- Roteiro: imagem_ia com UM sujeito pelo nome exato e sem bichos/pessoas parecidos encostados. Estilo pede anatomia normal. servicos.gemini aceita imagem junto (inline_data).
- config.yml: conferir_imagens, tentativas_imagem. Grátis (cota do Gemini; ~1 pedido a mais por imagem). Testes novos de conferência.
- 04/12/2026: métricas completas (pedido do Igor, para a aba Métricas da Central). Novo robo/seguidores.js: 1 vez por dia grava em dados/seguidores.jsonl os seguidores do Instagram e do Facebook (Meta) e os inscritos do YouTube (YouTube Data API, chave grátis YOUTUBE_API_KEY; sem ela só pula — passo a passo em docs/youtube.md). Roda no fim do coletor das 22h17.
- O Buffer não informa seguidores (nenhum campo na API) e não há fonte grátis simples para o TikTok: TikTok fica sem seguidores por enquanto.
- Buffer: post sem "metricsUpdatedAt" agora vira "o Buffer ainda não recebeu os números" em vez de 0 em tudo (os zeros do TikTok eram isso: as contas do TikTok ainda não têm posts).

## 05/12/2026 — [motor] métricas completas, parte 2 (pedido da Central)
- Facebook: além dos plays, pede `post_video_likes_by_reaction_type` e `post_video_social_actions` (só `read_insights`, que o token já tem) e grava curtidas, comentários e compartilhamentos com os nomes que a Central entende.
- YouTube: novo `robo/youtube.js`. Quando o Buffer falha (ex.: VARzeiro "Post not found"), pergunta direto à YouTube Data API (mesma chave grátis dos inscritos, 3 unidades por rodada) e acha o vídeo pelo horário de publicação (até 3 h). Linha marcada com `fonte: "youtube"`.
- `seguidores.js` passou a exportar `idCanalYoutube` (mesma lógica de antes). Testes novos sem internet.
- Ficam de fora: seguidores do TikTok (API oficial exige aprovação do app) e do X (API agora é paga por uso).

## 07/12/2026 — [motor] botão "🚫 Cancelar postagem"
- Pedido do Igor. Nos botões do vídeo pronto (📤 Publicar agora · 🕗 Agendar), inclusive na mensagem "🤖 agendada" do revisor, entrou "🚫 Cancelar postagem".
- Pede confirmação ("✅ Sim, cancelar" / "↩️ Voltar"). Confirmado: tira o agendamento (Meta, despertador do Worker e posts automáticos do Buffer) e o giro vira "descartada", então não sai mais.
- O que já foi ao ar não é apagado (Instagram/Facebook, ou Buffer agendado à mão): a mensagem avisa para apagar por lá. Antes só havia "Cancelar agendamento", escondido dentro do 🕗 Agendar.

## 07/12/2026 — 3 edições por dia (placar 8h · giro 12h30 · fechamento 23h50) e correções
- Novo `robo/placar.js`: resultados da API pública da ESPN (`scoreboard?dates=AAAAMMDD&lang=pt&region=br`; o "dia" dela é no fuso dos EUA e intervalo volta vazio, por isso pede 3 dias e filtra pelo dia de Brasília). Roteiro escrito pelo código; cartões de placar só com texto (`visual.js → htmlPlacar`, isolado). ESPN fora: placar pelas manchetes (2 veículos) e alerta.
- Editor: `revisor.js → revisarPlacar` confere cada placar (cartão, fala, abertura) contra a ESPN; errado é remontado, depois cortado. Bug corrigido: `edicaoDaRodada` jogava a rodada atrasada (ou do meio-dia) na edição do dia seguinte; agora é a da largada mais recente, e `vence_em` respeita `validade_horas`.
- Cancelar (🚫): giro cancelado segura a edição (não sai outro no mesmo dia), avisa se YouTube/TikTok já saíram e só diz "cancelado no Buffer" para o que deu certo. Rede de segurança contra a fila do grupo `giro-dados` (produção/cliques cancelados).
- Avisos removidos (pedido do Igor): "🚀 no ar", "📊 Uso desta rodada", resumo noturno (fica só o alerta do token da Meta) e relatório de segunda (a coleta continua). Alertas de erro mantidos.
- Falta fazer à mão: rodar "Instalar a recepção (Cloudflare)" para o Worker conhecer as largadas 7h20 e 23h20.

## 07/12/2026 — [motor] imagens conferidas, fotos livres, acervo e cartões (trazido do Giro 60)
- Copiados do Giro 60: `robo/imagens.js`, `fotos.js`, `acervo.js` (novo). Juntados à mão com o placar: `producao.js`, `visual.js`, `revisor.js`, `prompts.js`, `pautas.js`, `regras.js`, `servicos.js`.
- Cada imagem segue `ordem_imagens` (agências, vídeo do Pixabay, Openverse, Wikimedia, Pixabay, IA) e só entra se a IA disser que combina com a NOTÍCIA (prompt CONFERE_IMAGEM com exemplos de futebol: outro esporte, escudo, rosto de jogador = reprova). Licenças aceitas em `licencas_imagem` (hoje cc0, pdm, by, by-sa; o Igor ainda decide sobre o BY-SA). Créditos vão na legenda das redes ("Imagens: …").
- Acervo (cache do GitHub, `.acervo/`, 2 dias): o "refazer vídeo" reaproveita as imagens aprovadas e só troca as reclamadas; imagem recusada não volta. Cota da Cloudflare acabou: IA em pausa por 4 h. `tentativas_imagem`: 3 → 2.
- Cartões: arbitragem vira tela sem foto (apito, número grande e frase-chave; roteiro ganhou o campo `contexto`). Cena de placar continua com o cartão de placar (não vira cartão de editoria). Revisor: numeração única pela posição no vídeo e não pede imagem para cartão.
- Placar: a tela final diz "Fonte: ESPN" (ou "manchetes de 2 veículos"), não mais "checados em 2 veículos". 🕗 Agendar: botões das 3 edições (8h, 12h30, 23h50; novo callback `a4`).
- Falta fazer à mão (opcional): segredos `CF_IMAGENS_ACCOUNT_ID` e `CF_IMAGENS_TOKEN` para separar a cota de imagens.

## 08/12/2026 — a recepção nunca chamou o GitHub
- Diagnóstico: desde a instalação, nenhuma rodada veio por `repository_dispatch` (largada, clique ou agendada). Tudo rodou pelos horários de reserva do GitHub, que atrasaram ou nem rodaram: sem giro em 07/12, V261206-1 não saiu às 12h30, sem placar às 8h de 08/12.
- Causa mais provável: o `ROBO_PAT` gravado no Worker não tem acesso ao varzeiro (ou venceu). Correção: gerar outro (docs/meta.md, parte 2) e rodar "Instalar a recepção".
- O Worker agora avisa no Telegram quando a largada (1 vez por largada) ou o agendado (no máximo 1 vez a cada 6 h) não consegue chamar o GitHub.

## 09/12/2026 — vídeo aprovado à mão agora se agenda sozinho [motor]
- No E Você? uma história aprovada pelo Igor nunca saiu: o robô esperava um 2º clique em "agendar". Com `revisor: sozinho`, o ✅ Aprovar vídeo agora marca `revisor_agendar` e o agendamento automático põe no horário da edição; os botões continuam para mudar. Editor desligado: nada muda. +1 teste.

## 10/12/2026 — fechamento caiu com "pautas.proximoNumero is not a function" [motor]
- O fechamento de 09/12 (rodada das 23h20) parou no passo "placar — fechamento": o `pautas.js` começava a rodar antes de exportar as funções, e o `placar.js`, que pede `proximoNumero` de volta ao `pautas.js` (require circular), achava a lista vazia.
- Correção: em todos os robôs que rodam sozinhos (`pautas`, `cliques`, `producao`, `encomenda` e os outros), o `if (require.main === module)` agora fica depois do `module.exports`. 104 testes passam.
## 10/12/2026 — vigia de riscos: o robô anota as próprias cotas em `dados/cotas.json` [motor]
- A Central (só lê) passa a avisar antes de faltar vídeo. Novo `robo/cotas.js` (igual no Sabia, Giro 60, VARzeiro e E Você?): conta imagens da Cloudflare (conta própria em CF_IMAGENS_* ou a dividida) (58 neurons por imagem, 10 mil/dia), Gemini texto e voz, Groq, Tavily e Pixabay, e anota `esgotada_em` quando o serviço diz que a cota do dia/mês acabou.
- `producao`: vídeo montado zera `falhas_seguidas`; cada produção que falha soma. Grava sozinho no fim de cada rodada; o `git add ... dados` que já existe leva o arquivo junto. Formato: `central/docs/formatos.md` → "Vigia de riscos".
- "conta" é um apelido (serviço + 6 letras embaralhadas da chave, ex.: `gemini-3fa9c1`), nunca a chave: chave igual em robôs diferentes = mesmo apelido = a Central mostra a cota dividida. 109 testes.
## 10/12/2026 — giro do dia: gol do Mbappé sem imagem do gol e imagens repetindo [motor]
- Revisão do V261210-1 (já no ar): a notícia 1 teve um único vídeo de banco genérico ("soccer ball net goal"), usado na abertura E na notícia 1; o clipe voltava ao começo em loop, então a mesma cena aparecia 2 a 3 vezes.
- Correção: o vídeo de fundo continua de onde parou na tela anterior (`desde` em `animacao.linhaDoTempo`) e, se o clipe acabar, fica no último quadro (`visual.js → videos`), sem loop.
- Imagem que combina: roteiro pede termos com a AÇÃO do fato (gol → bola na rede, chute, goleiro batido) e termos diferentes entre si; a conferência reprova estádio/gramado sozinhos em notícia de gol; o editor que assiste o vídeo reclama de imagem sem o lance e de imagem repetida. +1 verificação no teste.
- Decisão do Igor (10/12/2026): sem poder mostrar a imagem do lance, notícia de lance/golaço não entra no giro. `regras.js → ehLance` barra a manchete antes da IA (golaço, gol bonito, drible, defesa, "correu o mundo"…), a triagem dá nota 0 ao que escapar e a encomenda recusa. Resultado do jogo e arbitragem/VAR continuam. +1 teste (105).
- Pexels: a API não aceita mais cadastro (Igor, 10/12/2026). Tirado de `docs/custos.md`, `docs/configurar.md` e do comentário da produção, para nenhuma sessão sugerir de novo; só volta se a API reabrir.
## 11/12/2026 — giro do dia não saiu: o GitHub travou a largada e nem rodou as repescagens [motor]
- A rodada das 10h37 (chamada pela Cloudflare) travou em "Instalar dependências" até estourar os 30 min; as repescagens das 11h17 e 11h47 (cron do GitHub) nem foram disparadas. Desde 04/12 isso já aconteceu ~15 vezes (quase sempre em "Testar as regras", sem log nenhum: o servidor do GitHub congela; os testes rodam em 1 s).
- Correção: `config.yml → edicoes → repescagens` (7h47, 11h17, 11h47, 23h29) entram na lista da Cloudflare (`agenda.js → largadas`), que agora chama o robô também nas repescagens. Precisa rodar "Instalar a recepção (Cloudflare)" depois do merge.
- Instalar e testar ganharam `timeout-minutes: 5` em todos os workflows: rodada travada sai da fila em 5 min, não em 30. +4 conferências no teste das edições.
## 14/12/2026 — rodadas congelando no npm: dependências pelo cache e vigia na pauta [motor]
- Desde 11/12 quase toda rodada travava (46 de ~60; em 13/12, 16 de 18) e nenhuma edição de 14/12 de manhã saiu. Levantamento das 80 travadas (VARzeiro e E Você?): 100% pararam num passo que chama o `npm` (`npm ci` ou `npm test`), nenhuma num passo `node robo/...`. O servidor congela por inteiro: o limite de 5 min do passo não age e não sobra log.
- Correção: a pasta `node_modules` fica no cache do GitHub (`actions/cache`, chave = `package-lock.json`); o `npm ci` só roda se o cache faltar. Testes com `node robo/teste.js` (sem `npm test`). Sai o `cache: npm` do setup-node.
- Vigia no `pautas.yml` (job `vigia`, só curl/gh): se em 6 min o "Montar o giro" não começou, chama outra largada (`client_payload.tentativa`, no máximo 2) e derruba a travada. Não roda no botão manual. +2 testes (111).
- Complemento (14/12): sem cache, o `npm ci` também travava (1ª rodada do teste no E Você?), e aí o cache nunca era gravado. Agora quem instala é `ferramentas/instalar.sh` (curl + tar, confere o sha512 do package-lock.json); o npm só entra se o instalador falhar.
- Diagnóstico (14/12, 3 rodadas, 46 máquinas com "batimento" a cada 2 s num check run): a máquina perde contato nos primeiros ~5 a 50 s de vida, em qualquer passo, inclusive ANTES de rodar código nosso (no "início" e no setup-node). Sem falta de memória nem CPU. Travaram: 25 de 46. Não é o npm, nem os testes, nem o disco (tudo na RAM também travou), nem a versão do Ubuntu (24.04 travou 3 de 6). Falha do servidor do GitHub; a proteção é o vigia. Solução de verdade: servidor próprio (Oracle).
## 14/12/2026 — vigia também na produção e nos cliques [motor]
- Em 14/12 a produção refeita do giro travou (máquina do GitHub perdeu contato) e o vídeo só saiu com "Re-run" à mão; o robô não chamava outra porque via a travada "rodando".
- `producao.yml`: job `vigia` (6 min sem "Produzir o vídeo" → chama a mesma produção, mesma pauta e mesmo `teste`, com a entrada nova `tentativa`, e derruba a travada; no máximo 2 extras). `cliques.yml`: o mesmo, repetindo o tipo de chamado da Cloudflare (`telegram`/`agendada`; no horário ou no botão, `telegram`). +1 teste.
## 15/12/2026 — modelos de cartão por tipo de notícia (sem imagem oficial)
- Pedido do Igor: em vez de foto genérica de banco, cada notícia vira uma tela desenhada com os dados dela. Novo `robo/modelos.js` com 27 modelos (contratação, saída, empréstimo, renovação, técnico fora/novo, resultado, classificação, briga na tabela, título, próximo jogo, sorteio, sequência, artilharia, recorde, comparação, jejum, público, lesão, volta, suspensão, convocação, tribunal, investigação, dinheiro, mudança, arbitragem).
- A IA escolhe o modelo e preenche carimbo, nome, de → para, itens e detalhes; o CÓDIGO tira do cartão todo nome ou número que não está nas matérias da notícia (vira aviso no Telegram) e, sem o essencial, a cena volta a ser de foto. Carimbo só da lista do modelo (investigação nunca diz "culpado").
- Tabela, sequência (V/E/D) e próximo jogo vêm da ESPN (standings e calendário do time, grátis, sem chave); ESPN fora → fica o que veio das matérias. Telas: carimbo que "bate", peças entrando uma a uma, contador "2/4". Cartão não busca imagem (poupa cota). `config.yml → modelos: false` desliga. +4 testes (116).
- 15/12: conferência do cartão aceitava mal nome com hífen ("Atlético-MG" era cortado); corrigido, +1 conferência no teste. Giro de teste T261215-1 (cópia de V261215-2 com cartões, status descartada, nunca publica) para a Produção de teste.
- 16/12: conferência do cartão aceita número e posição por extenso nas matérias ("seis seleções" = 6; "lidera"/"segunda posição" = 1º/2º; "um" não conta, é artigo). Modelo novo "negociação" (carimbo EM NEGOCIAÇÃO, só negociação confirmada por parte oficial). Tabela das matérias mostra as etiquetas. Giro de teste T261215-1 com as 4 notícias em cartão.
- 16/12: etiquetas do cartão só com dado (número, valor, prazo, data); frase solta ("Cuello fica", "Palmeiras líder", "investida russa") sai, pedido do Igor. Prompt pede detalhes só com número.

## 16/12/2026 — resumo da semana (fase 2): vídeo longo no YouTube
- Pedido do Igor. `robo/semana.js` + `semana.yml` (domingo 9h07): junta as notícias dos giros que foram ao ar na semana (sem pesquisa nova), a IA escreve a fala longa de cada capítulo, as telas vêm dos giros; placares da semana no fim. Revisor: problema grave reescreve 1 vez e depois corta o capítulo; sobrou problema, não sobe sozinho.
- Vídeo deitado por composição (`robo/horizontal.js`): a cena em pé do motor à esquerda + painel de capítulos à direita, 1920×1080, capa 1280×720 e prévia leve para o Telegram. Decisão: reaproveitar as cenas em vez de redesenhar todas as telas em 16:9 (a fábrica já faz 16:9 nativo; dá para trocar depois).
- Envio direto pela API do YouTube (`robo/youtube_envio.js` e `ferramentas/youtube-autorizar.js`, vindos do Jararaca v12.9), com trava de canal errado e de vídeo repetido. Sem os 3 segredos: pacote no Telegram + artefato. Narração gravada em partes de 3 blocos (6 min num pedido só é arriscado).
- Testado: 8 testes novos (124), seleção da semana com as pautas reais, painel e capa no Chrome e montagem com FFmpeg num vídeo de teste. Falta: rodar de verdade no GitHub (tempo de filmagem de ~6 min ainda não medido; limite da rodada 120 min).
- 16/12, 1º teste no GitHub (sem publicar): 32 min no total, filmagem de 3 min em 12 min. Saiu com 3:02 (a IA usou 6 de 11 notícias, falas curtas) e o revisor apontou "cena N" (não "notícia N"), então nada foi cortado e o vídeo não subiria. Corrigido: "cena N" vira a notícia da posição, roteiro curto é pedido de novo, prompt proíbe frase de enchimento sem fonte, `noticias_max` 8 → 10. +1 teste.

## 17/12/2026 — [motor] cliques parados: nome da conta da Cloudflare mudou
- Por volta das 19h os "Cliques do Telegram" dos 4 robôs falharam juntos com `recepção da Cloudflare (/fila): fetch failed` (o código já tenta 3 vezes).
- Causa: o Igor trocou o nome da conta na Cloudflare (para o nome dele não aparecer no navegador). Esse nome faz parte do endereço `*.workers.dev`, e os robôs e o webhook do Telegram continuavam no endereço antigo, que deixou de existir.
- Conserto: "Instalar a recepção (Cloudflare)" rodado nos 4 robôs; o `cloudflare/endereco.txt` passou para o endereço novo e o webhook foi religado sem apagar os cliques pendentes. Cliques testados logo depois: verdes nos 4.
- Regra: mudou o nome da conta (subdomínio) da Cloudflare → rodar "Instalar a recepção" em cada robô na hora.

## 17/12/2026 — auditoria de 12/12, itens 1 a 3 (placar sumido, inscritos do YouTube, erros do Buffer)
- Item 1: placar e fechamento não saíam por 3 causas em sequência (ROBO_PAT da recepção até 09/12; `proximoNumero` em 09–10/12; máquinas do GitHub congelando em 10–14/12, resolvido pelo vigia de 14/12). Recepção reinstalada em 12/12 (repescagens na Cloudflare). Desde 15/12 todas as largadas rodam no horário; dia sem jogo não gera vídeo, como deve.
- Item 2: não era defeito. O canal é achado certo (o caminho direto achou o vídeo V261203-1 nele); inscritos reais: 0 até 10/12, 1 desde 15/12.
- Item 3: o YouTube direto funciona; "Post not found"/"nenhum vídeo" = o vídeo não saiu mesmo. Desde 15/12 os posts do YouTube ficam em "error" no Buffer (provável canal desconectado; o Igor reconecta). Agora `metricas.js` lê o motivo (`error` do post, campos descobertos na hora), grava `falha_publicacao`/`motivo` e avisa no Telegram 1 vez por vídeo e rede (giro de teste T… não avisa). +1 teste (125).
- Fica para decidir: subir o Short direto pela API do YouTube quando o Buffer falhar (parte 3).

## 18/12/2026 — auditoria de 12/12, item 4: imagens que não combinavam com a notícia
- Causas achadas nos logs: (1) "foto genérica da editoria" SEM conferência buscava "newspaper" para todas as editorias do VARzeiro (jornal alemão do Tite, xícara do Corinthians); (2) o prompt só reprovava o que CONTRADIZIA a notícia (boneco, pernas de criança passavam); (3) vídeo de banco conferido por 1 quadro de amostra; a partitura (05/12) é de antes da conferência de banco.
- Agora: nada passou ou o editor tirou a imagem → cartão de texto (`visual.cartaoReserva`, ícone bola ou o do assunto; `config imagem_reserva: cartao`, "foto" volta ao antigo). Reserva da editoria com termos de futebol.
- Prompt CONFERE_IMAGEM: aprova só o que REMETE ao futebol ou ao assunto (lista do que serve), com os 5 casos reais como exemplos do que reprovar; na dúvida, reprova. Vídeo aprovado na amostra é conferido de novo em 3 quadros (15/50/85%) numa imagem só (FFmpeg; +1 pedido).
- Prova: workflow manual "Conferir imagens de teste" (`ferramentas/conferir-exemplos.js`): 5 ruins têm de reprovar e 2 boas passar. +1 teste (126).
- 18/12: o PR #3 (rascunho de 10/12, entrada acima) entrou por um PR novo em cima do main; conflito só em `prompts.js` (prompt da conferência reescrito no item 4): ficou o prompt novo + a regra de gol/lance do #3, e a frase da AÇÃO nos termos de busca + o bloco dos cartões. 127 testes.

## 18/12/2026 — auditoria de 12/12, item 5: títulos "Em Maiúscula Em Toda Palavra"
- Só o V261208-1 teve o problema (5 telas: "Messi Fica No Inter Miami Em 2027"…); a IA escreveu assim e nada no código corrigia.
- Agora `regras.js → maiusculasDasTelas` arruma abertura, título e telas: se o texto está em Title Case, só a 1ª palavra, siglas, números e nomes próprios ficam com maiúscula. Nome próprio = palavra com maiúscula NO MEIO de frase nas matérias da notícia (+ lista fixa: Seleção, Brasileirão, Libertadores…), não chute da IA. Título só de nomes ("Real Madrid, Corinthians e Seleção") não muda.
- Roda no `arrumarRoteiro` (pautas) e de novo na produção (o editor pode reescrever a tela). Em todos os giros guardados, mudou exatamente as 5 telas do V261208-1. +1 teste (128).


## 20/12/2026 — [motor] salvar no repositório com 4 tentativas
- 30 workflows dos 4 robôs (e-voce, giro60, sabia-nao, varzeiro) salvavam com `git pull --rebase && git push` UMA vez só: se outro robô salvasse no meio ou a rede do GitHub caísse (fafito, 18/12: "GnuTLS recv error"), o trabalho da rodada se perdia.
- Agora são até 4 tentativas (espera 5, 10, 15, 20 s; desfaz rebase com conflito antes de tentar de novo). Se as 4 falharem, o aviso no Telegram sai como antes.

## 21/12/2026 — feeds a mais e leitor do UOL
- Pedido do Igor. Entraram: UOL Esporte e ge – Futebol (pelo Google Notícias).
- O UOL manda data em português e acento em ISO-8859-1: o leitor ignorava o feed inteiro sem avisar. Corrigido em `lerRss` e `lerFeed`.
- Reuters ficou de fora: não consegui testar o feed direto, e pelo Google Notícias vieram 4 itens, o primeiro sem título. NewsAPI/GNews não entraram: pedem chave e o plano grátis tem restrições.
## 21/12/2026 — [motor] proteções da fábrica no vídeo pronto (só avisam)
- `robo/fabrica.js`, igual em todos os canais: primeiro/último quadro preto, imagem parada por 5 s ou mais, volume e pico medidos no MP4. ~10 s por vídeo.
- Não barra nada: vira a linha "🏭 Só aviso" no Telegram e `avisos_fabrica` na pauta. Depois de uma semana de medidas, decidir o que passa a refazer o vídeo.
- Calibrado com 6 Reels reais do Jararaca (nenhum alarme) e 3 vídeos com defeito de propósito (todos pegos); zoom lento não conta como parado.

## 22/12/2026 — estoque de reserva (pedido do Igor)
- Notícia vence em horas, então a reserva é outro formato: "Curiosidade da bola", vídeo que não envelhece. Temas em `reserva_temas.yml`.
- Mesma checagem (2 veículos ou fonte oficial), mesmo editor; trava nova barra "hoje", "este ano", 2026 etc. Na dúvida, troca de tema.
- Sai só se o horário (12h30; placar e fechamento não contam) ficou vazio 90 min depois. Máximo de 1 feita por dia, até 3 guardadas, validade de 45 dias.
- Desligar: `reserva.ativo: false` no config.yml.

## 22/12/2026 — reserva: destaque da tela em algarismos
- A 1ª reserva (V261222-2) trouxe o ano por extenso no selo da tela, cortado. O prompt pede algarismo e o código avisa o editor, que manda corrigir.

## 22/12/2026 — [motor] destaque do cartão cobria o texto; reserva com fotos
- Destaque de 9 a 18 letras ("quatro cores") quebrava em 2 linhas por cima da frase de baixo, também nos giros. Letra ajustada e medida no navegador.
- Estoque de reserva: nenhuma editoria vira cartão, e o prompt pede sempre imagem de futebol (V261222-2 pediu jornal e Alpes, tudo recusado).

## 22/12/2026 — reserva: intervalo de tempo inventado não passa
- V261222-4 disse que a taça foi achada "meses depois" do roubo; os fatos só diziam "meses antes da Copa". O editor (IA) não viu.
- Agora o código compara "dias/meses/anos depois ou antes" com os fatos checados; sem base, manda corrigir ou troca de tema. Vale só no estoque.

## 22/12/2026 — [motor] Telegram fora do ar não joga fora o vídeo pronto
- A V261222-5 do VARzeiro ficou pronta e aprovada, mas a mensagem do Telegram falhou ("sem conexão") e o vídeo se perdeu.
- Com o editor aprovando sozinho, o robô anota no log e segue: guarda o vídeo no GitHub e agenda. Se é o Igor que aprova, o erro continua (precisa do botão).

## 22/12/2026 — [motor] foto de banco que ninguém conferiu não entra no vídeo
- Com Gemini e Groq sem cota, o robô usava a foto sem olhar: a V261222-5 do VARzeiro ganhou uma personagem 3D de decote e um videogame antigo.
- Agora, sem conferência, a cena usa imagem de IA, a foto anterior já conferida ou o cartão de texto. O vídeo sai do mesmo jeito.
- Estoque: refazer troca só a imagem recusada (antes trocava as das 4 partes, porque todas são da mesma notícia).

## 24/12/2026 — [motor] estilos visuais em rodízio
- Pedido do Igor: mais tipos de vídeo e imagem em todos os canais. `robo/estilos.js` escolhe um estilo por vídeo (o que está há mais tempo sem sair) e redesenha as fotos e os vídeos de fundo: jornal, risografia, pixel, cordel, giz, quadrinho, planta, gravura, aquarela, camadas, colagem e papel 3D (a lista de cada canal fica no config.yml, `estilos`).
- Papel 3D (`robo/papel3d/`, papercraft + three, MIT, grátis): ~1,3 min por foto, só com mais de `folga_papel3d_min` até a publicação. Limite da produção: 45 → 110 min.
- Notícia triste: só estilos sóbrios. Foto de agência (Agência Brasil, Senado, Câmara): sempre natural. Editor mandou refazer ou o estilo falhou: fotos naturais.

## 24/12/2026 — [motor] estilos que criam a cena pela fala
- Pedido do Igor: estilo é código no robô, não cena pronta. Três estilos novos (`robo/encena/`) criam uma cena NOVA pela fala de cada parte: bonecos em cenário 3D, desenho animado e peças 3D (painel, dominó, balança, contador, mergulho, placar).
- 1 pedido de IA grátis por vídeo; o código confere a receita (texto na tela só se estiver no roteiro). IA fora do ar: a cena sai pelas palavras da fala. Leva menos de 1 min por 2 cenas.
- Notícia triste não usa esses estilos. Falhou: fotos naturais. Cores e faixa livre de texto: `config.yml` → `estilos` → `cena`.

## 25/12/2026 — [motor] notícia em cartão de texto também ganha desenho
- Pedido do Igor: no teste do Giro 60 a 1ª notícia (reforma tributária) saiu em cartão, sem cena. Com os estilos que criam a cena, o cartão simples vira desenho.
- Gráfico do Banco Central, mapa, placar e cartão de modelo continuam. O desenho falhou: volta o cartão. Nos outros estilos nada muda.

## 2026-12-25 — Vídeo longo de domingo em tela cheia, com cenas desenhadas **[motor]**
- Pedido do Igor: levar o visual novo do Sabia Não? para os outros canais. Fica em `robo/longo` (`canal.js` = o que é só deste canal). Desenhos e fonte no repositório: nada novo para instalar.
- Placar é tabela escrita pelo código com o resultado da ESPN; a IA não toca nele. Bicho e camisa não entram (viram clube).
- DESLIGADO (`config.yml` → `semana.montagem: animada`). Teste: Actions → semana → `montagem: palco` (manda no Telegram, não publica). Se falhar, sai o formato com painel, com a mesma voz.
- Ensaio curto daqui, com voz de reserva: a cota do gemini-3.6-flash já tinha acabado e o modelo de reserva fez as cenas. Cota do dia esgotada agora vai direto para a reserva.

## 25/12/2026 — [motor] fase 1: peças iguais vêm da fábrica
- Pedido do Igor: passar os canais antigos para o esquema novo. `cotas`, `aviso`, `youtube`, `fabrica`, `estilos`, `encena` e `papel3d` saíram daqui e moram em `fabrica/robos/`; aqui ficou só a ligação.
- O `npm ci` baixa a fábrica presa a um commit (`package.json`). Mudança lá só chega aqui quando esse commit for trocado; voltar atrás = commit antigo.
- Conferido: os 15 estilos e a conferência do MP4 saem idênticos, byte a byte, aos de antes. Falta ver rodando no Actions.
- Cuidado: não fechar o repositório `fabrica` sem dar chave de leitura aos robôs; o `npm ci` falha e o robô para.

## 25/12/2026 — [motor] filtro de assunto sério ampliado nos estilos
- Pedido do Igor: o filtro só pegava morte e tragédia; "homem é baleado" ou "casos de câncer" podiam sair com bonecos coloridos.
- `estilos.assuntoSerio` agora pega também violência, crime, doença, preconceito, desaparecimento, demissão em massa e fome. Nesses, só os estilos sóbrios da lista do canal.
- Ficam de fora de propósito: "tiro de meta", "presa" (bicho), técnico demitido. Mesmo `robo/estilos.js` nos cinco canais. Teste novo.

## 25/12/2026 — sem tela preta e sem tela parada
- Causa da tela preta: a montagem escurecia 0,25 s no começo e no fim (`robo/video.js`). O Giro 60 já tinha tirado. O 1º quadro é a capa nas redes.
- A abertura nasce com o título na tela (quadro 0), em vez de ele entrar depois.
- Tela parada: notícia sem foto vira só texto e nada se mexia. Agora uma luz suave atravessa o fundo (`robo/visual.js` → `CSS_LUZ`).

## 25/12/2026 — melhorias que vêm da fábrica
- Conserto (`fabrica/robos/conserto`): tela preta, imagem parada e volume são arrumados no vídeo pronto. O que sobrar refaz o vídeo 1 vez; depois ele sai com aviso.
- Aprender (`fabrica/robos/aprender`, `config.yml` → `aprender`): a escolha do assunto e a abertura recebem o que rendeu mais e menos. Só desempata. Horário não muda sozinho.
- Cortes (`fabrica/robos/cortes`, `config.yml` → `semana.cortes`): 2 notícias do resumo da semana viram vídeo curto e chegam no Telegram. Não publica.
- Métricas com fila própria: na dos giros a coleta era cancelada quando outra tarefa entrava na espera (Giro 60, de 23 a 25/12).

## 26/12/2026 — carimbo não afirma mais que a notícia
- Pedido do Igor: saiu "RENOVOU" para o Ancelotti (só "não pretende deixar") e "ACERTADO" para o Richarlison (só acordo verbal).
- `modelos.carimboHonesto`: o carimbo que afirma um fato só fica se a FALA disser esse fato. Senão troca por outro que sirva, por "EM NEGOCIAÇÃO", ou a cena volta a ser de foto.
- Rodada nos cartões já feitos: mudou os 3 errados (e 1 "RECORDE" virou "MARCA"); os outros ficaram iguais.
- O revisor do vídeo passou a comparar imagem e fato: lugar, categoria, época e tom. Falta ver com o Gemini de verdade.

## 26/12/2026 — vídeo com estilo pontilhado não passa mais do tamanho
- No Giro 60, "risografia" e "jornal em retícula" deram 96 e 56 MB (o limite do Telegram é 50). O robô refazia no visual natural: perdia o estilo e gastava o dobro.
- A montagem final agora tem teto de tamanho (`fabrica` → `tetoDeTamanho`). Vídeo leve sai igual.

## 27/12/2026 — auditoria de 12/12, item 6: palavra de polícia fora de contexto e promessa sem entrega
- Caso real: "Rodrigo Caetano procurado" (V261210-1) soava como caso de polícia; "Golaço de Mbappé" prometia na tela um gol que o canal não pode mostrar (este já fica fora desde o PR #3/#8, `ehLance`).
- Novas listas no `config.yml`, fáceis de completar: `termos_ambiguos` (palavra → troca sugerida), `contexto_policial` e `promessas_visuais`. `regras.js → termosAmbiguos` só reclama se as matérias da notícia NÃO forem policiais; `promessasVisuais` olha abertura, título e telas. Os dois alertas são GRAVES no editor (corrige até 2×, senão corta).
- Prompt do roteiro ganhou as duas regras com exemplos ("Atlético procura Rodrigo Caetano"; "Mbappé marca e Real vence"). Em todos os giros guardados, só o V261210-1 é barrado, nos 2 casos. +1 teste (149).
- Fica para o Igor: "procurado por clube" é sondagem; hoje o robô troca a palavra, não corta a notícia.

## 27/12/2026 — pilotos de tática com times históricos (`confronto/`)
- Pedido do Igor, em 3 rodadas: a versão com notas, simulação e placar foi descartada; a de 3 duelos virou dois vídeos de ~48 s: `como-jogavam` (sem duelos) e `dois-duelos`.
- Autorizado por ele só aqui: nomes reais e uniformes reais (sem escudo nem marca). Câmera que aproxima, bonecos com cabelo e barba de cada um, "antes e depois" e votação A/B/C do próximo vídeo.
- Um canal, dois idiomas: a imagem é uma só, sem texto em português ou inglês, e as duas narrações duram o mesmo. A faixa em inglês sobe à mão no YouTube Studio (a API não aceita).
- Fontes do jeito de jogar em `confronto/times.json`. Não publica nada; voz Kokoro (zero cota). `ferramentas/voz.py` ganhou o campo `idioma` (padrão pt-br).

## 27/12/2026 — testes dos modelos da nova grade (1 post de notícia + 1 de tática por dia)
- Decisão do Igor: notícia às 12h30, já com os placares de ontem rapidinho; o 2º post é tática (duelo, time histórico ou time em alta), em português com legenda e pronto para o inglês. **Ainda não ligado**: os horários do `config.yml` não mudaram.
- Giro: `placar.js → porPlacares` põe 1 cena no fim (até 7 jogos na tela, 3 na voz), escrita pelo código. Liga com `placar_de_ontem: true` na edição do `config.yml` (hoje desligado). ESPN fora do ar: o giro sai sem ela.
- Tática: `confronto/movimentos.js` tem 11 movimentos prontos em 7 formações (os lugares seguem a ordem da ESPN), legenda na tela e 2 vídeos novos: `holanda-74` e `barcelona-hoje`. +2 testes (152).
- ESPN testada: escalação e formação completas nos jogos atuais; nos antigos varia (2010 sem jogadores; antes de 2011, sem formação).
- Falta: a IA escolher o tema e escrever o roteiro sozinha, a checagem de 2 fontes, e trocar a grade (`config.yml`, `pautas.yml` e a recepção da Cloudflare).
- Ajuste do Igor: a votação do fim oferece o mesmo tipo de vídeo. Time em alta → outros times em alta (Flamengo, Arsenal, PSG); histórico → outros históricos (Brasil 82, Santos 62, Milan 89); duelos só no duelo.

## 27/12/2026 — nova grade ligada: notícias 12h30 e tática 19h
- `config.yml` com 2 edições (saem placar 8h e fechamento 23h50; o código fica); `placar_de_ontem: true` no giro; crons e largadas novos. **Precisa rodar "Instalar a recepção (Cloudflare)" depois do merge.**
- `robo/tatica.js`: o código escolhe tema, cenas e desenhos; a IA lê as matérias e escreve. Fato sem 2 veículos não vira cena. Time sem ficha usa boneco padrão; escalação sem número confirmado sai sem número.
- Votos: a Meta não nos deixa ler comentários (falta permissão), então o Igor manda `/voto B`. Sem voto, vai a 1ª opção. A fala agora diz "o mais votado ganha vídeo".
- A reserva cobre também as 19h. "Teste do Telegram" ganhou a opção de fazer um vídeo de tática sem publicar.

## 28/12/2026 — [motor] YouTube: API primeiro, Buffer de reserva (veio do E Você?)
- Pedido do Igor: o Buffer grátis só aceita 1 vídeo por dia no YouTube, e muitos vídeos não entravam lá. Agora o curto sobe pela API oficial (`youtube_direto: true`, `cliques.js → enviarYoutube`), logo depois do horário.
- O Buffer fica de reserva: sem os 3 segredos, vai por ele como antes; API recusou (token, canal, cota) ou falhou 3 vezes → Buffer na hora; Buffer recusou → pacote à mão. Uma rede recusada no Buffer não derruba mais a outra (TikTok sai mesmo se o YouTube for recusado).
- Métricas do vídeo que subiu direto vêm do YouTube. Falta: o Igor criar os 3 segredos (`docs/youtube-automatico.md`); dá para usar o mesmo app do Google dos outros canais. +1 teste.

## 28/12/2026 — [motor] fonte única confiável aprova
- Pedido do Igor: "se tiver uma fonte única e ela for confiável, pode aprovar". Antes, fato com 1 veículo só (sem fonte oficial) era rebaixado e o fato central derrubava a notícia.
- Agora vale se o veículo for de confiança: Agência Brasil, g1, O Globo, Valor, ge, Folha, Estadão, CNN Brasil, BBC, Reuters, AP e AFP (`regras.js → FONTES_UNICAS_CONFIAVEIS`; mais nomes em `config.yml → fontes_unicas_confiaveis`). Fica anotado em `fonte_unica_confiavel`.
- O resto da grande imprensa (R7, Terra, Metrópoles…) continua precisando de um 2º veículo. O veto da IA continua valendo. +1 teste.

## 28/12/2026 — sondagem fora do giro (pedido do Igor)
- `regras.js → ehSondagem` barra antes da IA "procurado por", "sonda", "interesse", "pode ser", "cogitado", "na mira", "perto de"; fica se a manchete já traz o fato (acerta, anuncia, oficializa, fecha com…). Proposta recebida e negociação oficial continuam. Triagem (nota 0) e encomenda também.
- Nas manchetes reais, barrou "Rodrigo Caetano é procurado por gigante" e "Vasco fica perto de reforço". +1 teste.
- A reserva do YouTube que eu tinha feito no mesmo PR saiu: o main já sobe pela API primeiro, com o Buffer de reserva (PR #31/#33).

## 28/12/2026 — [motor] evitar imagem fora do assunto
- Pedido do Igor. Imagem de IA também só entra conferida.
- Novo robo/temas.js + assets/temas.json: acervo aprovado a olho por tema, achado pelas palavras da notícia. Vale com a conferência fora do ar.
- Imagem usada descansa 5 dias (config descanso_imagens_dias) e a recusada numa pauta (editor ou "cena N: ...") não volta em nenhuma; as do acervo saem com 2 recusas.
- O roteiro agora diz imagem_mostra e imagem_evita, e a conferência reprova pelo que não pode aparecer. Falta ver com o Gemini de verdade.

## 28/12/2026 — [motor] aberturas, fundo dos cartões
- Pedido do Igor. Abertura: a imagem chega com impulso e a 2ª entra a 1,5 s (config abertura_corte_seg); se a 1ª notícia é cartão, a abertura mostra a foto e o cartão vem depois. O título da abertura tem que dar para entender sem som.
- Cartões ganham atrás uma foto do acervo aprovado por tema, escurecida (config cartao_com_fundo). Vídeo que o editor mandou refazer sai com o cartão liso.
- Edições de placar: o título da abertura é o resultado do jogo de destaque, não "Fechamento da noite".
## 28/12/2026 — [motor] voz sem áudio e quadro preto (conserto de 25/12 trazido para a versão de hoje)
- O Gemini às vezes responde "ok" sem áudio, e o vídeo saía com a voz de reserva à toa: `voz.js` pede mais 1 vez antes. Vale para todo vídeo.
- Vídeo longo em tela cheia (hoje desligado): fotos de ensaio antes da primeira, para não abrir com 1 quadro preto.
- Resumo da semana: `semana.semPromessaVazia` troca abertura, capa, título e descrição que citem notícia que ficou de fora (o VARzeiro prometeu Neymar).
- Falta ver no Actions: o quadro preto só aparece lá.
## 29/12/2026 — Redator final: a última leitura do texto antes da voz **[motor]**
- Pedido do Igor: um passo de redator/editor final em todos os canais, para prevenir erro. O editor apontava o defeito, mas quem consertava era a reescrita do roteiro inteiro; se o defeito voltava, saía com "ficou assim". Foi ao ar, no E Você?, "Agora e com voce", sem nenhum acento.
- `robo/redator.js` (igual nos 5 canais): 1) limpeza pelo código (acento que falta, palavra dobrada, pontuação), que roda também logo antes de gravar a voz (pega placar, história e ajuste à mão); 2) 1 pedido à IA por pauta, que devolve só o trecho errado e o certo. O código recusa correção que mexa em número, nome, negação ou "segundo/investigado", e desfaz a que cria alerta.
- O que contradiz os fatos volta para o editor: 1 chance de corrigir; insistiu, vale a regra de sempre (corta ou descarta).
- Fica gravado em `pauta.redator` o que ele mudou, recusou e barrou. IA fora do ar: vale a limpeza do código. Desliga em `config.yml → redator_final`. Testes em `robo/teste-redator.js`.

## 29/12/2026 — estreia da tática travou depois do vídeo pronto
- O vídeo do PSG foi feito e aprovado, mas a produção parou ao anotar o registro: `tatica.js → produzir` não devolvia a lista `imagens`. O "Teste do Telegram" não passa por essa etapa. Consertado, com teste que confere todos os campos (+1).
- Blog do jogo Football Manager e site de fantasy (rotowire) não contam mais como fonte. Os fatos de hoje se sustentam sem eles.

## 29/12/2026 — [motor] legenda na hora da fala
- O Igor viu no E Você? (E261229-1): legenda fora da voz. O corte entre os trechos caía na pausinha de uma vírgula, e a 1ª palavra de um trecho ia parar no anterior. `voz.escolherCortes`: a pausa comprida vale mais que a mais perto, sem saltar para uma longe.
- A hora de cada palavra era calculada pelo tamanho dela (erro típico de 0,2 s, até 1 s). Agora o faster-whisper (grátis, no próprio servidor) escuta cada trecho: `robo/palavras.js` + `ferramentas/palavras.py`. O texto na tela segue sendo o do roteiro.
- Falhou o faster-whisper: usa as pausas do áudio (`sincronia.js`), e o vídeo sai igual. +2 testes. Falta ver o primeiro vídeo no Actions.
- O vídeo longo em tela cheia (`robo/longo`, desligado) continua com as pausas.

## 30/12/2026 — reservas V261222-6 e V261223-2 refeitas
- Pedido do Igor: as duas eram de antes da correção das capas e ainda começavam com a tela preta. Mesmo texto, produção nova com o motor de hoje (`producao_pedida`, o caminho de sempre). Nenhuma foi publicada.
- Visto de passagem, sem mexer: a tática das 19h de 29 e 30/12 ficou pronta e não saiu. `producao.js` quebra em `res.imagens.length` (o vídeo de tática não tem `imagens`) depois de o editor aprovar, e a pauta para em `com_video`.

## 30/12/2026 — teste de aquecimento (TikTok e Instagram)
- Pedido do Igor: saiu do `CLAUDE.md` (regra 2) a frase "Nunca robô que imita gente para postar, seguir ou curtir". Publicar só pelas APIs oficiais continua valendo.
- Teste de 14 dias em `docs/aquecimento.md`, feito à mão. Nenhum robô de curtir, seguir ou assistir foi criado.

## 30/12/2026 — aquecimento: primeira sessão no Instagram
- Pedido do Igor. Feita pelo Claude no Chrome (não à mão, como dizia o teste): 3 perfis seguidos, 3 curtidas, 3 posts salvos, nenhum comentário. Só o @var.zeiro; as outras contas esperam o resultado deste teste.
- TikTok não feito: o Chrome está logado em outra conta. Detalhes em `docs/aquecimento.md`.
- Visto: a bio do Instagram ainda fala em "zoeira" e "tipos de torcedor" (a do TikTok já está na linha nova), e há um post com capa preta.

## 30/12/2026 — tática das 19h volta a ser agendada
- Causa: o vídeo de tática é desenhado e não traz a lista `imagens`; `producao.js` quebrava ao contar as imagens, depois de o editor aprovar, e a pauta parava em `com_video` (29 e 30/12). Agora conta zero e segue (`registroDoVideo`).
- +1 teste, que vai do vídeo pronto até o agendamento das 19h. Os dois vídeos parados (V261229-2 e V261230-2) não foram publicados nem mexidos: quem decide é o Igor. Falta ver a próxima tática no Actions.

## 30/12/2026 — aquecimento: dia 1 adiantado no Instagram + ideias
- Pedido do Igor: fazer hoje o dia 1 (31/12) e ir juntando informações e ideias. Mais 5 perfis seguidos (8 no total), 3 curtidas, 3 salvos, nenhum comentário, sem bloqueio. TikTok continua pendente.
- Referências, números e 6 ideias em `docs/ideias-referencias.md`. Nada mudou no robô.
- 30/12/2026 (noite): **piloto dos assuntos em alta, LIGADO** (pedido do Igor; 1º dia "alta": 31/12). `robo/assuntos.js` lê a lista pública da central (`assuntos/base.json`):
  dia sim, dia não, as manchetes desses assuntos entram na triagem e são checadas primeiro (até 2); no outro dia só marca, para comparar. Checagem, editor e filtros iguais.
  Simulação de 25 a 30/12: a lista tem pouco futebol forte; por isso as sugestões valem até 24 h (com 14 h, metade dos dias ficava sem nada). +3 testes.

## 31/12/2026 — legendas sem aviso de IA
- Pedido do Igor: saíram "Vídeo narrado por IA", o parágrafo do quadro tático e "sem ligação com os clubes" de todas as redes e do resumo da semana. Ficam a checagem, as fontes e os créditos.
- A marcação oficial de IA continua ligada no TikTok e no YouTube. No Instagram e no Facebook o robô não manda marcação: a frase era o único aviso.
- Vale para tudo o que for publicado daqui em diante; o que já está no ar ou agendado no Buffer não muda.

## 31/12/2026 — tela dos vídeos longos sem "narração por IA"
- Pedido do Igor: a frase saiu da tela dos vídeos longos, como já tinha saído das legendas. A marcação oficial de IA do YouTube continua ligada.

## 31/12/2026 — tela sem "Imagem gerada por IA"
- Pedido do Igor: a imagem de IA agora mostra "Imagem ilustrativa", como as fotos de banco (que têm também o autor).
- O revisor não cobra mais a frase, mas continua barrando rosto que parece real em imagem de IA (reconhece pela falta do autor).
- A marcação oficial de IA continua ligada no TikTok e no YouTube. No Instagram e no Facebook não há mais aviso de IA nenhum vindo do robô.

## 31/12/2026 — tática do PSG (V261229-2) sai em 01/01 às 15h
- Pedido do Igor, a partir do aviso "falta a conferência" do Escritório. O vídeo tinha parado no erro da contagem de imagens; prazo renovado e produção refeita.
- O conserto de 30/12 funcionou no Actions: o editor aprovou e o robô agendou sozinho. Placar da campanha conferido (14 jogos, 11 vitórias, 31 gols).

## 31/12/2026 — tática "mesmo técnico, vários desenhos" entra no rodízio
- Ideia do Igor (reel do @meetrenato), aprovada depois do piloto: 4º tipo das 19h, um jogo por ano e uma formação por jogo; fecha com "Comenta o ano".
- Só escalação e formação da ESPN (sem pesquisa). Temas: Abel, Guardiola, Simeone, Arteta e Deschamps, conferidos um a um; menos de 4 desenhos, troca o tema.
- Formações novas: 3-4-1-2 e 3-1-4-2 (valem para todos os tipos). A legenda agora troca por algarismo também no começo da frase ("Dois mil e...").
- Problema: a sigla do time muda na ESPN em português (MNC virou MCI). Klopp, Ancelotti e Inzaghi ficaram fora: só 3 desenhos completos.

## 31/12/2026 — [motor] ressalva na fala, duelo como suposição, Coventry e marcação de IA na Meta
- Conferência dos vídeos do dia (pedido do Igor): o giro disse "acertaram" com a assinatura pendente, e o duelo Brasil 82 x Holanda 74 contou como fato um confronto imaginado. Agora o código barra os dois (`regras.js → ressalvaPerdida`, `tatica.js → efeitoComoFato`).
- "Conventry City" vem errado da ESPN: trocado no `config.yml → placar.nomes`, também nos jogos já gravados que o resumo de domingo reaproveita.
- Instagram e Facebook passam a receber a marcação oficial de IA (`is_ai_generated`), como TikTok e YouTube. As frases de IA continuam fora da legenda e da tela.
- Nas 53 pautas gravadas, a trava da ressalva só pegou o caso real (V261231-1). +1 teste. Falta ver no app se o rótulo aparece, sobretudo no Facebook (o robô usa a API v23.0).
