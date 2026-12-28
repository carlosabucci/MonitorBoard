# λ mailer

Um job de e-mail entra, uma mensagem sai: verificação de endereço, redefinição de
senha e convite. Mesma anatomia de qualquer lambda daqui — `src/main.rs` é o
ponto de entrada local, `handler.rs` recebe o payload, `event.rs` tipa o job,
`service.rs` faz o trabalho — e o transporte é uma porta (`MailTransport`) em
`libs/domain`, com o adapter na borda.

```sh
cargo run -p monitorboard-mailer -- lambdas/mailer/events/verify-email.json
```

O adapter SMTP e o produtor que publica na fila entram com o auth (#20).
