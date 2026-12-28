# ADR 0003 — HTTPS sempre, com falha na subida

- **Status**: aceito
- **Data**: 28/12/2026
- **Issues**: #317

## Contexto

Regra do dono: nenhuma conexão em claro, em nenhum salto, e sem acoplar a provedor de
hospedagem (a escolha de plataforma ainda está aberta).

## Decisões

1. **Produção não sobe sem `TLS=proxy` declarado**: falha na subida com a variável nomeada,
   em vez de servir claro.
2. **Request claro atrás do proxy volta `308`** para `https://<host><caminho>`, usando
   `X-Forwarded-Host` ou `Host`; sem host, `400`. HSTS vai em toda resposta, inclusive no redirect.
3. **Desenvolvimento aceita HTTP só em loopback**; fora dele exige `ALLOW_PLAINTEXT=1` explícito.
4. **`TLS=native` é recusado por enquanto**: terminação TLS dentro do processo (certificado,
   ALPN) entra com a #317, junto de SSE e métricas.

## Consequências

- O processo não conhece provedor: lê `HOST`/`PORT` e a declaração de TLS do ambiente.
- Probes de plataforma precisam falar https ou usar o endereço interno.
