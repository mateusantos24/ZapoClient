# ZapoClient

**Rei Ayanami · Zapo Client Web** é um painel local em português para conversar por texto e acompanhar várias sessões do WhatsApp com o SDK zapo-js. Projeto independente de mateusantos24 (Rei Ayanami).

## Começar

Use Node.js 24 e Bun. No terminal, dentro da pasta do projeto, execute

```sh
bun install --frozen-lockfile
bun run demo
```

Se a porta 37843 estiver ocupada, a demonstração escolhe outra porta livre e imprime o endereço no terminal.

Abra o endereço indicado (por padrão http://127.0.0.1:37843) para experimentar duas sessões fictícias. A demonstração só usa memória. Encerre com Ctrl+C.

Para conectar sua própria conta execute

```sh
bun start
```

Abra http://127.0.0.1:37842 e escaneie o QR pelo menu **Dispositivos conectados** do WhatsApp. No celular, em uma tela estreita do painel, toque no estado da conexão para mostrar o QR. Use **＋** para iniciar uma conversa pelo número com DDI. Mensagens de texto comuns são enviadas à conversa selecionada. Mídias recebidas aparecem como legenda ou indicação de tipo.

## Configuração

Edite `bot/bot.json` ou faça uma cópia completa em `bot/local.json`, que tem prioridade e fica fora do Git. Reinicie após alterar. O campo `name` controla a identificação do painel e das respostas locais. O nome público da conta do WhatsApp continua o mesmo.

- `port` escolhe a porta local.
- Cada item em `sessions` precisa de um `id` exclusivo com letras minúsculas, números, hífen ou sublinhado. Mudar o ID cria outro armazenamento.
- Defina `enabled` como `true` em **segundo** para conectar outra conta. Faça o pareamento em cada sessão pelo seletor.
- `commands` habilita os comandos locais. Cada sessão pode sobrescrever o valor global. Na configuração de exemplo, a segunda sessão está com comandos desativados.

## Comandos do painel

| Comando | Resultado |
| --- | --- |
| /menu | Ajuda |
| /p, /ping, /ms, /velocidade | Ida e volta HTTP entre navegador e painel, memória do processo e tempo ativo |
| /status | Sessão e conexão |

Digite no painel e pressione Enter. O resultado só aparece para o operador. Mensagens recebidas, inclusive comandos enviados pelo celular, nunca disparam respostas automáticas. Linhas iniciadas por barra são reservadas para comandos. O ping não mede a entrega ao WhatsApp.

## Dados e testes

A pasta `store/<id>/` guarda o estado do SDK e o histórico local em SQLite. A tela mostra as últimas 100 mensagens registradas por conversa e até 200 conversas recentes. Não há importação garantida de mensagens anteriores ao pareamento. Proteja a pasta e o QR. O painel é exclusivo para uma máquina confiável, sem login, em 127.0.0.1. Não publique a porta na internet.

Execute `node --test` para testar o isolamento, os comandos, o QR simulado e a persistência sem enviar mensagens.

## Créditos

Obrigado a [Chomosuke9 pelo WazzapClients](https://github.com/Chomosuke9/WazzapClients), inspiração para a experiência de cliente desktop. Esta implementação web usa [zapo-js](https://github.com/vinikjkkj/zapo) e SQLite. Projeto independente, sem afiliação com WhatsApp ou Meta.
