-- O estado do pagamento passa de texto livre a enum, como o "type".
-- O USING converte o que já existe e falha se alguma linha tiver valor fora
-- da lista: é melhor a migração parar do que guardar estado inválido.
CREATE TYPE "PaymentStatus" AS ENUM ('paid', 'pending');

ALTER TABLE "FinanceTransaction"
  ALTER COLUMN "status" TYPE "PaymentStatus" USING "status"::"PaymentStatus";
