-- Escopo do objetivo: "company" (toda a empresa) ou "team".
-- Nulo nas linhas que já existem: o banco não inventa escopo para elas.
ALTER TABLE "OKR" ADD COLUMN "scope" TEXT;
