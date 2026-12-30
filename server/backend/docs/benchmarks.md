# Benchmarks do backend

Números medidos à mão, com a máquina e a data anotadas. Não são meta nem limite de
CI: a carga de verdade fica com a #167.

## Argon2id (#502, §9)

Medido em 30/12/2026, no container de desenvolvimento desta sessão (Intel Xeon, 2
vCPUs, build `release`), com `cargo bench -p monitorboard-auth --bench password` e
criterion nas opções padrão:

| Benchmark | Tempo médio |
| --- | --- |
| `argon2id/verify` (login com conta) | 15,68 ms |
| `argon2id/verify_dummy` (login sem conta) | 15,77 ms |
| `argon2id/hash` (cadastro e troca de senha) | 15,92 ms |

Leitura: verificar e gerar custam o mesmo, e o caminho do e-mail que não existe
custa o mesmo que o de uma conta existente (0,6% de diferença, dentro do ruído).
É o que impede o tempo de resposta de denunciar quais e-mails têm conta.

Esses ~16 ms são o piso por requisição de login: o limite de tentativas precisa ser
pensado em cima disso, não do custo de banco. O valor é da máquina acima; em
hardware mais rápido ele cai, e o teste de tempo do login (#707) mede o custo
relativo, não este número absoluto.
