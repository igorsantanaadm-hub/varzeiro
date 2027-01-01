# CLAUDE.md — Robô VARzeiro

## O que é este repositório
Robô que produz **2 posts por dia** para o canal **VARzeiro** (27/12/2026): **12h30 "Giro da bola"** (vídeo vertical de 30 a 75 s
com 3 a 5 notícias, na ordem de impacto, narrado por IA, e no fim os placares de ontem, rapidinho) e **19h tática** em pixel art
(`robo/tatica.js`: time em alta, time histórico, duelo e mesmo técnico, um por dia). As edições "Placar de ontem" (8h) e "Fechamento da noite" (23h50)
saíram da grade; o código delas continua (`robo/placar.js`). Placares e escalações: **API pública da ESPN** (grátis, sem chave, não oficial).
Criado em 02/12/2026 a partir do motor do **Giro 60** (mesmo código, outra linha editorial).
**Resumo da semana** (fase 2, 15/12/2026): todo domingo às 9h07, um vídeo LONGO e DEITADO (16:9, 4 a 9 min) para o YouTube
com as notícias que foram ao ar nos giros da semana e os placares da semana (`robo/semana.js`, `robo/horizontal.js`,
`semana.yml`). Sobe direto pela API do YouTube (`robo/youtube_envio.js`; o Buffer só publica Shorts).
Fase 2 ainda não feita (pedido do Igor): 1 vídeo de curiosidades por semana e
foto real do jogador quando a notícia é sobre ele (só foto com licença livre, ex. Wikimedia Commons, com crédito na tela).
Publica no Instagram e no Facebook (API da Meta) e no YouTube e no TikTok (Buffer). Quem aprova é o **editor**
(agente revisor, `robo/revisor.js`); o Igor só recebe os avisos no Telegram.

O **motor** (Telegram, cliques, Cloudflare, produção, voz, Meta, Buffer, editor automático) veio do Giro 60, que juntou o
do **Sabia Não?** com a coleta e checagem do **Jararaca**. O que vale para todos leva **[motor]** no diário.

Documentos: `docs/configurar.md` (contas e segredos), `docs/meta.md` (Meta e Cloudflare), `docs/custos.md` (cotas).

## Quem é o dono
Igor: pouca experiência com programação, constrói com IA. Portanto:
- Explique em português simples o que vai fazer **antes** de fazer, e o que ele precisa clicar, passo a passo.
- Código simples, com comentários em português. Prefira 1 arquivo claro a 5 abstrações.
- Antes de adicionar **qualquer serviço, conta ou dependência nova**, pergunte e diga se tem custo ou limite grátis.

## Regras que não se quebram
1. **Custo zero.** Nada que exija cartão de crédito. Cotas em `docs/custos.md` (várias são somadas com os outros robôs).
2. **Sem risco para as contas e grátis** (revisto em 28/11/2026). Publicar só pelas APIs oficiais (Meta, Buffer). Ler dado público
   (RSS, Google News, página de matéria) pode, mesmo sem API.
3. **IA da operação: qualquer uma, desde que grátis** (revisto em 28/11/2026). Hoje: Gemini (texto e voz), Cloudflare (imagem)
   e **Groq de reserva** (01/12/2026): se o Gemini falhar de vez, a mesma pergunta vai para o Groq (`servicos.js → groq`).
4. **Segredos só no GitHub Secrets.** Nunca em arquivo, log ou commit. Nunca imprima variáveis de ambiente.
5. **Testes rodam sem chaves nem internet** (`npm test`). Todo workflow roda os testes antes; se falhar, o robô não roda.
6. **Aprovação pelo agente revisor** (revisto em 30/11/2026; antes: "nada sem aprovação humana"). O `robo/revisor.js` aprova pauta
   e vídeo (ele ASSISTE o vídeo pelo Gemini; reserva: Groq olha quadros) e agenda no horário da edição; quem decide é o código
   (`decidirPauta`/`decidirVideo`), a IA só aponta problemas. Revisto em 01/12/2026: em `revisor: sozinho` **nunca espera o Igor**.
   **Na dúvida, fica de fora**: notícia com problema de conteúdo que a correção não resolve é cortada; imagem que não
   combina sai (fundo da editoria). **O giro tem que sair**: faltando notícia, o robô volta a procurar (rodadas extras,
   repescagens, novo giro se o editor descartar); a checagem nunca afrouxa. Freio de emergência: `revisor: desligado`.
7. **Notícia estraga.** Cada giro tem `vence_em` (config `validade_horas`); depois disso o robô não produz nem publica.

## Redator final (29/12/2026)
`robo/redator.js` (igual nos 5 canais, testes em `robo/teste-redator.js`): última leitura do texto antes da voz ou da arte. Limpeza pelo código + 1 pedido
à IA, que devolve só trechos. O código recusa troca de número, nome, negação ou ressalva; o que contradiz os fatos volta para o editor (`revisor.js`).
Mudou aqui? Leve o mesmo arquivo para os outros canais (`[motor]`). Desliga em `config.yml` → `redator_final`.

## Linha editorial (checada por código, não só por prompt)
- **Notícias e resultados do futebol, com humor de resenha e SEM TORCER** (02/12/2026). Pode vocabulário de futebol e
  piada leve sobre o jogo; nunca deboche de torcida, clube, jogador ou árbitro, nem veredito em lance polêmico
  (diz o que aconteceu e o que a arbitragem disse). Briga, lesão grave, racismo e morte: tom sério.
- Abertura: 1 fato só, o mais forte, até 9 palavras (nunca lista). De 3 a 5 notícias na ordem de impacto, 30 a 75 s.
  Série única: "Giro da bola". No máximo 1 notícia de violência por giro.
- Especulação ("sonda", "interesse", "pode ser") não é notícia: contratação só quando anunciada ou acertada.
- Negócio que a checagem diz estar pendente ("falta assinar"): a fala tem que dizer (`regras.js → ressalvaPerdida`).
- **Nunca imputar crime sem condenação**: "investigado", "suspeito", "acusado de".
- Cada notícia: fato central (placar, autor do gol, contratação) confirmado por **2 veículos independentes** ou **1 fonte
  oficial** (cbf.com.br, conmebol.com, site do clube…). Agência republicada conta como 1 veículo (`regras.js → aplicarRegras`).
- **Exceção: post de tática** (27/12/2026, decisão do Igor): nomes reais e cores de uniforme reais, em bonecos de pixel art. Nunca escudo, marca ou
  patrocinador, nem placar, nota ou quem venceria.
- **Imagens sem escudo, uniforme ou cores de clube real, sem logotipo, troféu oficial nem rosto de jogador**; nada de trecho
  de jogo (direitos de transmissão). Imagem de IA aparece como "Imagem ilustrativa" (31/12/2026, pedido do Igor), com o rótulo oficial de IA ligado nas 4 redes.
  Fontes de imagem na ordem de `ordem_imagens` (fotos livres do Openverse/Wikimedia só com as licenças de `licencas_imagem`,
  Pixabay, IA), todas conferidas por IA contra a notícia; crédito (autor/licença) na tela e na legenda das redes.
  Arbitragem usa cartão de texto+número com apito (`cartoes` no config.yml), sem foto. Acervo: `robo/acervo.js`.
- Memes de terceiros: não (direitos e risco para a conta). O humor vem do texto.
- Legenda da narração palavra por palavra e telas animadas. Números por extenso na fala, em algarismos na tela.
- Legenda da rede sempre com os veículos de cada notícia e o aviso de IA (montada por código em `legendaRede`).

## Arquitetura
- **GitHub Actions** faz tudo: `pautas.yml` (largadas 10h37 e 16h43 + repescagens), `cliques.yml`, `producao.yml`, `rotina.yml` (só o token da Meta),
  `recepcao.yml`, e os testes manuais (`teste.yml`, `meta.yml`, `buffer.yml`, `amostra_voz.yml`).
- **Telegram** é a interface; a **recepção na Cloudflare** (`cloudflare/`) acorda o robô na hora do clique e do agendamento.
- **Estado em arquivos no repo**, gravados pelo workflow: `pautas/<id>.json` (um giro), `dados/temas.jsonl`
  (cada manchete usada ou barrada, e por quê), `dados/noticias.jsonl` (o que foi ao ar, com fontes), `dados/videos.jsonl`.
- **MP4 nunca no repo**: artefato do Actions (7 dias) + cópia no Telegram.
- Node 22, `js-yaml` e `playwright-core` (Chrome do servidor). FFmpeg e Kokoro só na produção.

## Fluxo das edições de placar (`robo/placar.js`, fora da grade desde 27/12/2026)
ESPN (`scoreboard?dates=AAAAMMDD&lang=pt&region=br`, 3 dias por causa do fuso) → só jogos encerrados do dia → um bloco por competição
(ordem de `config.yml → placar.ligas`) → roteiro escrito pelo CÓDIGO (placar por extenso) → editor (`revisarPlacar`: confere cada placar
contra a ESPN; errado é remontado, depois cortado) → produção com cartões de placar (`visual.js → htmlPlacar`) → agenda.
ESPN fora do ar: placar pelas manchetes (2 veículos por resultado), com aviso "pode estar incompleto" e alerta ⚠️.

## Fluxo do post de tática (`robo/tatica.js`, temas em `tatica_temas.yml`)
Tipos em rodízio → tema (o mais votado: `/voto B` no Telegram; senão, o 1º ainda não usado) → escalação, formação, camisas e tabela da ESPN (ou escalação
escrita no arquivo) → Tavily + Gemini listam afirmações táticas → `aplicarRegras` (a mesma regra das notícias) → só fato CONFIRMADO vira cena, ligado a um
movimento pronto (`confronto/movimentos.js`; duelos em `respostas.js`) → a IA escreve as falas (pt e en) → código e 2ª leitura conferem; cena ruim sai →
menos de 2 jogadas: troca o tema (até 3 por tipo) → `confronto/render.js` → revisor assiste → 19h. Fato de time histórico fica em `dados/tatica_fatos.json`.
**Mesmo técnico** (31/12/2026): 4 ou 5 jogos do mesmo técnico, um por ano, cada um com uma formação (`tecnicos` no `tatica_temas.yml`, `confronto/linha-do-tempo.js`).
Só dados da ESPN, sem pesquisa e sem dizer como o time se movia; fecha com "Comenta o ano", sem votação A, B, C. As siglas dos times são as da ESPN em português (City = MCI).
Teste sem publicar: Actions → "Teste do Telegram" → escolher o tipo.

## Fluxo de um giro
`pautas.js`: RSS (rodízio entre feeds) → filtro de não-notícia e assunto repetido → triagem pela IA (nota, assunto,
editoria) → checagem uma a uma (Tavily + Gemini + `aplicarRegras`) até juntar 5 → `escolherNoticias` (máx. 2 por
editoria) → roteiro (1 cena por notícia) → travas + revisão → agente revisor (corrige até 2×, aprova sozinho) → produção → revisor assiste o vídeo → agenda 12h30.
Com `revisor: desligado`, os botões do Telegram (`cliques.js`) voltam a esperar o Igor.

**Piloto dos assuntos em alta** (30/12/2026, `robo/assuntos.js`, `config.yml → assuntos_em_alta`): dia sim, dia não, até 2 notícias de assuntos da lista da central
passam na frente na checagem; no outro dia só marca. A pauta guarda `piloto_assuntos.grupo` e a notícia, `em_alta`. Comparar só com 8+ giros maduros de cada lado.

## Estoque de reserva (22/12/2026: `robo/reserva.js`, `robo/atemporal.js`, `reserva_temas.yml`, `reserva.yml`)
Uma vez por dia, se há menos de 3 guardados, faz um vídeo que não envelhece ("Curiosidade da bola", 1 tema em 4 partes), com a mesma checagem,
editor e produção do giro. Fica guardado (`reserva: true`) e só sai se, 90 min depois do horário (12h30 e 19h), nada saiu nem está agendado.

## Fluxo do resumo da semana (`robo/semana.js`)
Giros com status `video_aprovado` dos últimos 7 dias → uma notícia por cena, sem repetir assunto (fica a mais nova) → a IA
escolhe quase todas (até 10) e escreve a fala longa e o título do capítulo (a TELA é a do giro, já conferida) → travas + revisão (a mesma
do giro); problema grave → reescreve 1 vez → o que sobrar no capítulo é cortado → placares da semana (jogos das edições de
placar, ESPN) no fim → `producao.produzir` faz as cenas em pé (narração em partes) → `horizontal.js` põe a cena à esquerda e um
painel de capítulos à direita (1920×1080) e faz a capa → YouTube (público, marcado como IA, categoria 17) só se tudo estiver
limpo e os segredos existirem; senão, Telegram + artefato para subir à mão. Registro em `semana/S<AAMMDD>.json`.

**Tela cheia (25/12/2026, em teste, `semana.montagem: palco`):** `robo/longo/longo.js` desenha o vídeo longo já deitado, com cenas criadas pela IA. `canal.js` guarda cores,
regras e o cartão deste canal; `longo.js` é igual nos 3 robôs; `palco-kit`, `palco-receita` e `diretor` são cópias da fábrica (mude lá e copie).

## Peças da fábrica (fase 1, 25/12/2026)
`robo/{cotas,aviso,youtube,fabrica,estilos}.js` são só ligações: o código mora em `github.com/igorsantanaadm-hub/fabrica`, pasta `robos/`
(com `encena/` e `papel3d/`), e o `npm ci` baixa a versão presa ao commit do `package.json`. Para mudar uma peça, leia o `robos/README.md` de lá.

## Convenções
- Fuso `America/Sao_Paulo`. Cron em UTC e **fora da hora cheia**.
- IDs: `V<AAMMDD>-<n>` (ex.: `V261203-1`).
- Edições, horários e largadas em `config.yml → edicoes`; se mudar, mude também o cron do `pautas.yml` e rode "Instalar a recepção (Cloudflare)".
- A edição de uma rodada é a da **largada mais recente** (`agenda.js → edicaoDaRodada`): rodada atrasada nunca vira edição do dia seguinte.
- Grupo de concorrência `giro-dados`: o GitHub guarda só 1 execução esperando. Toda rodada de pautas chama a `redeDeSeguranca`.
- Avisos no Telegram (07/12/2026): sem "🚀 no ar", sem "📊 Uso", sem resumo noturno e sem relatório de segunda. Erros sempre avisam.
- Erros: avisar no Telegram com o nome do passo. Nunca falhar em silêncio.
- **Quem guarda é o código, não a IA.**

## Diário de bordo (obrigatório)
Ao terminar cada tarefa: acrescente em `docs/diario.md` data, o que foi feito, decisões e problemas (máximo 5 linhas).
Mensagens de commit em português, explicando o porquê. Serviço novo → anotar em `docs/custos.md`.
