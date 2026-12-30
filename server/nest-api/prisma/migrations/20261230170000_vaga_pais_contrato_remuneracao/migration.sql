-- Vaga com link, país, contrato do país e remuneração (#952).
--
-- Todas as colunas são anuláveis e sem default: vaga cadastrada antes desta
-- mudança não tem país nem contrato, e preencher `BR`/`clt` nelas seria inventar
-- dado. A obrigatoriedade fica no schema de entrada (`src/modules/hr/vaga.schema.ts`),
-- onde a regra pode mudar sem migration.
--
-- `tipoContrato`, `modeloTrabalho` e `senioridade` são texto, não enum do
-- Postgres: a lista de contratos é política de cada país e cresce (o `1099`
-- americano nem é identificador válido de enum do Prisma), e senioridade é
-- vocabulário que a empresa muda. A lista fechada mora no Zod, num lugar só, e a
-- API é quem recusa valor fora dela.
--
-- `requisitos` é `TEXT[]` e não tabela filha: é lista curta, sem identidade
-- própria, lida e escrita junto com a vaga. Lista do Prisma é sempre NOT NULL
-- com default vazio, então a coluna nasce assim.

-- AlterTable
ALTER TABLE "HiringRole"
  ADD COLUMN "linkVaga" TEXT,
  ADD COLUMN "pais" VARCHAR(2),
  ADD COLUMN "regiao" VARCHAR(60),
  ADD COLUMN "tipoContrato" VARCHAR(20),
  ADD COLUMN "modeloTrabalho" VARCHAR(12),
  ADD COLUMN "cidade" VARCHAR(120),
  ADD COLUMN "senioridade" VARCHAR(20),
  ADD COLUMN "requisitos" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "remuneracaoMin" INTEGER,
  ADD COLUMN "remuneracaoMax" INTEGER,
  ADD COLUMN "moeda" VARCHAR(3),
  ADD COLUMN "periodoRemuneracao" VARCHAR(10);
