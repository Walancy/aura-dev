import React, { useEffect, useState } from 'react';
import { Globe } from 'lucide-react';

/** Ícone do site (favicon) na aba de navegador; sem ele, ou se não carregar, mostra o globo. */
export const BrowserTabIcon: React.FC<{ favicon?: string; size?: number; color: string }> = ({ favicon, size = 14, color }) => {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [favicon]);
  if (!favicon || broken) return <Globe size={size} color={color} style={{ flexShrink: 0 }} />;
  return <img src={favicon} alt="" draggable={false} onError={() => setBroken(true)} style={{ width: size, height: size, borderRadius: 3, objectFit: 'contain', flexShrink: 0 }} />;
};
