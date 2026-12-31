# ZapoClient

[![Release v1.1.1](https://img.shields.io/badge/release-v1.1.1-20bf84)](https://github.com/mateusantos24/ZapoClient/releases/tag/v1.1.1)
[![Licença MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-478bea)](LICENSE)
[![Zapo SDK 1.14.0](https://img.shields.io/badge/zapo--js-1.14.0-8754ca)](https://www.npmjs.com/package/zapo-js/v/1.14.0)
[![Node.js 24+](https://img.shields.io/badge/Node.js-24%2B-43853d)](https://nodejs.org/)
[![Bun](https://img.shields.io/badge/Bun-18181b?logo=bun)](https://bun.sh/)

**Rei Ayanami · Zapo Client Web** é um painel local em português com a interface do ChrysalisClient para conversar e acompanhar várias sessões do WhatsApp com o SDK zapo-js. Projeto independente de mateusantos24 (Rei Ayanami).

## SPR em grupos

A partir da v1.1.1, o plugin SPR faz parte do ZapoClient e dispensa o bot Chrysalis. Atualize os arquivos, reinicie o cliente e recarregue o painel. Em um grupo, escreva o texto, abra **Revisar mensagem → SPR**, escolha os participantes e confirme. Também há SPR em **Fotos e vídeos**. O agendamento é separado.

A confirmação do servidor não garante leitura nem entrega em cada dispositivo. Teste com conteúdo sem dados sensíveis antes de usar.

## Novidades da v1.1.0

Abra **Canais** para acompanhar publicações ou **Status** para ver atualizações das últimas 24 horas. Em **Revisar mensagem**, escolha o horário de Brasília para programar um texto. O microfone ao lado do avatar indica que a pessoa está gravando áudio.

[Veja todas as mudanças](CHANGELOG.md)

Ao digitar ou gravar pelo painel, sua conta sinaliza essa atividade aos participantes da conversa. Comandos iniciados com barra não ativam o indicador de digitação.

Por padrão, a conta pode aparecer online enquanto o cliente estiver conectado. Para anunciar presença apenas ao digitar ou gravar, defina `client.markOnlineOnConnect` como `false` em bot/bot.json ou na sessão. Isso pode limitar o recebimento dos indicadores. Use `ZAPO_DEBUG_PRESENCE=1 bun start` para acompanhar eventos recebidos e enviados sem registrar telefones.

## Status

Use ◌ na lateral para abrir a lista de status ou publicar para contatos selecionados. Em Dados do grupo, abra Status para publicar no grupo. O atalho local `/gpstatus` abre a mesma tela. Confirme o destino antes do envio. Fotos, vídeos e áudios aceitam arquivos de até 24 MB. Vídeo e áudio exigem FFmpeg.

Nos seus status, clique no total para ver nomes, horários e reações. A lista acompanha os eventos recebidos pela sessão. Cada pessoa conta uma vez, inclusive você ao abrir o próprio status no painel. Uma reação também indica uma visualização. Os números podem diferir do celular quando faltam recibos ou eventos anteriores.

Um círculo verde indica novidades. A leitura fica registrada neste navegador e o círculo passa a cinza. Os status disponíveis aparecem por até 24 horas. Reações a status pessoais vão para o autor e reações a status de grupo vão para o grupo.

## ZapoClient em imagens

Na conversa aberta, o cabeçalho mostra quem está digitando ou gravando áudio quando o WhatsApp envia esses eventos.

| Anexos | Dados do grupo | Permissões |
| --- | --- | --- |
| ![Anexos](docs/prints/anexos.png) | ![Grupo](docs/prints/grupo.png) | ![Permissões](docs/prints/permissoes.png) |

### Status pessoais e de grupos

![Lista de status e atalhos para publicar texto, fotos, vídeos e áudio](docs/prints/status.png)

| Editor de texto e seleção de público | Visualizações e reações |
| --- | --- |
| ![Editor de status com opções de fonte, cor e público](docs/prints/status-editor.png) | ![Lista de quem visualizou o status do grupo e total de reações](docs/prints/status-visualizacoes.png) |

<details>
<summary>Ver galeria, perfis, temas e mensagens temporárias</summary>

![Galeria de mídias, documentos e links](docs/prints/galeria.png)

| Perfil do participante | Tema da conversa | Duração personalizada |
| --- | --- | --- |
| ![Perfil](docs/prints/perfil.png) | ![Tema](docs/prints/tema.png) | ![Duração](docs/prints/prazo.png) |

| Foto do grupo | Etiqueta | Mensagens temporárias |
| --- | --- | --- |
| ![Foto](docs/prints/foto.png) | ![Etiqueta](docs/prints/etiqueta.png) | ![Opções](docs/prints/temporarias.png) |

**Revisão de mensagem apagada disponível no histórico local**

![Revisão](docs/prints/revisao.png)

Telefones, identificadores e algumas miniaturas foram ocultados nas capturas.

</details>

## Começar

Use Node.js 24 e Bun. No terminal, dentro da pasta do projeto, execute

```sh
bun install --frozen-lockfile
bun run demo
```

Se a porta 37843 estiver ocupada, a demonstração escolhe outra porta livre e imprime o endereço no terminal.

Abra o endereço indicado (por padrão http://127.0.0.1:37843) para experimentar três sessões fictícias. A demonstração só usa memória. Encerre com Ctrl+C.

Para conectar sua própria conta execute

```sh
bun start
```

Abra http://127.0.0.1:37842 e escolha **QR Code** ou **Número**. Use Dispositivos conectados no celular. Para o segundo método, digite o telefone com DDI no painel e confirme o código no WhatsApp. Nunca compartilhe os códigos.

## Configuração

Em [bot/bot.json](bot/bot.json), a lista `sessions` controla quais contas iniciam. O objeto `client.sessions` personaliza a conexão de cada conta pelo mesmo ID.

| ID | Inicia com o painel | Dispositivo | Comandos locais |
| --- | --- | --- | --- |
| `principal` | Sim | Tablet Android 13 | Ativados |
| `segundo` | Não | Tablet Android 13 | Desativados |
| `terceiro` | Não | Automático do SDK | Desativados |

### Conexão e histórico

| Opções de `client` | Padrão |
| --- | --- |
| `version` e `recoverFromClientTooOld` | `latest` e recuperação automática ativa |
| `markOnlineOnConnect` | `true` |
| `history.enabled` e `history.requireFullSync` | Ambos ativos |
| `connectTimeoutMs` e `keepAliveIntervalMs` | 15 segundos cada |
| `deadSocketTimeoutMs` | 20 segundos |
| `nodeQueryTimeoutMs` e `messageAckTimeoutMs` | 30 segundos cada |
| `iqTimeoutMs`, `mediaTimeoutMs`, `appStateSyncTimeoutMs` e `signalFetchKeyBundlesTimeoutMs` | 60 segundos cada |
| `messageMaxAttempts` e `messageRetryDelayMs` | Até 3 tentativas com intervalo de 750 ms |

### Personalizar uma sessão

Edite `bot/bot.json` ou faça uma cópia completa em `bot/local.json`, que tem prioridade e fica fora do Git. Reinicie após alterar. O campo `name` controla a identificação do painel e das respostas locais. O nome público da conta do WhatsApp continua o mesmo.

- `port` escolhe a porta local.
- O bloco `client` define a versão do WhatsApp Web, os tempos de espera e as tentativas. `latest` consulta a versão Web ao conectar e usa a versão do SDK se a consulta falhar.
- Em `client.sessions`, cada ID pode substituir as opções globais. Principal e Segundo usam Android 13 (tablet). Terceiro usa o dispositivo automático do SDK. Só Principal inicia por padrão.
- Deixe `pairingCode` vazio para escolher QR ou número no painel. Para solicitar o código automaticamente, informe o telefone com DDI em `bot/local.json`. O campo opcional `pairingCustomCode` aceita oito caracteres válidos do SDK. Nunca publique números ou códigos de pareamento.
- `client.history.requireFullSync` solicita o histórico completo disponível no pareamento. A quantidade recebida depende do WhatsApp.
- Cada item em `sessions` precisa de um `id` exclusivo com letras minúsculas, números, hífen ou sublinhado. Mudar o ID cria outro armazenamento.
- Defina `enabled` como `true` em **segundo** para conectar outra conta. Faça o pareamento em cada sessão pelo seletor.
- `commands` habilita os comandos locais. Cada sessão pode sobrescrever o valor global. Na configuração de exemplo, a segunda sessão está com comandos desativados.

## Comandos do painel

| Comando | Resultado |
| --- | --- |
| /menu | Ajuda |
| /gpstatus | Abre os status do grupo atual |
| /p, /ping, /ms, /velocidade | Ida e volta HTTP entre navegador e painel, memória do processo e tempo ativo |
| /status | Sessão e conexão |

Digite no painel e pressione Enter. O resultado só aparece para o operador. Mensagens recebidas, inclusive comandos enviados pelo celular, nunca disparam respostas automáticas. Linhas iniciadas por barra são reservadas para comandos. Em grupos, `/add` abre uma confirmação para adicionar um participante, sujeita às permissões da conta. O ping não mede a entrega ao WhatsApp.

## Dados e testes

A pasta `store/<id>/` guarda o estado do SDK e o histórico local em SQLite. A interface do ChrysalisClient consulta o histórico sincronizado pelo SDK em state.sqlite, em páginas de até 80 mensagens. Não há importação garantida de mensagens anteriores ao pareamento. Proteja a pasta e o QR. O painel é exclusivo para uma máquina confiável, sem login, em 127.0.0.1. Não publique a porta na internet.

Execute `node --test` para testar o isolamento, os comandos, o QR simulado e a persistência sem enviar mensagens.

## Integração

Esta versão adapta a interface, a caixa de mensagens e os componentes do ChrysalisClient de Rei Ayanami. As ferramentas do servidor privado de licenças, as estatísticas do bot e a transcrição externa ficam fora desta distribuição. Para conversões de áudio e vídeo, disponibilize ffmpeg e ffprobe no PATH. A demonstração simula conversas de texto.

## Apoie o projeto via PIX

Chave PIX: `e7d4acfd-8058-45cf-b69b-970abada8d61`

## Créditos

Obrigado a [Chomosuke9 pelo WazzapClients](https://github.com/Chomosuke9/WazzapClients), inspiração para a experiência de cliente desktop. Esta implementação web usa [zapo-js](https://github.com/vinikjkkj/zapo) e SQLite. Projeto independente, sem afiliação com WhatsApp ou Meta.
