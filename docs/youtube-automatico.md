# Resumo da semana no YouTube: o robô sobe sozinho

O Buffer só publica **Shorts** (até 3 min, vertical). O resumo da semana do VARzeiro (vídeo longo e deitado) vai direto pela **API oficial do YouTube**:
- é **grátis** (cota própria de 100 envios por dia);
- o vídeo sai **público**: desde 02/11/2026 o Google não deixa mais privado o vídeo subido por app que não passou por auditoria;
- sai marcado como "conteúdo alterado ou sintético" (a narração é feita por IA), na categoria Esportes.

Enquanto os 3 segredos abaixo não estiverem no GitHub, o robô manda o vídeo e o pacote (título, descrição, capa) para você subir à mão.

**Vídeos curtos também (28/12/2026):** o Buffer grátis aceita só 1 vídeo por dia no YouTube. Com estes mesmos 3 segredos e
`config.yml → youtube_direto: true`, os vídeos curtos sobem direto pela API, logo depois do horário. **O Buffer é a reserva:** sem os
segredos, vai tudo por ele, como antes; se a API recusar (token revogado, canal errado, cota ou limite do dia) ou falhar 3 vezes,
o vídeo vai pelo Buffer na hora, com aviso no Telegram. Se o Buffer também recusar, chega o pacote para subir à mão.

## 1. Criar o app no Google Cloud (uma vez só, ~10 min)
1. Abra **console.cloud.google.com**, com a conta Google que administra o canal do VARzeiro.
   Pode usar o projeto `robos-metricas` (o da chave de métricas) ou criar um novo.
2. **APIs e serviços → Biblioteca** → **YouTube Data API v3** → **Ativar** (se já estiver ativada, siga).
3. **Google Auth Platform** (ou "Tela de permissão OAuth"):
   - **Branding**: nome do app `Robô VARzeiro`, seu e-mail de suporte e o de contato → **Salvar**.
   - **Público-alvo**: tipo **Externo**. Clique em **Publicar app** para ficar **Em produção**.
     **Importante**: em "Teste", a autorização vence a cada 7 dias e o robô para de subir.
   - **Acesso a dados** → **Adicionar ou remover escopos**: marque `.../auth/youtube.upload` e `.../auth/youtube.readonly` → **Salvar**.
     O Google pode dizer que o app precisa de verificação. **Não precisa pedir**: app de uso próprio (até 100 pessoas) funciona sem ela.
4. **Clientes → Criar cliente** → tipo **App para computador** → nome `robo-varzeiro` → **Criar**.
   Copie o **ID do cliente** e a **Chave secreta do cliente**.

## 2. Autorizar o canal (no seu computador)
Na pasta do VARzeiro, depois de um `git pull`:
```powershell
node ferramentas/youtube-autorizar.js
```
- Ele pergunta o **ID do cliente** e a **chave secreta** (cole com o botão direito do mouse). Depois o navegador abre. Escolha a conta e o **canal do VARzeiro** (se tiver mais de um canal, a tela pergunta qual).
- Vai aparecer "O Google não verificou este app": clique em **Avançado → Acessar Robô VARzeiro (não seguro)** → **Continuar**. É o seu próprio app.
- O terminal mostra o nome do canal e já **copia o YOUTUBE_REFRESH_TOKEN**: no GitHub é só colar (Ctrl+V).

## 3. Gravar no GitHub
**varzeiro → Settings → Secrets and variables → Actions → New repository secret**, três vezes:
- `YOUTUBE_CLIENT_ID`: o ID do cliente.
- `YOUTUBE_CLIENT_SECRET`: a chave secreta do cliente.
- `YOUTUBE_REFRESH_TOKEN`: o que o terminal mostrou.

## Como funciona
- Todo domingo às 9h07 o workflow **Resumo da semana** faz o vídeo (leva de 30 a 60 min) e, se o revisor não achou
  problema, sobe no YouTube como **público**, com título, descrição (capítulos e fontes) e capa.
- Antes de subir, o robô confere o nome do canal autorizado (tem que conter "varzeiro") e os 15 últimos vídeos (não sobe repetido).
- A capa só entra se o canal estiver **verificado por telefone** (youtube.com/verify). Sem isso, o YouTube escolhe um quadro.
- Sem os segredos, ou com problema: chega no Telegram a prévia, a capa, o título e a descrição prontos para copiar.
  O vídeo em alta fica em **Actions → Resumo da semana → (a execução) → Artifacts** por 7 dias.
- Para testar sem publicar: **Actions → Resumo da semana → Run workflow** com "Só testar" marcado (vem marcado).
- Para pausar: `config.yml → semana: ligado: false`. Para nunca subir sozinho: `semana: publicar: telegram`.

## Medir a retenção (28/12/2026)
O robô pode ler, todo dia, quanta gente fica nos **3 primeiros segundos**, na metade e no fim de cada vídeo. É grátis e só leitura.
Uma vez só, porque o Google pede uma permissão a mais:
1. **console.cloud.google.com**, no mesmo projeto do envio → **APIs e serviços → Biblioteca** → **YouTube Analytics API** → **Ativar**.
2. **Google Auth Platform → Acesso a dados → Adicionar ou remover escopos** → marque `.../auth/yt-analytics.readonly` → **Salvar**.
3. Rode de novo o passo 2 deste guia (`node ferramentas/youtube-autorizar.js`), escolha **este canal** e deixe **todas** as caixas marcadas.
4. No GitHub, troque só o segredo `YOUTUBE_REFRESH_TOKEN` pelo novo. Os outros dois não mudam.
Até lá nada para: o envio dos vídeos segue com a autorização antiga e a retenção só é pulada. Números em `dados/retencao.jsonl`.
