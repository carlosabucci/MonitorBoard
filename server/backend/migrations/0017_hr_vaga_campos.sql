-- Vaga com anúncio, país, contrato do país e remuneração (#952).
--
-- O schema Prisma é a referência. Tudo anulável de propósito, como lá: vaga
-- cadastrada antes desta mudança não tem país nem contrato, e gravar `BR`/`clt`
-- nelas seria inventar dado. A obrigatoriedade vive no schema de entrada
-- (`vaga.schema.ts` no Nest, `service.rs` aqui), não na tabela.
--
-- `requisitos` é lista e não texto livre: vira filtro depois. Lista no Prisma é
-- sempre NOT NULL com default vazio, então a coluna nasce assim e as linhas
-- antigas ganham a lista vazia.

ALTER TABLE "HiringRole" ADD COLUMN IF NOT EXISTS "linkVaga" TEXT;
ALTER TABLE "HiringRole" ADD COLUMN IF NOT EXISTS "pais" VARCHAR(2);
ALTER TABLE "HiringRole" ADD COLUMN IF NOT EXISTS "regiao" VARCHAR(60);
ALTER TABLE "HiringRole" ADD COLUMN IF NOT EXISTS "tipoContrato" VARCHAR(20);
ALTER TABLE "HiringRole" ADD COLUMN IF NOT EXISTS "modeloTrabalho" VARCHAR(12);
ALTER TABLE "HiringRole" ADD COLUMN IF NOT EXISTS "cidade" VARCHAR(120);
ALTER TABLE "HiringRole" ADD COLUMN IF NOT EXISTS "senioridade" VARCHAR(20);
ALTER TABLE "HiringRole" ADD COLUMN IF NOT EXISTS "requisitos" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "HiringRole" ADD COLUMN IF NOT EXISTS "remuneracaoMin" INTEGER;
ALTER TABLE "HiringRole" ADD COLUMN IF NOT EXISTS "remuneracaoMax" INTEGER;
ALTER TABLE "HiringRole" ADD COLUMN IF NOT EXISTS "moeda" VARCHAR(3);
ALTER TABLE "HiringRole" ADD COLUMN IF NOT EXISTS "periodoRemuneracao" VARCHAR(10);
