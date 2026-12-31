# Changelog · ZapoClient

## [1.1.1] - 2026-12-31

- O ZapoClient agora carrega o plugin SPR em cada sessão. A v1.1.0 exibia o botão sem registrar o plugin necessário para enviar.
- Testes de inicialização independente e seleção de participantes no painel.

## [1.1.0] - 2026-12-31

### Conversas

- Em **Revisar mensagem**, escolha uma data e hora de Brasília para programar texto simples com antecedência de 10 minutos a 14 dias. O envio agendado depende do suporte do WhatsApp na conversa.
- O histórico usa mensagens locais e permite solicitar mensagens anteriores ao celular. A quantidade recuperada depende do aparelho.
- O microfone indica gravação e os três pontos indicam digitação. Toque numa citação para localizar a mensagem original quando disponível.
- O painel mostra avisos de conversas restritas, detalhes de participantes e pedidos de entrada. Uma confirmação repetida usa o mesmo identificador de envio.

### Mídia e configuração

- Acesse canais por sessão e consulte os status das últimas 24 horas. É possível baixar mídias disponíveis e colar anexos com **Ctrl+V**.
- Confira `client.sessions` e `client.history` em `bot/bot.json` para ajustar os dispositivos de cada sessão e a sincronização do histórico.
