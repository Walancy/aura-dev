import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { faviconFor, faviconSubscribe, faviconVersion } from './browserTabs';

/** Ícone do site se o app já o conhece (de uma aba de navegador); senão mostra o ícone `fallback`. */
export const SiteIcon: React.FC<{ url: string; size?: number; fallback: React.ReactNode }> = ({ url, size = 14, fallback }) => {
  useSyncExternalStore(faviconSubscribe, faviconVersion);
  const icon = faviconFor(url);
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [icon]);
  if (!icon || broken) return <>{fallback}</>;
  return <img src={icon} alt="" draggable={false} onError={() => setBroken(true)} style={{ width: size, height: size, borderRadius: 3, objectFit: 'contain', flexShrink: 0 }} />;
};
