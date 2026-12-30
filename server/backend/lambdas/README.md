# lambdas

Workers que rodam fora do processo HTTP, um por fila: recebem um job, decidem o
que ele significa no domínio e entregam o resultado por um adapter na borda.

É a mesma divisão do backend de referência: `services/` serve HTTP, `lambdas/` serve
fila, `libs/` é o que os dois compartilham.

| lambda | o que faz | estado |
| --- | --- | --- |
| `mailer` | transforma um job de e-mail (verificação, redefinição de senha, convite) na mensagem que a API manda hoje | renderiza e entrega por um `MailTransport`; o adapter SMTP e o produtor entram com o auth (#20) |

Regras:

- o lambda não conhece a fila: recebe o job já desserializado e devolve erro tipado.
- o transporte é uma porta; SMTP, Resend ou um log são adapters.
- nenhum segredo em código: credencial vem do ambiente validado em `libs/config`.
