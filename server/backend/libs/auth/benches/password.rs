//! Custo do Argon2id no login e no cadastro (#502, §9).
//!
//! Mede o que o `POST /auth/login` gasta de CPU por requisição: conferir uma senha de
//! verdade, conferir o hash falso do e-mail que não existe (o caminho tem que custar o
//! mesmo, senão o tempo denuncia quais e-mails têm conta) e gerar um hash novo, que é o
//! custo do cadastro e da troca de senha.
//!
//! Rodar: `cargo bench -p monitorboard-auth --bench password`

use criterion::{Criterion, criterion_group, criterion_main};
use monitorboard_auth::password;
use secrecy::SecretString;

const SENHA: &str = "Senha@1234";

fn custo_do_argon2(c: &mut Criterion) {
    let runtime = tokio::runtime::Runtime::new().expect("runtime de teste");
    let hash = runtime
        .block_on(password::hash_password(SecretString::from(
            SENHA.to_owned(),
        )))
        .expect("hash de teste");

    c.bench_function("argon2id/verify (login com conta)", |b| {
        b.to_async(&runtime)
            .iter(|| password::verify(SecretString::from(SENHA.to_owned()), hash.clone()));
    });

    c.bench_function("argon2id/verify_dummy (login sem conta)", |b| {
        b.to_async(&runtime)
            .iter(|| password::verify_dummy(SecretString::from(SENHA.to_owned())));
    });

    c.bench_function("argon2id/hash (cadastro)", |b| {
        b.to_async(&runtime)
            .iter(|| password::hash_password(SecretString::from(SENHA.to_owned())));
    });
}

criterion_group!(benches, custo_do_argon2);
criterion_main!(benches);
