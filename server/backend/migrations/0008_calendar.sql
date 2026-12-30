-- Calendário (#317): `CalendarEvent` e `CalendarEventAttendee`.
--
-- Backfill da paridade: o schema Prisma em server/nest-api/prisma/schema.prisma é a
-- referência, e estas tabelas existiam só nele. Tudo é `IF NOT EXISTS` (e o enum é
-- criado dentro de um `DO` que engole o `duplicate_object`): num banco onde o Prisma já
-- criou a tabela, a migration não falha e não mexe em nada.

DO $$ BEGIN
    CREATE TYPE "CalendarEventType" AS ENUM ('event', 'meeting');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "CalendarEvent" (
    "id" TEXT NOT NULL,
    "title" VARCHAR(300) NOT NULL,
    "description" VARCHAR(2000),
    "date" TEXT NOT NULL,
    "time" TEXT,
    "endTime" TEXT,
    "color" TEXT NOT NULL DEFAULT 'var(--blue)',
    "type" "CalendarEventType" NOT NULL DEFAULT 'event',
    "creatorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    CONSTRAINT "CalendarEvent_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "CalendarEvent_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "CalendarEvent_creatorId_idx" ON "CalendarEvent"("creatorId");
CREATE INDEX IF NOT EXISTS "CalendarEvent_date_idx" ON "CalendarEvent"("date");
CREATE INDEX IF NOT EXISTS "CalendarEvent_deletedAt_date_idx" ON "CalendarEvent"("deletedAt", "date");

CREATE TABLE IF NOT EXISTS "CalendarEventAttendee" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    CONSTRAINT "CalendarEventAttendee_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "CalendarEventAttendee_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "CalendarEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "CalendarEventAttendee_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "CalendarEventAttendee_eventId_userId_key" ON "CalendarEventAttendee"("eventId", "userId");
CREATE INDEX IF NOT EXISTS "CalendarEventAttendee_userId_idx" ON "CalendarEventAttendee"("userId");
