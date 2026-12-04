import React, { useRef, useState } from 'react';
import { Check, ChevronDown, Download, FolderPlus, Loader2 } from 'lucide-react';
import { PopupPortal, popupColors } from '../ui/PopupPortal';

export interface PythonInfo {
  path: string;
  label: string;
  source: string;
}

type Api = NonNullable<Window['electronAPI']>['notebook'];

interface Props {
  api: Api;
  pythons: PythonInfo[];
  value: string;
  cwd: string;
  isDark: boolean;
  accentColor: string;
  onPick: (path: string) => void;
  /** Recarrega a lista depois de instalar ou criar um ambiente */
  onRefresh: () => Promise<PythonInfo[] | void>;
}

/** Seletor do Python do notebook: lista com origem e caminho, mais ações para criar um .venv e instalar ou atualizar o Python. */
export const PythonPicker: React.FC<Props> = ({ api, pythons, value, cwd, isDark, accentColor, onPick, onRefresh }) => {
  const btn = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<'venv' | 'install' | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const pc = popupColors(isDark);
  const current = pythons.find((p) => p.path === value) ?? pythons[0];

  const close = () => {
    if (busy) return;
    setOpen(false);
    setMsg(null);
  };

  const createVenv = async () => {
    if (!current) return;
    setBusy('venv');
    setMsg(null);
    const r = await api.createVenv(cwd, current.path);
    await onRefresh();
    setBusy(null);
    if (r.success && r.python) {
      setOpen(false);
      onPick(r.python);
    } else setMsg({ ok: false, text: r.output || 'Não foi possível criar o ambiente.' });
  };

  const install = async () => {
    setBusy('install');
    setMsg(null);
    const r = await api.installPython();
    if (r.manual) {
      setBusy(null);
      setMsg({ ok: false, text: `${r.output} Abrindo a página de downloads do Python.` });
      window.electronAPI?.shell?.openExternal('https://www.python.org/downloads/');
      return;
    }
    await onRefresh();
    setBusy(null);
    setMsg({ ok: r.success, text: r.success ? (r.action === 'upgrade' ? 'Python atualizado.' : 'Python instalado.') : r.output || 'A instalação falhou.' });
  };

  const action = (icon: React.ReactNode, label: string, hint: string, onClick: () => void, loading: boolean, disabled?: boolean) => (
    <button
      type="button"
      className="df-pressable"
      title={hint}
      disabled={!!busy || disabled}
      onClick={onClick}
      style={{ display: 'flex', alignItems: 'center', gap: 8, height: 30, padding: '0 8px', border: 'none', borderRadius: 6, background: 'transparent', color: pc.text, fontFamily: 'inherit', fontSize: 12.5, cursor: busy || disabled ? 'default' : 'pointer', opacity: disabled || (busy && !loading) ? 0.5 : 1, textAlign: 'left', transition: 'background-color 150ms var(--ease-out)' }}
      onMouseEnter={(e) => !busy && !disabled && (e.currentTarget.style.background = pc.hover)}
      onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
    >
      {loading ? <Loader2 size={14} className="spin-animate" color={accentColor} /> : icon}
      {loading ? (busy === 'install' ? 'Instalando, pode levar alguns minutos...' : 'Criando o ambiente...') : label}
    </button>
  );

  return (
    <>
      <button
        ref={btn}
        type="button"
        className="df-pressable"
        title="Escolher o Python deste notebook"
        onClick={() => setOpen((v) => !v)}
        style={{ height: 28, maxWidth: 220, display: 'inline-flex', alignItems: 'center', gap: 6, padding: '0 8px', border: 'none', borderRadius: 6, background: open ? pc.hover : pc.field, color: pc.text, fontFamily: 'inherit', fontSize: 12, cursor: 'pointer', transition: 'background-color 150ms var(--ease-out)' }}
      >
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{current ? current.label : 'Escolher Python'}</span>
        {current && <span style={{ color: pc.sub, fontSize: 11, flexShrink: 0 }}>{current.source}</span>}
        <ChevronDown size={13} color={pc.sub} style={{ flexShrink: 0, transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 150ms var(--ease-out)' }} />
      </button>
      <PopupPortal anchor={btn.current} open={open} onClose={close} width={340} align="right" maxHeight={420} isDark={isDark}>
        {pythons.length === 0 && <span style={{ padding: '6px 8px', fontSize: 12, color: pc.sub }}>Nenhum Python encontrado neste computador.</span>}
        {pythons.map((p) => {
          const sel = p.path === current?.path;
          return (
            <button
              key={p.path}
              type="button"
              className="df-pressable"
              title={p.path}
              disabled={!!busy}
              onClick={() => {
                setOpen(false);
                if (!sel) onPick(p.path);
              }}
              style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 40, padding: '4px 8px', border: 'none', borderRadius: 6, background: sel ? pc.hover : 'transparent', color: pc.text, fontFamily: 'inherit', cursor: 'pointer', textAlign: 'left', transition: 'background-color 150ms var(--ease-out)' }}
              onMouseEnter={(e) => (e.currentTarget.style.background = pc.hover)}
              onMouseLeave={(e) => (e.currentTarget.style.background = sel ? pc.hover : 'transparent')}
            >
              <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 1 }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 500 }}>
                  {p.label}
                  <span style={{ fontSize: 10.5, fontWeight: 400, color: pc.sub, background: pc.field, borderRadius: 4, padding: '0 5px' }}>{p.source}</span>
                </span>
                <span style={{ fontSize: 11, color: pc.sub, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', direction: 'rtl', textAlign: 'left' }}>{p.path}</span>
              </span>
              {sel && <Check size={14} color={accentColor} />}
            </button>
          );
        })}
        <div style={{ height: 1, background: pc.line, margin: '4px 0' }} />
        {action(<FolderPlus size={14} color={accentColor} />, 'Criar ambiente virtual (.venv)', 'Cria uma pasta .venv no projeto com o Python selecionado e passa a usá-lo', createVenv, busy === 'venv', !current)}
        {action(<Download size={14} color={accentColor} />, 'Instalar ou atualizar o Python', 'Instala ou atualiza o Python pelo Homebrew (Mac) ou winget (Windows); no Linux abre a página de downloads', install, busy === 'install')}
        {msg && <span style={{ padding: '4px 8px', fontSize: 11.5, color: msg.ok ? '#22c55e' : '#ef4444', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{msg.text}</span>}
      </PopupPortal>
    </>
  );
};
