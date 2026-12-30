-- Vaga com link, país, contrato do país e remuneração (#952).
--
-- Todas as colunas são anuláveis e sem default: vaga cadastrada antes desta
-- mudança não tem país nem contrato, e preencher `BR`/`clt` nelas seria inventar
-- dado. A obrigatoriedade fica no schema de entrada (`src/modules/hr/vaga.schema.ts`),
-- onde a regra pode mudar sem migration.
--
-- `tipoContrato` e `periodoRemuneracao` são texto, não enum do Postgres: a lista
-- de contratos é política de cada país e cresce (o `1099` americano nem é
-- identificador válido de enum do Prisma), então a lista fechada mora no Zod,
-- num lugar só, e a API é quem recusa valor fora dela.

-- AlterTable
ALTER TABLE "HiringRole"
  ADD COLUMN "linkVaga" TEXT,
  ADD COLUMN "pais" VARCHAR(2),
  ADD COLUMN "regiao" VARCHAR(60),
  ADD COLUMN "tipoContrato" VARCHAR(20),
  ADD COLUMN "remuneracaoMin" INTEGER,
  ADD COLUMN "remuneracaoMax" INTEGER,
  ADD COLUMN "moeda" VARCHAR(3),
  ADD COLUMN "periodoRemuneracao" VARCHAR(10);
