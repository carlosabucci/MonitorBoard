//! A matriz de permissão contra o oráculo do `NestJS` (#20, §8.1).
//!
//! A tabela do Rust vive em `RoleName::permissions`; a do `NestJS`, em
//! `shared/constants/permissions.ts`. Este teste lê o arquivo do `NestJS` e compara
//! as 357 células (21 cargos × 17 permissões): se uma célula divergir, a permissão
//! do app e a da API discordam e o teste quebra no lugar onde isso aconteceu.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::collections::{BTreeMap, BTreeSet};
use std::fs;

use monitorboard_domain::{Permission, RoleName};

/// O arquivo do `NestJS`, que é a referência enquanto as duas APIs convivem.
const ORACULO: &str = concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../../../nest-api/src/shared/constants/permissions.ts"
);

/// Lê o mapa `ROLE_PERMISSIONS` do TypeScript: cargo para o conjunto de permissões,
/// com `*` significando todas.
fn ler_matriz() -> BTreeMap<String, BTreeSet<String>> {
    let texto = fs::read_to_string(ORACULO).expect("o permissions.ts do NestJS está no checkout");
    let inicio = texto
        .find("export const ROLE_PERMISSIONS")
        .expect("o mapa ROLE_PERMISSIONS");
    let fim = texto[inicio..]
        .find("\n};")
        .map(|deslocamento| inicio + deslocamento)
        .expect("o fim do mapa");

    let mut matriz: BTreeMap<String, BTreeSet<String>> = BTreeMap::new();
    let mut atual: Option<String> = None;

    for linha in texto[inicio..fim].lines().skip(1) {
        let limpa = linha.trim();

        if limpa.is_empty() || limpa.starts_with("//") {
            continue;
        }

        if let Some((antes, depois)) = limpa.split_once(':') {
            let candidato = antes.trim();
            let eh_cargo = !candidato.is_empty()
                && candidato
                    .chars()
                    .all(|c| c.is_ascii_lowercase() || c == '_')
                && depois.trim_start().starts_with('[');

            if eh_cargo {
                matriz.entry(candidato.to_owned()).or_default();
                atual = Some(candidato.to_owned());
            }
        }

        if let Some(cargo) = atual.as_ref() {
            for permissao in aspas(limpa) {
                matriz
                    .get_mut(cargo)
                    .expect("o cargo entrou agora")
                    .insert(permissao);
            }
        }
    }

    matriz
}

/// Tudo o que está entre aspas simples na linha.
fn aspas(linha: &str) -> Vec<String> {
    let mut valores = Vec::new();
    let mut restante = linha;

    while let Some(abre) = restante.find('\'') {
        let depois = &restante[abre + 1..];
        let Some(fecha) = depois.find('\'') else {
            break;
        };

        valores.push(depois[..fecha].to_owned());
        restante = &depois[fecha + 1..];
    }

    valores
}

#[test]
fn the_oracle_has_the_twenty_one_roles_and_the_sixteen_permissions() {
    let matriz = ler_matriz();

    assert_eq!(matriz.len(), 21, "o oráculo tem um cargo por linha");

    let cargos: BTreeSet<&str> = RoleName::ALL.iter().map(|role| role.as_str()).collect();
    let do_nest: BTreeSet<&str> = matriz.keys().map(String::as_str).collect();
    assert_eq!(cargos, do_nest, "os mesmos 21 cargos dos dois lados");

    for cargo in &matriz {
        for permissao in cargo.1 {
            assert!(
                permissao == "*" || Permission::ALL.iter().any(|p| p.as_str() == permissao),
                "permissão desconhecida no oráculo: {permissao}"
            );
        }
    }
}

#[test]
fn the_matrix_of_the_rust_matches_the_nest_cell_by_cell() {
    let matriz = ler_matriz();
    let mut comparacoes = 0;

    for role in RoleName::ALL {
        let do_nest = matriz
            .get(role.as_str())
            .unwrap_or_else(|| panic!("o cargo {} não está no oráculo", role.as_str()));
        let todas = do_nest.contains("*");

        for permissao in Permission::ALL {
            let esperado = todas || do_nest.contains(permissao.as_str());

            assert_eq!(
                role.has_permission(permissao),
                esperado,
                "cargo {} × {}: o NestJS diz {esperado}, o Rust diz {}",
                role.as_str(),
                permissao.as_str(),
                !esperado
            );

            comparacoes += 1;
        }
    }

    assert_eq!(comparacoes, 357, "21 cargos × 17 permissões");
}
