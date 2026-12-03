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
