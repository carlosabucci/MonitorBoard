# cmd/api — testes

O binário é a raiz de composição; o teste dele é o contrato do processo:
`src/main.rs` já cobre envelope, 404, cabeçalhos de segurança, request id e o
redirect de HTTPS atrás de proxy declarado.

Teste que precise de banco ou de dois processos entra aqui, com o helper em
`common/mod.rs` quando existir mais de um caso.
