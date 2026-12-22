# Provas da Sona (a IA do WhatsApp)

Pergunta à Sona de verdade, com as mesmas instruções e a mesma montagem do robô, e confere a resposta. Só com dados
**inventados**: não lê o banco nem manda mensagem a ninguém. Gasta o uso do Claude instalado no PC.

Rode depois de mexer nas regras dela (`INSTRUCOES_DO_ESCRITOR`, `REGRAS_DA_CONVERSA`…), com o `npm run robo:whatsapp` já feito:

```
node gera.js 1 400 casos.json            # 50 pedidos x 8 jeitos de escrever x 6 pontos da conversa x 3 registros x 4 horas
node sona.js casos.json respostas.json claude-opus-5-6 5
node confere.js casos.json respostas.json
```

- `novos` no fim do `gera.js` pega só os pedidos do `pedidos-novos.js` (sigilo, contas, datas, lista vazia, armadilhas).
- O primeiro número do `gera.js` é a semente: outra semente, outros casos.
- `seguidas.js` faz as conversas de 2 e 3 mensagens (`node seguidas.js 1 112 casos.json`) e usa o mesmo conferidor.
- O modelo dos clientes é o Opus. O Sonnet serve para a prova grande, mais barata; o que falhar, confirme no Opus.
- O conferidor aponta o que parece errado: valor ou data que não existe, arquivo trocado, "feito" sem estar, senha pedida.
  Leia cada um antes de mexer na regra, porque há alarme falso.
