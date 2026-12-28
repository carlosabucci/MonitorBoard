import { useEffect, useRef, useState } from "react";
import { authApi } from "../api";

export type PresenceStatus = "online" | "away" | "offline";

const HEARTBEAT_INTERVAL = 30_000; // 30s
const AWAY_TIMEOUT       = 60_000; // 60s de inatividade → away

/**
 * Motor de presença real.
 * - navigator.onLine → base de conectividade
 * - eventos online/offline da window → reage imediatamente
 * - visibilitychange → away quando aba fica em background
 * - inatividade do mouse/teclado por 60s → away
 * - heartbeat a cada 30s chamando authApi.me() → confirma conectividade real com a API
 */
export function usePresence(enabled: boolean): PresenceStatus {
  const [status, setStatus] = useState<PresenceStatus>(
    navigator.onLine ? "online" : "offline"
  );

  const awayTimerRef   = useRef<ReturnType<typeof setTimeout> | null>(null);
  const heartbeatRef   = useRef<ReturnType<typeof setInterval> | null>(null);
  const isHiddenRef    = useRef(document.hidden);
  const isOnlineRef    = useRef(navigator.onLine);

  useEffect(() => {
    if (!enabled) return;

    function resolve() {
      if (!isOnlineRef.current) return setStatus("offline");
      if (isHiddenRef.current)  return setStatus("away");
      setStatus("online");
    }

    function resetAwayTimer() {
      if (awayTimerRef.current) clearTimeout(awayTimerRef.current);
      if (!isOnlineRef.current || isHiddenRef.current) return;
      setStatus("online");
      awayTimerRef.current = setTimeout(() => {
        if (!document.hidden) setStatus("away");
      }, AWAY_TIMEOUT);
    }

    // ── Eventos de rede ──────────────────────────────────────────────────────
    function onOnline() {
      isOnlineRef.current = true;
      resolve();
      resetAwayTimer();
    }
    function onOffline() {
      isOnlineRef.current = false;
      if (awayTimerRef.current) clearTimeout(awayTimerRef.current);
      setStatus("offline");
    }

    // ── Visibilidade da aba ──────────────────────────────────────────────────
    function onVisibility() {
      isHiddenRef.current = document.hidden;
      if (document.hidden) {
        if (awayTimerRef.current) clearTimeout(awayTimerRef.current);
        if (isOnlineRef.current) setStatus("away");
      } else {
        resolve();
        resetAwayTimer();
      }
    }

    // ── Atividade do usuário (mouse + teclado) ───────────────────────────────
    function onActivity() {
      if (!document.hidden && isOnlineRef.current) resetAwayTimer();
    }

    // ── Heartbeat: confirma conectividade real com a API ─────────────────────
    async function heartbeat() {
      if (!isOnlineRef.current) return;
      try {
        await authApi.me();
        if (!isHiddenRef.current) setStatus("online");
      } catch {
        // Falha silenciosa — pode ser erro de sessão, não de rede
      }
    }

    window.addEventListener("online",  onOnline);
    window.addEventListener("offline", onOffline);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("mousemove", onActivity, { passive: true });
    window.addEventListener("keydown",   onActivity, { passive: true });
    window.addEventListener("pointerdown", onActivity, { passive: true });

    heartbeatRef.current = setInterval(heartbeat, HEARTBEAT_INTERVAL);
    resetAwayTimer();

    return () => {
      window.removeEventListener("online",  onOnline);
      window.removeEventListener("offline", onOffline);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("mousemove", onActivity);
      window.removeEventListener("keydown",   onActivity);
      window.removeEventListener("pointerdown", onActivity);
      if (awayTimerRef.current) clearTimeout(awayTimerRef.current);
      if (heartbeatRef.current) clearInterval(heartbeatRef.current);
    };
  }, [enabled]);

  return status;
}
