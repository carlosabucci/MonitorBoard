# λ mailer — testes

O worker é um binário, então o teste de comportamento mora nos módulos:

- `src/service.rs` — renderização de cada tipo de mensagem, escape de HTML e recusa de endereço inválido;
- `src/handler.rs` — o handler entrega ao transporte, e um job inválido é recusado antes do transporte.

Este diretório fica para o teste de integração com a fila, quando o produtor existir (#20).
