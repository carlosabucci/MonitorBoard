-- Feed iCal por pessoa (#1066).
--
-- O item "Assinar calendário" do menu ⋯ não funcionava porque não havia endereço para
-- assinar. O endereço carrega o token na URL, porque quem assina é o Google Calendar ou
-- o Outlook, que não têm sessão: o token **é** a credencial.
--
-- Um token vivo por pessoa (índice único parcial em `"revokedAt" IS NULL`): pedir de novo
-- revoga o anterior, então não sobra endereço antigo funcionando por aí. A linha revogada
-- fica, para saber quando o feed foi desligado, e a busca do feed só olha as vivas.

CREATE TABLE IF NOT EXISTS "CalendarFeed" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),
    CONSTRAINT "CalendarFeed_pkey" PRIMARY KEY ("id")
);

-- O token é o que o cliente guarda: dois iguais seriam dois feeds do mesmo endereço.
CREATE UNIQUE INDEX IF NOT EXISTS "CalendarFeed_token_key" ON "CalendarFeed"("token");

CREATE UNIQUE INDEX IF NOT EXISTS "CalendarFeed_userId_vivo_key"
    ON "CalendarFeed"("userId") WHERE "revokedAt" IS NULL;

DO $$ BEGIN
    ALTER TABLE "CalendarFeed" ADD CONSTRAINT "CalendarFeed_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
