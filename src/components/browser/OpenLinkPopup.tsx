import React from 'react';
import { AppWindow, ExternalLink } from 'lucide-react';
import { PopupPortal, popupColors } from '../ui/PopupPortal';

interface Props {
  url: string;
  anchor: HTMLElement | null;
  isDark: boolean;
  accentColor: string;
  onClose: () => void;
  onDefault: () => void;
  onApp: () => void;
}

/** Popup ancorado ao ícone do link: abrir no navegador padrão do sistema ou numa aba de navegador dentro do app. */
export const OpenLinkPopup: React.FC<Props> = ({ url, anchor, isDark, accentColor, onClose, onDefault, onApp }) => {
  const pc = popupColors(isDark);
  const row = (icon: React.ReactNode, label: string, run: () => void) => (
    <button
      type="button"
      className="df-pressable"
      onClick={run}
      style={{ height: 30, border: 'none', borderRadius: 6, padding: '0 8px', background: 'transparent', color: pc.text, display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit', transition: 'background-color 150ms var(--ease-out)' }}
      onMouseEnter={(e) => (e.currentTarget.style.background = pc.hover)}
      onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
    >
      {icon}
      {label}
    </button>
  );
  return (
    <PopupPortal anchor={anchor} open onClose={onClose} width={230} isDark={isDark}>
      <span style={{ padding: '2px 8px', fontSize: 11.5, color: pc.sub, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{url}</span>
      {row(<ExternalLink size={14} color={accentColor} />, 'Navegador padrão', onDefault)}
      {row(<AppWindow size={14} color={accentColor} />, 'No app', onApp)}
    </PopupPortal>
  );
};
