# Custos e limites grátis — VARzeiro

Tudo no plano grátis, sem cartão. **Atenção:** várias cotas são **por conta**, não por robô: o VARzeiro divide
com o Jararaca e o Sabia Não? tudo o que usa a mesma conta ou a mesma chave. Estimativas para 1 giro por dia (02/12/2026).

| Serviço | Plano | Limite grátis | Uso estimado do VARzeiro | Anotado em |
|---|---|---|---|---|
| Telegram (bot próprio) | grátis | sem limite prático | — | 24/11/2026 |
| Gemini (texto) | grátis, chave compartilhada | cota por minuto e por dia do modelo | ~12 chamadas por edição (triagem, até 8 checagens, roteiro, revisão) + agente revisor 1 a 7 (leitura final; cada correção = roteiro + revisão + leitura) ≈ 27 a 40/dia; e o revisor ASSISTE cada vídeo (1 chamada com o vídeo + 1 a mais se refizer) | 30/11/2026 |
| Gemini TTS (voz principal) | grátis, mesma chave | cota não publicada (relatos de ~10 pedidos/dia) | 2 por dia (1 por vídeo); se acabar, o Kokoro grava | 24/11/2026 |
| Gemini (arquivos: vídeo para o revisor) | grátis, mesma chave | até 20 GB guardados por projeto, cada arquivo some em 48 h (o robô apaga na hora) | 2 a 4 vídeos/dia de ~1 min (vídeo conta ~300 tokens por segundo na cota de texto) | 30/11/2026 |
| **Groq** (reserva da IA) | grátis, sem cartão (console.groq.com) | por modelo: ~30 pedidos/min, 1.000/dia, 8.000 tokens/min, 200 mil tokens/dia (gpt-oss-120b; dez/2026) | só quando o Gemini falha: até ~40 chamadas no dia ruim; quadros do vídeo: 1 chamada por notícia (qwen3.8-27b, 3 imagens) | 01/12/2026 |
| Kokoro (voz reserva) | grátis | roda no servidor do Actions (modelo em cache) | — | 24/11/2026 |
| **Tavily** (busca das matérias) | grátis | **1.000 créditos/mês por conta** | 1 a 2 créditos por notícia checada, até 10 por edição ≈ **300 a 500/mês**; em dia fraco as rodadas extras checam até +16 (01/12/2026) | 24/11/2026 |
| **GitHub Actions** | grátis (repo **público**: sem limite de minutos) | **2.000 min/mês por conta, somando todos os robôs** | pautas ~4 min × 2, produção ~6 min × 2, cliques ~1 min × ~12, segurança 8/dia ≈ **900 a 1.200 min/mês** | 24/11/2026 |
| Pixabay (fotos e vídeos) | grátis, mesma chave do Jararaca | 100 pedidos por minuto (Pexels: API fechada para cadastro; não usar nem sugerir, só se reabrir) | ~5 a 10 por vídeo | 24/11/2026 |
| Google News e feeds RSS | grátis, sem chave | o Google recusa muitos pedidos juntos (por isso o robô espera 1,5 s entre os feeds) | 12 feeds × 2 | 24/11/2026 |
| Meta Graph API (Reels) | grátis, app do Jararaca | 50 publicações por 24 h por conta | 2 por dia | 24/11/2026 |
| Cloudflare Workers (recepção) | grátis, mesma conta | 100 mil chamadas/dia | algumas dezenas | 24/11/2026 |
| Buffer (YouTube e TikTok) | Free | 3 canais por organização; 10 posts na fila por canal | 2 posts por dia por rede | 24/11/2026 |
| **ESPN** (placares, API pública não oficial) | grátis, sem chave nem conta | não publicado (é a API do site deles; pode mudar ou sair do ar sem aviso: aí o robô usa as manchetes) | ~17 ligas × 3 dias = ~51 pedidos por edição de placar, 2 por dia (+ até 5 releituras no fechamento) | 07/12/2026 |
| **Post de tática** (Tavily, Gemini, voz; mesmas chaves) | grátis | as cotas de cima | Tavily: 2 créditos por time pesquisado (até 6 no dia ruim) ≈ 60 a 120/mês, e time histórico já confirmado não gasta de novo; Gemini: 3 a 8 chamadas + 1 voz + 1 vídeo assistido; ESPN: ~25 pedidos | 27/12/2026 |
| **Openverse** (fotos livres) | grátis, sem chave | anônimo: 100 pedidos/min e 1.000/dia (por IP; no Actions o IP muda) | 1 a 2 buscas por cena ≈ 10 a 20 por vídeo | 07/12/2026 |
| **Wikimedia Commons** (fotos livres) | grátis, sem chave | sem cota fixa (pede User-Agent e uso moderado) | 1 a 2 buscas por cena | 07/12/2026 |
| Agência Brasil, Agência Senado, Agência Câmara (foto da matéria) | grátis, sem chave | citar a agência e o autor | quase nunca no futebol (só quando a agência é fonte da notícia) | 07/12/2026 |
| Conferência das imagens (Gemini, reserva Groq) | mesma chave do Gemini | mesma cota do Gemini | 1 chamada por candidata, no máximo `conferencias_max` (40) por vídeo | 07/12/2026 |
| GitHub Actions cache (acervo de imagens aprovadas) | grátis | 10 GB por repositório (cache sem uso some em 7 dias) | poucos MB por vídeo, 2 dias guardados (`acervo_dias`) | 07/12/2026 |
| Cloudflare Workers AI (imagens FLUX) | grátis | 10 mil neurônios/dia por conta; conta própria opcional em `CF_IMAGENS_*` | até ~5 imagens por vídeo (placar: nenhuma); acabou a cota, pausa a IA por `pausa_cota_imagens_horas` (4 h) | 07/12/2026 |
| YouTube Data API v3 (inscritos do canal) | grátis, sem cartão (chave YOUTUBE_API_KEY) | 10.000 unidades/dia | 1 consulta por dia | 04/12/2026 |
| YouTube Data API v3 (envio do resumo da semana, OAuth) | grátis, sem cartão (app próprio no Google Cloud, `YOUTUBE_CLIENT_*` e `YOUTUBE_REFRESH_TOKEN`) | 100 envios/dia; 10.000 unidades/dia (cada envio ~1.600) | 1 envio por semana + 2 consultas | 15/12/2026 |
| Vídeo longo em tela cheia (`semana.montagem: palco`, Gemini texto) | mesma chave do Gemini, grátis | cota do dia do gemini-3.6-flash (pequena; acabou, usa o modelo de sempre) | ~20 a 30 pedidos por domingo (mesma chave do sabia-nao: somam no mesmo dia); ~70 min de Actions; não usa foto nem imagem da Cloudflare | 25/12/2026 |

## Os dois limites que apertam

1. **Minutos do GitHub.** Os três robôs juntos podem passar de 2.000 por mês. Confira em GitHub → foto →
   Settings → Billing and plans → Usage antes de ligar o VARzeiro e de novo depois de uma semana.
   Repositório **público** não gasta minutos (mas o histórico de pautas fica visível; segredos continuam protegidos).
2. **Tavily.** Se o VARzeiro usar a mesma chave do Jararaca e do Sabia, os três somados podem passar de 1.000 créditos.
   Saída grátis: uma conta Tavily só do VARzeiro (um e-mail novo seu) e o segredo
   `TAVILY_API_KEY` deste repositório com a chave nova.

**faster-whisper (29/12/2026, hora de cada palavra da legenda).** Grátis, sem conta e sem chave: roda no servidor do GitHub (modelo "base", ~145 MB, guardado no cache). Gasta cerca de 1 min do Actions por vídeo.
