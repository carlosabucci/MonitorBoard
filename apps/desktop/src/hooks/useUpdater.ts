import { check, type Update } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";
import { listen } from "@tauri-apps/api/event";
import { getVersion } from "@tauri-apps/api/app";
import { useEffect, useCallback, useState, useRef } from "react";

export type UpdaterState = {
  checking: boolean;
  downloading: boolean;
  available: boolean;
  checked: boolean;  // true after first successful check
  newVersion: string | null;
  currentVersion: string | null;
  error: string | null;
};

export type UseUpdaterReturn = {
  state: UpdaterState;
  checkForUpdates: () => Promise<void>;
  downloadAndInstall: () => Promise<void>;
  dismissUpdate: () => void;
};

/**
 * Fora do Tauri não existe runtime de app: `listen` e `getVersion` estouram com
 * `transformCallback` indefinido e derrubam a tela inteira. No navegador
 * (`npm run dev:mock`) o atualizador simplesmente não participa.
 */
const emTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export function useUpdater(): UseUpdaterReturn {
  const [state, setState] = useState<UpdaterState>({
    checking: false,
    downloading: false,
    available: false,
    checked: false,
    newVersion: null,
    currentVersion: null,
    error: null,
  });

  const pendingUpdate = useRef<Update | null>(null);

  const checkForUpdates = useCallback(async () => {
    setState(s => ({ ...s, checking: true, error: null, available: false }));
    try {
      const update = await check();
      if (update?.available) {
        pendingUpdate.current = update;
        setState(s => ({ ...s, checking: false, checked: true, available: true, newVersion: update.version }));
      } else {
        pendingUpdate.current = null;
        setState(s => ({ ...s, checking: false, checked: true, available: false }));
      }
    } catch (err: any) {
      setState(s => ({
        ...s,
        checking: false,
        error: err?.message ?? "Falha ao verificar atualizações",
      }));
    }
  }, []);

  const downloadAndInstall = useCallback(async () => {
    setState(s => ({ ...s, downloading: true, error: null }));
    try {
      // Re-check to get a fresh update object if needed
      const update = pendingUpdate.current ?? await check();
      if (update?.available) {
        await update.downloadAndInstall();
        await relaunch();
      }
    } catch (err: any) {
      setState(s => ({
        ...s,
        downloading: false,
        error: err?.message ?? "Falha ao instalar atualização",
      }));
    }
  }, []);

  const dismissUpdate = useCallback(() => {
    setState(s => ({ ...s, available: false, error: null }));
  }, []);

  useEffect(() => {
    if (!emTauri) return;

    getVersion()
      .then(v => setState(s => ({ ...s, currentVersion: v })))
      .catch(() => {});

    // Verifica atualizações automaticamente ao iniciar (delay para aguardar Tauri inicializar)
    const startupTimer = setTimeout(() => checkForUpdates(), 4000);

    // Tray menu "Verificar atualizações" emits this event
    const unlistenPromise = listen("check-updates", () => {
      checkForUpdates();
    });

    return () => {
      clearTimeout(startupTimer);
      unlistenPromise.then(fn => fn());
    };
  }, [checkForUpdates]);

  return { state, checkForUpdates, downloadAndInstall, dismissUpdate };
}
