-- Estado do pagamento: "paid" (pago) ou "pending" (a pagar).
-- Nulo nas linhas que já existem: o banco não inventa estado para elas.
ALTER TABLE "FinanceTransaction" ADD COLUMN "status" TEXT;
