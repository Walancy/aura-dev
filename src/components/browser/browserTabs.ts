export interface BrowserTab {
  id: string;
  url: string;
  title: string;
  /** ícone do site (favicon) */
  favicon?: string;
}

export const newBrowserTab = (url: string): BrowserTab => ({ id: `br_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, url, title: hostLabel(url), favicon: faviconFor(url) });

/** Endereço digitado vira URL: sem protocolo usa http para localhost e https para o resto. */
export const normalizeUrl = (raw: string): string => {
  const v = raw.trim();
  if (!v) return 'about:blank';
  if (/^(https?:|about:|file:)/i.test(v)) return v;
  return `${/^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(:|\/|$)/i.test(v) ? 'http' : 'https'}://${v}`;
};

export const hostLabel = (url: string): string => {
  try {
    const u = new URL(url);
    return u.host || url;
  } catch {
    return url;
  }
};

/** Mesmo site (esquema, host e porta): a aba pode ter navegado para outra página dele. */
export const sameOrigin = (a: string, b: string): boolean => {
  try {
    return new URL(a).origin === new URL(b).origin;
  } catch {
    return a === b;
  }
};

/** Atualiza uma aba da lista sem mexer nas outras. */
export const patchTab = (tabs: BrowserTab[], id: string, patch: Partial<BrowserTab>): BrowserTab[] => tabs.map((t) => (t.id === id ? { ...t, ...patch } : t));

// Ícones dos sites já abertos nas abas de navegador (por endereço de origem), lembrados entre aberturas do app.
const FAV_KEY = 'aura_favicons_v1';
const favicons: Record<string, string> = (() => {
  try {
    return JSON.parse(localStorage.getItem(FAV_KEY) || '{}');
  } catch {
    return {};
  }
})();
const favListeners = new Set<() => void>();
let favVersion = 0;

const originOf = (url: string) => {
  try {
    return new URL(url).origin;
  } catch {
    return '';
  }
};

export const rememberFavicon = (pageUrl: string, icon: string) => {
  const o = originOf(pageUrl);
  if (!o || favicons[o] === icon || icon.startsWith('data:') && icon.length > 20000) return;
  favicons[o] = icon;
  favVersion++;
  try {
    localStorage.setItem(FAV_KEY, JSON.stringify(favicons));
  } catch {}
  favListeners.forEach((l) => l());
};

export const faviconSubscribe = (cb: () => void) => {
  favListeners.add(cb);
  return () => favListeners.delete(cb);
};
export const faviconVersion = () => favVersion;
export const faviconFor = (url: string): string | undefined => favicons[originOf(url)];
