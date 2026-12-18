# Ligar o VARzeiro (passo a passo, uma vez só)

Tempo: cerca de 1 hora. Tudo grátis. Os segredos ficam em **GitHub → repositório varzeiro → Settings →
Secrets and variables → Actions → New repository secret** (nome exatamente como está aqui, valor sem espaço no fim).

## 1. Segredos que você copia dos outros robôs (mesmo valor)

| Segredo | De onde |
|---|---|
| `GEMINI_API_KEY` | mesma chave do Sabia/Jararaca (Google AI Studio) |
| `TAVILY_API_KEY` | ⚠️ de preferência uma conta Tavily **nova**, só do VARzeiro (ver `docs/custos.md`) |
| `PIXABAY_API_KEY` | mesma do Jararaca (fotos e vídeos). Pexels: a API não aceita mais cadastro; não usar |
| `CF_ACCOUNT_ID` e `CF_WORKERS_TOKEN` | mesmos do Sabia (Cloudflare) |
| `CF_IMAGENS_ACCOUNT_ID` e `CF_IMAGENS_TOKEN` | **opcionais** (07/12/2026): conta Cloudflare só para as imagens de IA (token com permissão Workers AI). Sem eles, usa a conta de sempre |
| `BUFFER_API_KEY` | mesma chave do Buffer (enxerga todas as organizações da conta) |
| `GROQ_API_KEY` | reserva da IA (01/12/2026): console.groq.com → API Keys → Create API Key (grátis, sem cartão). Sem ele, o robô segue só com o Gemini |

## 2. Segredos novos, só do VARzeiro

| Segredo | Como conseguir |
|---|---|
| `TELEGRAM_TOKEN` | o token do bot do VARzeiro (@BotFather → seu bot → API Token) |
| `TELEGRAM_CHAT_ID` | mande /start para o bot do VARzeiro; o número é o mesmo do seu chat com os outros bots |
| `META_TOKEN` | token da **Página do VARzeiro** — `docs/meta.md`, parte 1 (marque também as Páginas antigas!) |
| `ROBO_PAT` | token do GitHub só com acesso ao repositório **varzeiro** — `docs/meta.md`, parte 2 |
| `ROBO_WORKER_SECRET` | uma senha nova inventada, 30+ letras e números, sem espaço — `docs/meta.md`, parte 2 |

## 3. Testes, nesta ordem (aba Actions → escolher → Run workflow)

1. **Teste do Telegram** → chega "👋 Olá, sou o Robô VARzeiro" com a edição das 12h30.
2. **Teste da Meta** → chega "✅ Meta conectada" com o nome da Página **VARzeiro** (se vier outra Página, o token está errado).
3. **Instalar a recepção (Cloudflare)** → no log, confira a linha **Bot: @…** com o bot **do VARzeiro**.
4. **Teste do Buffer** → lista as contas conectadas. Anote o nome exato do TikTok e do YouTube do VARzeiro.
   Depois, em `config.yml → buffer_auto`, escreva esses nomes e mude `buffer_manual` para `[]`.
   Enquanto estiver vazio, o robô manda o pacote manual (você sobe no Buffer e toca em "✅ Agendado no Buffer").
5. **Pautas da edição** → Run workflow: gera um giro agora (para a próxima edição); o editor automático aprova, produz e agenda sozinho.
   Depois do primeiro vídeo, rode **Amostras de voz** para escolher a voz.

## 4. Antes de deixar no automático
- Confira os **minutos do GitHub** (Settings → Billing → Usage): repositório público não gasta minutos; confira se ele está mesmo público.
- O Instagram e a Página do VARzeiro precisam estar ligados (conta profissional).
- Na primeira publicação, confira no app se apareceu o rótulo de IA da Meta; se não, marque à mão.

## Dia a dia
- **7h20**: placar de ontem (resultados da ESPN) para 8h, se houve jogo. **10h37**: o giro das notícias para 12h30. **23h20**: fechamento da noite para 23h50, se houve jogo.
- O editor automático aprova, produz e agenda sozinho. Você recebe as decisões e os avisos de ERRO (desde 07/12/2026 não chega mais "🚀 no ar", "📊 Uso", resumo noturno nem relatório de segunda).
- Se algo travar, o aviso chega no Telegram com o nome do passo; as repescagens (7h47, 11h17, 11h47, 23h29) tentam de novo.
- **21h37**: o robô confere o token da Meta e só avisa se ele estiver vencendo ou inválido.
- Giro não publicado até a validade (10 h depois de criado) não sai: o robô não publica notícia velha.
- Freio de emergência: `config.yml → revisor: desligado` (aí os botões ✅ voltam a esperar você).
