import { useEffect, useRef } from 'react';
import { ghSettings } from '../components/settings/settingsUi';

// Um verificador por repositório, compartilhado por quem estiver ouvindo: o GitHub não tem push para o app,
// então pergunta a cada poucos segundos com GET condicional (ETag). Sem mudança, a resposta é 304 e não gasta limite.
const INTERVAL_MS = 5000;
const watchers = new Map<string, { subs: Set<() => void>; timer: ReturnType<typeof setInterval>; busy: boolean }>();

const start = (repoFullName: string) => {
  const [owner, repo] = repoFullName.split('/');
  const w = { subs: new Set<() => void>(), busy: false, timer: 0 as unknown as ReturnType<typeof setInterval> };
  const tick = async () => {
    if (w.busy || document.hidden) return;
    w.busy = true;
    try {
      const r = await ghSettings<{ changed: boolean }>('repoPulse', { owner, repo });
      if (r.changed) w.subs.forEach((cb) => cb());
    } catch {
    } finally {
      w.busy = false;
    }
  };
  tick();
  w.timer = setInterval(tick, INTERVAL_MS);
  return w;
};

/** Chama `onChange` assim que issue ou PR do repositório muda no GitHub (checagem a cada 5 s). */
export function useRepoPulse(repoFullName: string | undefined, enabled: boolean, onChange: () => void) {
  const cb = useRef(onChange);
  cb.current = onChange;
  useEffect(() => {
    if (!repoFullName || !enabled || !repoFullName.includes('/')) return;
    const key = repoFullName.toLowerCase();
    const w = watchers.get(key) || start(repoFullName);
    watchers.set(key, w);
    const fn = () => cb.current();
    w.subs.add(fn);
    return () => {
      w.subs.delete(fn);
      if (!w.subs.size) {
        clearInterval(w.timer);
        watchers.delete(key);
      }
    };
  }, [repoFullName, enabled]);
}
