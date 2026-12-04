import React, { useRef, useState } from 'react';
import { MoreHorizontal } from 'lucide-react';
import { PopupPortal, popupColors } from '../ui/PopupPortal';

export interface MenuItem {
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
}

interface Props {
  title: string;
  items: MenuItem[];
  isDark: boolean;
  color: string;
  size?: number;
}

/** Botão "..." que abre um popup com ações (barra do notebook e barra flutuante da célula). */
export const NotebookMenu: React.FC<Props> = ({ title, items, isDark, color, size = 28 }) => {
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const pc = popupColors(isDark);
  return (
    <>
      <button
        ref={ref}
        type="button"
        className="df-pressable"
        title={title}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        style={{ width: size, height: size, border: 'none', borderRadius: 6, padding: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: open ? pc.hover : 'transparent', color, cursor: 'pointer', transition: 'background-color 150ms var(--ease-out)' }}
        onMouseEnter={(e) => (e.currentTarget.style.background = pc.hover)}
        onMouseLeave={(e) => (e.currentTarget.style.background = open ? pc.hover : 'transparent')}
      >
        <MoreHorizontal size={15} />
      </button>
      <PopupPortal anchor={ref.current} open={open} onClose={() => setOpen(false)} width={230} align="left" isDark={isDark}>
        {items.map((it) => (
          <button
            key={it.label}
            type="button"
            className="df-pressable"
            disabled={it.disabled}
            onClick={() => {
              setOpen(false);
              it.onClick();
            }}
            style={{ display: 'flex', alignItems: 'center', gap: 8, height: 30, padding: '0 8px', border: 'none', borderRadius: 6, background: 'transparent', color: pc.text, fontFamily: 'inherit', fontSize: 12.5, textAlign: 'left', cursor: it.disabled ? 'default' : 'pointer', opacity: it.disabled ? 0.4 : 1, transition: 'background-color 150ms var(--ease-out)' }}
            onMouseEnter={(e) => !it.disabled && (e.currentTarget.style.background = pc.hover)}
            onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
          >
            {it.icon}
            {it.label}
          </button>
        ))}
      </PopupPortal>
    </>
  );
};
