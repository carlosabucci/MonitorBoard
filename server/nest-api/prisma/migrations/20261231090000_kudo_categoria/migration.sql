-- Categoria do kudo (#1129).
--
-- O Pulse já desenha o filtro por categoria e o card do mês, e a API respondia
-- nulo nos dois porque o kudo não tinha onde guardar a categoria. A coluna é
-- nula de propósito: os kudos que já existem não ganham categoria inventada, e
-- ficam fora do card do mês até alguém escolher uma.

-- CreateEnum
CREATE TYPE "CategoriaDeKudo" AS ENUM ('inovacao', 'colaboracao', 'lideranca', 'resultado', 'apoio', 'qualidade');

-- AlterTable
ALTER TABLE "Kudos" ADD COLUMN "categoria" "CategoriaDeKudo";
