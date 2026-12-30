-- O estado do pagamento deixa de aceitar qualquer texto: só os dois valores que
-- o app desenha (e que o zod e o Rust já recusam fora da lista).
--
-- CHECK em vez de enum porque o enum obriga o sqlx a conhecer o tipo do banco em
-- cada parâmetro, e o contrato quebrou nisso; o CHECK dá a mesma garantia sem
-- acoplar a leitura e a escrita ao tipo do Postgres.
ALTER TABLE "FinanceTransaction"
  ADD CONSTRAINT "FinanceTransaction_status_check"
  CHECK ("status" IS NULL OR "status" IN ('paid', 'pending'));
