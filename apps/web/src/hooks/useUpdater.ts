import { useCallback, useEffect, useRef, useState } from "react";
import {
  aoPedirVerificacao,
  instalarAtualizacao,
  verificarAtualizacao,
  versaoAtual,
  type Update,
} from "../platform/updater";
import { emTauri } from "../platform/tauri";
import { guardarNovidades } from "../features/atualizacao/novidades";

export type UpdaterState = {
  checking: boolean;
  downloading: boolean;
  available: boolean;
  checked: boolean; // true after first successful check
  newVersion: string | null;
  currentVersion: string | null;
  /** As notas da versão nova, como o manifesto as entrega (#876). */
  notes: string | null;
  error: string | null;
};

export type UseUpdaterReturn = {
  state: UpdaterState;
  checkForUpdates: () => Promise<void>;
  downloadAndInstall: () => Promise<void>;
  dismissUpdate: () => void;
};

/**
 * O estado do atualizador. As chamadas ao casco ficam em `platform/updater.ts`
 * (regra 1 do ADR 0009): fora do Tauri elas não fazem nada, então o navegador
 * (`npm run dev:mock`) e o print continuam funcionando.
 */
export function useUpdater(): UseUpdaterReturn {
  const [state, setState] = useState<UpdaterState>({
    checking: false,
    downloading: false,
    available: false,
    checked: false,
    newVersion: null,
    currentVersion: null,
    notes: null,
    error: null,
  });

  const pendingUpdate = useRef<Update | null>(null);

  const checkForUpdates = useCallback(async () => {
    setState((s) => ({ ...s, checking: true, error: null, available: false }));
    try {
      const update = await verificarAtualizacao();
      if (update) {
        pendingUpdate.current = update;
        setState((s) => ({
          ...s,
          checking: false,
          checked: true,
          available: true,
          newVersion: update.version,
          notes: update.body ?? null,
        }));
      } else {
        pendingUpdate.current = null;
        setState((s) => ({ ...s, checking: false, checked: true, available: false, notes: null }));
      }
    } catch (err) {
      setState((s) => ({
        ...s,
        checking: false,
        error: (err as { message?: string })?.message ?? "Falha ao verificar atualizações",
      }));
    }
  }, []);

  const downloadAndInstall = useCallback(async () => {
    setState((s) => ({ ...s, downloading: true, error: null }));
    try {
      // Re-check to get a fresh update object if needed
      const update = pendingUpdate.current ?? (await verificarAtualizacao());
      if (update) {
        // Depois do reinício o app já está na versão nova e não tem mais o
        // objeto da atualização: as notas ficam guardadas para o "O que mudou".
        guardarNovidades(update.version, update.body);
        await instalarAtualizacao(update);
      }
    } catch (err) {
      setState((s) => ({
        ...s,
        downloading: false,
        error: (err as { message?: string })?.message ?? "Falha ao instalar atualização",
      }));
    }
  }, []);

  const dismissUpdate = useCallback(() => {
    setState((s) => ({ ...s, available: false, error: null }));
  }, []);

  useEffect(() => {
    if (!emTauri) return;

    versaoAtual()
      .then((v) => setState((s) => ({ ...s, currentVersion: v })))
      .catch(() => {});

    // Verifica atualizações automaticamente ao iniciar (delay para aguardar Tauri inicializar)
    const startupTimer = setTimeout(() => checkForUpdates(), 4000);

    // Tray menu "Verificar atualizações" emits this event
    const desinscrever = aoPedirVerificacao(() => {
      checkForUpdates();
    });

    return () => {
      clearTimeout(startupTimer);
      desinscrever.then((fn) => fn()).catch(() => {});
    };
  }, [checkForUpdates]);

  return { state, checkForUpdates, downloadAndInstall, dismissUpdate };
}
