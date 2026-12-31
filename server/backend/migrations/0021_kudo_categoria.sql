-- #1129: categoria do kudo.
--
-- Opcional porque os kudos que já existem não têm categoria, e inventar uma para
-- eles seria escrever dado que ninguém escolheu.

DO $$
BEGIN
    CREATE TYPE "CategoriaDeKudo" AS ENUM (
        'inovacao',
        'colaboracao',
        'lideranca',
        'resultado',
        'apoio',
        'qualidade'
    );
EXCEPTION
    WHEN duplicate_object THEN NULL;
END
$$;

ALTER TABLE "Kudos" ADD COLUMN IF NOT EXISTS "categoria" "CategoriaDeKudo";
