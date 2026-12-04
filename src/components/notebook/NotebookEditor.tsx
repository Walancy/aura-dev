import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Editor, { useMonaco } from '@monaco-editor/react';
import { ArrowDown, ArrowUp, Braces, Check, Pencil, X, Code2, Copy, Eraser, Loader2, Play, Plus, RotateCw, Square, Trash2, Type } from 'lucide-react';
import { renderMarkdownPreview } from '../../utils/markdown';
import { defineAuraDarkTheme } from '../monacoTheme';
import { NotebookMenu } from './NotebookMenu';
import { PythonPicker, type PythonInfo } from './PythonPicker';
import { NotebookOutputs } from './NotebookOutputs';
import {
  applyKernelEvents,
  clearOutputs,
  deleteCell,
  insertCell,
  makeCell,
  moveCell,
  parseNotebook,
  serializeNotebook,
  setSource,
  setType,
  type Nb,
  type NbCell,
} from './notebookModel';

interface Tokens {
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  bgCard: string;
  border?: string;
}

interface Props {
  filePath: string;
  content: string;
  onChange: (content: string) => void;
  /** Ctrl/Cmd+S dentro do notebook (recebe o texto já atualizado) */
  onSave?: (content: string) => void;
  cwd: string;
  isDark: boolean;
  accentColor: string;
  tokens: Tokens;
  monacoTheme: string;
  /** volta para o editor de texto (o JSON do arquivo) */
  onOpenRaw?: () => void;
}

type KernelState = 'none' | 'starting' | 'idle' | 'dead';
const LINE_H = 19;
const FONT = 'JetBrains Mono, Menlo, monospace';

/** Código com as cores do Monaco quando a célula não está em edição. */
const StaticCode: React.FC<{ text: string; lang: string; fg: string; muted: string; onEdit: () => void; theme: string }> = ({ text, lang, fg, muted, onEdit, theme }) => {
  const monaco = useMonaco();
  const [html, setHtml] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    if (!monaco || !text) {
      setHtml(null);
      return;
    }
    if (theme !== 'light') defineAuraDarkTheme(monaco, theme);
    monaco.editor.setTheme(theme);
    Promise.resolve(monaco.editor.colorize(text, lang, { tabSize: 4 }))
      .then((h) => alive && setHtml(h))
      .catch(() => alive && setHtml(null));
    return () => {
      alive = false;
    };
  }, [monaco, text, lang, theme]);
  const style: React.CSSProperties = { margin: 0, padding: '6px 10px', fontFamily: FONT, fontSize: 13, lineHeight: `${LINE_H}px`, color: fg, whiteSpace: 'pre', overflowX: 'auto', minHeight: LINE_H + 12, cursor: 'text', tabSize: 4 };
  if (!text) return <div onClick={onEdit} style={{ ...style, color: muted, fontStyle: 'italic', opacity: 0.8 }}>Escreva código aqui...</div>;
  return html ? <div onClick={onEdit} style={style} dangerouslySetInnerHTML={{ __html: html }} /> : <pre onClick={onEdit} style={style}>{text}</pre>;
};

interface CellHandlers {
  select: (id: string) => void;
  edit: (id: string) => void;
  stopEdit: () => void;
  change: (id: string, source: string) => void;
  run: (id: string, advance: 'none' | 'next' | 'insert') => void;
  save: () => void;
}

interface CellProps {
  cell: NbCell;
  index: number;
  total: number;
  selected: boolean;
  editing: boolean;
  status?: 'queued' | 'running';
  info?: { ms: number; ok: boolean };
  showOutputs: boolean;
  lang: string;
  isDark: boolean;
  accentColor: string;
  tokens: Tokens;
  monacoTheme: string;
  h: CellHandlers;
  ops: { move: (id: string, d: number) => void; remove: (id: string) => void; copy: (id: string) => void; toType: (id: string, t: NbCell['cell_type']) => void; clear: (id: string) => void; add: (index: number, t: NbCell['cell_type']) => void };
}

const NotebookCell = memo<CellProps>(({ cell, index, total, selected, editing, status, info, showOutputs, lang, isDark, accentColor, tokens, monacoTheme, h, ops }) => {
  const [hover, setHover] = useState(false);
  const [height, setHeight] = useState(Math.max(1, cell.source.split('\n').length) * LINE_H + 12);
  const hRef = useRef(h);
  hRef.current = h;
  const isCode = cell.cell_type === 'code';
  const line = tokens.border || (isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)');
  const surface = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.045)';
  const surfaceHi = isDark ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.07)';
  const toolbarBg = isDark ? '#2a2a2a' : '#ffffff';
  const bar = selected || editing ? accentColor : 'transparent';
  const wash = selected || editing ? `${accentColor}1a` : hover ? (isDark ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.03)') : 'transparent';
  const iconBtn = (title: string, icon: React.ReactNode, run: () => void, disabled = false): React.ReactNode => (
    <button key={title} type="button" className="df-pressable" title={title} disabled={disabled} onClick={(e) => { e.stopPropagation(); run(); }} style={{ width: 24, height: 24, border: 'none', borderRadius: 6, background: 'transparent', color: tokens.textSecondary, cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.35 : 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}>{icon}</button>
  );
  const insertRow = (at: number) => (
    <div style={{ height: 24, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: 0, transition: 'opacity 150ms ease' }} onMouseEnter={(e) => (e.currentTarget.style.opacity = '1')} onMouseLeave={(e) => (e.currentTarget.style.opacity = '0')}>
      {(['code', 'markdown'] as const).map((t) => (
        <button key={t} type="button" className="df-pressable" onClick={() => ops.add(at, t)} style={{ height: 24, border: 'none', borderRadius: 6, padding: '0 10px', background: surface, color: tokens.textPrimary, fontSize: 12, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6, fontFamily: 'inherit' }}>
          <Plus size={13} /> {t === 'code' ? 'Código' : 'Texto'}
        </button>
      ))}
    </div>
  );

  const editorEl = (
    <div className="aura-nb-editor" style={{ height, borderRadius: 8, overflow: 'hidden' }}>
      <style>{'.aura-nb-editor .monaco-editor, .aura-nb-editor .monaco-editor-background, .aura-nb-editor .monaco-editor .margin, .aura-nb-editor .monaco-editor .inputarea.ime-input { background-color: transparent !important }'}</style>
      <Editor
        height={height}
        language={isCode ? lang : 'markdown'}
        theme={monacoTheme}
        beforeMount={(m) => monacoTheme !== 'light' && defineAuraDarkTheme(m, monacoTheme)}
        defaultValue={cell.source}
        onChange={(v) => hRef.current.change(cell.id, v ?? '')}
        onMount={(editor, monaco) => {
          editor.onDidContentSizeChange((e) => setHeight(Math.max(LINE_H + 12, e.contentHeight)));
          editor.focus();
          const run = (adv: 'none' | 'next' | 'insert') => () => hRef.current.run(cell.id, adv);
          editor.addCommand(monaco.KeyMod.Shift | monaco.KeyCode.Enter, run('next'));
          editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, run('none'));
          editor.addCommand(monaco.KeyMod.Alt | monaco.KeyCode.Enter, run('insert'));
          editor.addCommand(monaco.KeyCode.Escape, () => hRef.current.stopEdit());
          editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => hRef.current.save());
        }}
        options={{
          minimap: { enabled: false },
          lineNumbers: 'off',
          glyphMargin: false,
          folding: false,
          lineDecorationsWidth: 0,
          lineNumbersMinChars: 0,
          renderLineHighlight: 'none',
          overviewRulerLanes: 0,
          hideCursorInOverviewRuler: true,
          scrollBeyondLastLine: false,
          scrollbar: { vertical: 'hidden', horizontal: 'auto', alwaysConsumeMouseWheel: false },
          fontSize: 13,
          lineHeight: LINE_H,
          fontFamily: FONT,
          padding: { top: 6, bottom: 6 },
          automaticLayout: true,
          wordWrap: isCode ? 'off' : 'on',
          tabSize: 4,
          contextmenu: true,
        }}
      />
    </div>
  );

  return (
    <div>
      {index === 0 && insertRow(0)}
      <div
        data-cell={cell.id}
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        onClick={() => h.select(cell.id)}
        style={{ display: 'flex', position: 'relative', borderRadius: 8, padding: '6px 8px 6px 0', background: wash, transition: 'background-color 150ms var(--ease-out)' }}
      >
        <div style={{ width: 4, flexShrink: 0, borderRadius: 2, margin: '0 0 0 0', background: bar, transition: 'background-color 150ms var(--ease-out)' }} />
        <div style={{ width: 52, flexShrink: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', paddingTop: 8, gap: 4 }}>
          {isCode && (
            <button
              type="button"
              className="df-pressable"
              title={status ? 'Em execução ou na fila' : 'Executar a célula (Ctrl+Enter)'}
              onClick={(e) => { e.stopPropagation(); h.run(cell.id, 'none'); }}
              style={{ width: 28, height: 28, border: 'none', borderRadius: 14, background: status || selected || hover ? accentColor : surface, color: status || selected || hover ? '#fff' : tokens.textPrimary, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: 0, transition: 'background-color 150ms var(--ease-out)' }}
            >
              {status === 'running' ? <Loader2 size={14} className="spin-animate" /> : status === 'queued' ? <span style={{ fontSize: 10 }}>...</span> : <Play size={13} style={{ marginLeft: 1 }} />}
            </button>
          )}
          {isCode && <span style={{ fontSize: 10.5, color: tokens.textSecondary, fontFamily: FONT }}>[{status === 'running' ? '*' : cell.execution_count ?? ' '}]</span>}
        </div>
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
          {isCode || cell.cell_type === 'raw' ? (
            <div style={{ position: 'relative', borderRadius: 8, outline: editing ? `1px solid ${accentColor}99` : 'none', outlineOffset: -1, background: selected || editing ? surfaceHi : surface, transition: 'background-color 150ms var(--ease-out)' }}>
              {isCode ? (editing ? editorEl : <StaticCode text={cell.source} lang={lang} fg={tokens.textPrimary} muted={tokens.textMuted} theme={monacoTheme} onEdit={() => h.edit(cell.id)} />) : (
                <pre onClick={() => h.edit(cell.id)} style={{ margin: 0, padding: '6px 10px', color: tokens.textSecondary, fontFamily: FONT, fontSize: 12.5, whiteSpace: 'pre-wrap' }}>{cell.source || 'Célula bruta vazia'}</pre>
              )}
              <div style={{ height: 22, padding: '0 10px', display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: tokens.textSecondary, pointerEvents: 'none' }}>
                {isCode && (status ? <><Loader2 size={12} className="spin-animate" color={accentColor} />{status === 'running' ? 'Executando...' : 'Na fila'}</> : info ? <>{info.ok ? <Check size={13} color="#22c55e" /> : <X size={13} color="#ef4444" />}{info.ok ? 'Executada' : 'Erro'} em {info.ms < 1000 ? `${info.ms} ms` : `${(info.ms / 1000).toFixed(1)} s`}</> : null)}
                <span style={{ flex: 1 }} />
                {isCode ? 'Python' : 'raw'}
              </div>
            </div>
          ) : editing ? (
            <div style={{ position: 'relative', borderRadius: 8, background: surfaceHi }}>
              {editorEl}
              <span style={{ position: 'absolute', right: 10, bottom: 4, fontSize: 11, color: tokens.textSecondary, pointerEvents: 'none' }}>markdown</span>
            </div>
          ) : (
            <div onDoubleClick={() => h.edit(cell.id)} title="Dois cliques para editar" style={{ minHeight: 36, padding: '6px 10px', borderRadius: 8, background: selected ? surface : 'transparent', transition: 'background-color 150ms var(--ease-out)' }}>
              {cell.source.trim()
                ? renderMarkdownPreview(cell.source, { textPrimary: tokens.textPrimary, textSecondary: tokens.textSecondary, textMuted: tokens.textMuted, border: line, accentColor, isEffectiveDark: isDark, fontSize: 14 })
                : <span style={{ color: tokens.textSecondary, fontStyle: 'italic', fontSize: 13 }}>Célula de texto vazia (dois cliques para editar)</span>}
            </div>
          )}
          {isCode && showOutputs && !!cell.outputs?.length && (
            <div style={{ padding: '2px 10px', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <NotebookOutputs outputs={cell.outputs} isDark={isDark} tokens={tokens} />
            </div>
          )}
        </div>
        {(hover || selected) && (
          <div style={{ position: 'absolute', right: 0, bottom: '100%', marginBottom: -1, display: 'flex', alignItems: 'center', gap: 2, padding: 1, borderRadius: 8, zIndex: 2, background: toolbarBg }}>
            {isCode && iconBtn('Executar a célula', <Play size={14} />, () => h.run(cell.id, 'none'))}
            {!isCode && cell.cell_type === 'markdown' && (editing ? iconBtn('Concluir a edição e mostrar o texto formatado', <Check size={14} />, () => h.stopEdit()) : iconBtn('Editar o texto', <Pencil size={14} />, () => h.edit(cell.id)))}
            {iconBtn(isCode ? 'Transformar em texto' : 'Transformar em código', isCode ? <Type size={14} /> : <Code2 size={14} />, () => ops.toType(cell.id, isCode ? 'markdown' : 'code'))}
            <NotebookMenu
              title="Mais ações da célula"
              size={24}
              isDark={isDark}
              color={tokens.textSecondary}
              items={[
                { label: 'Mover para cima', icon: <ArrowUp size={14} />, onClick: () => ops.move(cell.id, -1), disabled: index === 0 },
                { label: 'Mover para baixo', icon: <ArrowDown size={14} />, onClick: () => ops.move(cell.id, 1), disabled: index === total - 1 },
                { label: 'Duplicar a célula', icon: <Copy size={14} />, onClick: () => ops.copy(cell.id) },
                { label: 'Inserir código acima', icon: <Plus size={14} />, onClick: () => ops.add(index, 'code') },
                { label: 'Inserir código abaixo', icon: <Plus size={14} />, onClick: () => ops.add(index + 1, 'code') },
                { label: 'Inserir texto acima', icon: <Plus size={14} />, onClick: () => ops.add(index, 'markdown') },
                { label: 'Inserir texto abaixo', icon: <Plus size={14} />, onClick: () => ops.add(index + 1, 'markdown') },
                ...(isCode ? [{ label: 'Limpar as saídas', icon: <Eraser size={14} />, onClick: () => ops.clear(cell.id), disabled: !cell.outputs?.length }] : []),
              ]}
            />
            {iconBtn('Excluir a célula', <Trash2 size={14} />, () => ops.remove(cell.id))}
          </div>
        )}
      </div>
      {insertRow(index + 1)}
    </div>
  );
});

/** App aberto com uma versão antiga do preload (sem o kernel): o editor abre, mas explica que precisa reiniciar. */
const NO_KERNEL_API = {
  pythons: async () => [],
  installPython: async () => ({ success: false, output: 'Reinicie o Aura Dev para usar esta função.' }),
  createVenv: async () => ({ success: false, output: 'Reinicie o Aura Dev para usar esta função.' }),
  status: async () => ({ running: false }),
  start: async () => ({ success: false, error: 'O kernel de Python não está disponível nesta sessão. Reinicie o Aura Dev para ativá-lo.' }),
  execute: async () => false,
  interrupt: async () => false,
  shutdown: async () => false,
  onEvent: () => () => {},
};

/** Editor de notebooks do Jupyter (.ipynb): células de código e texto, execução em um kernel de Python e saídas, como no Colab e no VS Code. */
export const NotebookEditor: React.FC<Props> = ({ filePath, content, onChange, onSave, cwd, isDark, accentColor, tokens, monacoTheme, onOpenRaw }) => {
  const api = ((window as any).electronAPI?.notebook ?? NO_KERNEL_API) as NonNullable<Window['electronAPI']>['notebook'];
  const initial = useMemo(() => parseNotebook(content), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [nb, setNb] = useState<Nb | null>(initial.nb || null);
  const [error, setError] = useState<string | null>(initial.error || null);
  const nbRef = useRef<Nb | null>(initial.nb || null);
  const lastEmitted = useRef(content);
  const emitTimer = useRef<any>(null);
  const [selected, setSelected] = useState<string | null>(initial.nb?.cells[0]?.id ?? null);
  const [editing, setEditing] = useState<string | null>(null);
  const [showOutputs, setShowOutputs] = useState(true);
  const [status, setStatus] = useState<Record<string, 'queued' | 'running'>>({});
  const [runInfo, setRunInfo] = useState<Record<string, { ms: number; ok: boolean }>>({});
  const startedAt = useRef<Record<string, number>>({});
  const failed = useRef<Set<string>>(new Set());
  const [kernel, setKernel] = useState<{ state: KernelState; label?: string; message?: string }>({ state: 'none' });
  const [pythons, setPythons] = useState<PythonInfo[]>([]);
  const pyKey = `aura_nb_python:${cwd}`;
  const [python, setPython] = useState<string>(() => {
    try {
      return localStorage.getItem(pyKey) || '';
    } catch {
      return '';
    }
  });
  const queue = useRef<string[]>([]);
  const running = useRef<string | null>(null);
  const kernelState = useRef<KernelState>('none');
  const readyWaiters = useRef<Array<(ok: boolean) => void>>([]);
  const buffer = useRef<Array<Record<string, any>>>([]);
  const flushTimer = useRef<any>(null);
  const lastD = useRef(0);
  const rootRef = useRef<HTMLDivElement>(null);

  const emitNow = useCallback(() => {
    clearTimeout(emitTimer.current);
    emitTimer.current = null;
    if (!nbRef.current) return '';
    const s = serializeNotebook(nbRef.current);
    if (s !== lastEmitted.current) {
      lastEmitted.current = s;
      onChange(s);
    }
    return s;
  }, [onChange]);

  const commit = useCallback(
    (next: Nb) => {
      if (next === nbRef.current) return;
      nbRef.current = next;
      setNb(next);
      clearTimeout(emitTimer.current);
      emitTimer.current = setTimeout(emitNow, 350);
    },
    [emitNow],
  );
  useEffect(() => () => void (emitTimer.current && emitNow()), [emitNow]);

  // o arquivo mudou por fora (recarregou do disco, desfez): relê
  useEffect(() => {
    if (content === lastEmitted.current) return;
    lastEmitted.current = content;
    const p = parseNotebook(content);
    nbRef.current = p.nb || null;
    setNb(p.nb || null);
    setError(p.error || null);
  }, [content]);

  const setKernelState = (state: KernelState, label?: string, message?: string) => {
    kernelState.current = state;
    setKernel({ state, label, message });
  };

  // ---- kernel ----
  const pythonsRef = useRef(pythons);
  pythonsRef.current = pythons;
  const pythonRef = useRef(python);
  pythonRef.current = python;
  const ensureKernel = useCallback(async (forcePython?: string): Promise<boolean> => {
    const st = await api.status(filePath);
    if (st.running && kernelState.current === 'idle' && !forcePython) return true;
    const list = pythonsRef.current.length ? pythonsRef.current : await api.pythons(cwd);
    if (!pythonsRef.current.length) setPythons(list);
    const chosen = forcePython || (list.find((p) => p.path === pythonRef.current)?.path ?? list[0]?.path);
    if (!chosen) {
      setKernelState('dead', undefined, 'Python não encontrado. Instale o Python 3 ou crie um ambiente virtual (.venv) na pasta do projeto.');
      return false;
    }
    setKernelState('starting');
    const r = await api.start(filePath, chosen, filePath.replace(/[\\/][^\\/]*$/, '') || cwd);
    if (!r.success) {
      setKernelState('dead', undefined, r.error || 'Não foi possível iniciar o Python.');
      return false;
    }
    return new Promise<boolean>((resolve) => {
      const t = setTimeout(() => resolve(false), 20000);
      readyWaiters.current.push((ok) => {
        clearTimeout(t);
        resolve(ok);
      });
    });
  }, [api, filePath, cwd]);


  const pump = useCallback(async () => {
    if (running.current || !queue.current.length || !nbRef.current) return;
    if (kernelState.current !== 'idle') {
      const ok = await ensureKernel();
      if (!ok) {
        queue.current = [];
        setStatus({});
        return;
      }
    }
    const id = queue.current.shift()!;
    const cell = nbRef.current.cells.find((c) => c.id === id);
    if (!cell || cell.cell_type !== 'code') return pump();
    running.current = id;
    setStatus((s) => ({ ...s, [id]: 'running' }));
    commit(clearOutputs(nbRef.current, id));
    startedAt.current[id] = Date.now();
    failed.current.delete(id);
    api.execute(filePath, id, cell.source);
  }, [filePath, ensureKernel]); // eslint-disable-line react-hooks/exhaustive-deps

  const flushEvents = useCallback(() => {
    flushTimer.current = null;
    const evs = buffer.current;
    buffer.current = [];
    if (evs.length && nbRef.current) commit(applyKernelEvents(nbRef.current, evs));
  }, [commit]);

  useEffect(() => {
    const off = api.onEvent((e: any) => {
      if (e.id !== filePath) return;
      if (e.t === 'ready') {
        setKernelState('idle', `Python ${e.version}`);
        readyWaiters.current.splice(0).forEach((w) => w(true));
      } else if (e.t === 'exit') {
        readyWaiters.current.splice(0).forEach((w) => w(false));
        running.current = null;
        queue.current = [];
        setStatus({});
        setKernelState('dead', undefined, e.message ? `O Python foi encerrado. ${String(e.message).slice(-300)}` : 'O Python foi encerrado.');
      } else {
        buffer.current.push(e);
        if (!flushTimer.current) flushTimer.current = setTimeout(flushEvents, 60);
        if (e.t === 'error') {
          if (e.cell) failed.current.add(String(e.cell));
          queue.current = [];
          setStatus((s) => Object.fromEntries(Object.entries(s).filter(([, v]) => v === 'running')));
        }
        if (e.t === 'done') {
          const id = e.cell as string;
          const t0 = startedAt.current[id];
          if (t0) setRunInfo((r) => ({ ...r, [id]: { ms: Date.now() - t0, ok: !failed.current.has(id) } }));
          setStatus((s) => {
            const { [id]: _drop, ...rest } = s;
            return rest;
          });
          if (running.current === id) running.current = null;
          setTimeout(() => {
            flushEvents();
            pump();
          }, 70);
        }
      }
    });
    api.status(filePath).then((s) => s.running && setKernelState('idle', s.version ? `Python ${s.version}` : 'Python'));
    api.pythons(cwd).then(setPythons).catch(() => {});
    return off;
  }, [api, filePath, cwd, flushEvents, pump]);

  const runCells = useCallback(
    (ids: string[]) => {
      const nbNow = nbRef.current;
      if (!nbNow) return;
      const code = ids.filter((id) => nbNow.cells.find((c) => c.id === id)?.cell_type === 'code' && !queue.current.includes(id) && running.current !== id);
      if (!code.length) return;
      queue.current.push(...code);
      setStatus((s) => ({ ...s, ...Object.fromEntries(code.map((id) => [id, 'queued' as const])) }));
      pump();
    },
    [pump],
  );

  const interrupt = async () => {
    queue.current = [];
    setStatus((s) => Object.fromEntries(Object.entries(s).filter(([, v]) => v === 'running')));
    const ok = await api.interrupt(filePath);
    if (!ok) restart();
  };
  const restart = async () => {
    queue.current = [];
    running.current = null;
    setStatus({});
    await api.shutdown(filePath);
    setKernelState('none');
    await ensureKernel(python || undefined);
  };
  const pickPython = async (p: string) => {
    setPython(p);
    try {
      localStorage.setItem(pyKey, p);
    } catch {}
    queue.current = [];
    running.current = null;
    setStatus({});
    await api.shutdown(filePath);
    await ensureKernel(p);
  };

  // ---- edição ----
  const idsRef = useRef<string[]>([]);
  idsRef.current = nb?.cells.map((c) => c.id) || [];
  const addCell = useCallback(
    (index: number, type: NbCell['cell_type'], source = '') => {
      if (!nbRef.current) return '';
      const cell = makeCell(type, source);
      commit(insertCell(nbRef.current, index, cell));
      setSelected(cell.id);
      setEditing(cell.id);
      return cell.id;
    },
    [commit],
  );
  const indexOf = (id: string) => idsRef.current.indexOf(id);

  const handlers = useMemo<CellHandlers>(
    () => ({
      select: (id) => setSelected(id),
      edit: (id) => {
        setSelected(id);
        setEditing(id);
      },
      stopEdit: () => {
        setEditing(null);
        rootRef.current?.focus();
      },
      change: (id, source) => nbRef.current && commit(setSource(nbRef.current, id, source)),
      run: (id, advance) => {
        const cell = nbRef.current?.cells.find((c) => c.id === id);
        if (!cell) return;
        if (cell.cell_type === 'code') runCells([id]);
        setEditing(null);
        const i = indexOf(id);
        if (advance === 'next') {
          const next = idsRef.current[i + 1];
          if (next) setSelected(next);
          else addCell(i + 1, 'code');
        } else if (advance === 'insert') addCell(i + 1, 'code');
        else rootRef.current?.focus();
      },
      save: () => {
        const s = emitNow();
        onSave?.(s);
      },
    }),
    [commit, runCells, addCell, emitNow, onSave], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const ops = useMemo<CellProps['ops']>(
    () => ({
      move: (id, d) => nbRef.current && commit(moveCell(nbRef.current, id, d)),
      remove: (id) => {
        if (!nbRef.current) return;
        const i = indexOf(id);
        commit(deleteCell(nbRef.current, id));
        setEditing(null);
        setSelected(idsRef.current[i + 1] ?? idsRef.current[i - 1] ?? null);
      },
      copy: (id) => {
        const c = nbRef.current?.cells.find((x) => x.id === id);
        if (c) addCell(indexOf(id) + 1, c.cell_type, c.source);
      },
      toType: (id, t) => nbRef.current && commit(setType(nbRef.current, id, t)),
      clear: (id) => nbRef.current && commit(clearOutputs(nbRef.current, id)),
      add: (index, t) => void addCell(index, t),
    }),
    [commit, addCell], // eslint-disable-line react-hooks/exhaustive-deps
  );

  // atalhos do modo de comando (célula selecionada, sem editar), como no Jupyter
  const onKeyDown = (e: React.KeyboardEvent) => {
    const t = e.target as HTMLElement;
    if (editing || t.closest('input,textarea,.monaco-editor')) return;
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key.toLowerCase() === 's') {
      e.preventDefault();
      handlers.save();
      return;
    }
    if (!selected) return;
    const i = indexOf(selected);
    const stop = () => e.preventDefault();
    if (e.key === 'Enter' && e.shiftKey) { stop(); handlers.run(selected, 'next'); }
    else if (e.key === 'Enter' && mod) { stop(); handlers.run(selected, 'none'); }
    else if (e.key === 'Enter') { stop(); setEditing(selected); }
    else if (e.key === 'ArrowUp' || e.key === 'k') { stop(); setSelected(idsRef.current[i - 1] ?? selected); }
    else if (e.key === 'ArrowDown' || e.key === 'j') { stop(); setSelected(idsRef.current[i + 1] ?? selected); }
    else if (e.key === 'a') { stop(); addCell(i, 'code'); }
    else if (e.key === 'b') { stop(); addCell(i + 1, 'code'); }
    else if (e.key === 'm') { stop(); ops.toType(selected, 'markdown'); }
    else if (e.key === 'y') { stop(); ops.toType(selected, 'code'); }
    else if (e.key === 'd') {
      stop();
      if (Date.now() - lastD.current < 600) {
        ops.remove(selected);
        lastD.current = 0;
      } else lastD.current = Date.now();
    }
  };

  useEffect(() => {
    if (selected) rootRef.current?.querySelector(`[data-cell="${selected}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [selected]);

  const lang = nb?.metadata?.kernelspec?.language || nb?.metadata?.language_info?.name || 'python';
  const busy = !!running.current || Object.keys(status).length > 0;
  const line = tokens.border || (isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)');
  const barBtn = (title: string, icon: React.ReactNode, run: () => void, opts: { label?: string; disabled?: boolean; active?: boolean } = {}) => (
    <button
      type="button"
      className="df-pressable"
      title={title}
      disabled={opts.disabled}
      onClick={run}
      style={{ height: 28, padding: opts.label ? '0 10px' : 0, width: opts.label ? undefined : 28, border: 'none', borderRadius: 6, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5, cursor: opts.disabled ? 'default' : 'pointer', opacity: opts.disabled ? 0.4 : 1, fontSize: 12.5, fontFamily: 'inherit', background: opts.active ? `${accentColor}26` : 'transparent', color: opts.active ? accentColor : tokens.textSecondary, transition: 'background-color 150ms var(--ease-out), color 150ms var(--ease-out)' }}
    >
      {icon}
      {opts.label}
    </button>
  );
  const dot = kernel.state === 'idle' ? (busy ? '#f59e0b' : '#22c55e') : kernel.state === 'starting' ? '#f59e0b' : kernel.state === 'dead' ? '#ef4444' : tokens.textMuted;

  if (!nb) {
    return (
      <div style={{ flex: '1 1 0', width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 10, color: tokens.textMuted, fontSize: 12.5, padding: 24, textAlign: 'center' }}>
        {error}
        {onOpenRaw && <button type="button" className="df-pressable" onClick={onOpenRaw} style={{ height: 28, border: 'none', borderRadius: 6, padding: '0 12px', background: accentColor, color: '#fff', cursor: 'pointer', fontFamily: 'inherit' }}>Abrir como JSON</button>}
      </div>
    );
  }

  return (
    <div ref={rootRef} tabIndex={0} onKeyDown={onKeyDown} style={{ flex: '1 1 0', width: '100%', height: '100%', alignSelf: 'stretch', minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column', justifyContent: 'flex-start', outline: 'none', background: tokens.bgCard, color: tokens.textPrimary }}>
      <div style={{ minHeight: 40, padding: '6px 12px', display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0, flexWrap: 'wrap', boxShadow: `inset 0 -1px 0 ${line}` }}>
        {barBtn('Adicionar célula de código', <Plus size={14} />, () => addCell(selected ? indexOf(selected) + 1 : nb.cells.length, 'code'), { label: 'Código' })}
        {barBtn('Adicionar célula de texto', <Plus size={14} />, () => addCell(selected ? indexOf(selected) + 1 : nb.cells.length, 'markdown'), { label: 'Texto' })}
        <span style={{ width: 1, height: 16, background: line, margin: '0 4px' }} />
        {barBtn('Executar todas as células', <Play size={14} />, () => runCells(nb.cells.filter((c) => c.cell_type === 'code').map((c) => c.id)), { label: 'Executar tudo' })}
        <NotebookMenu
          title="Mais ações do notebook"
          isDark={isDark}
          color={tokens.textSecondary}
          items={[
            { label: 'Interromper a execução', icon: <Square size={13} />, onClick: interrupt, disabled: !busy },
            { label: 'Reiniciar o Python', icon: <RotateCw size={14} />, onClick: restart, disabled: kernel.state === 'none' },
            { label: 'Limpar todas as saídas', icon: <Eraser size={14} />, onClick: () => commit(clearOutputs(nb)) },
            { label: showOutputs ? 'Ocultar as saídas' : 'Mostrar as saídas', icon: <Braces size={14} />, onClick: () => setShowOutputs((v) => !v) },
            ...(onOpenRaw ? [{ label: 'Abrir como JSON', icon: <Braces size={14} />, onClick: onOpenRaw }] : []),
          ]}
        />
        {busy && barBtn('Interromper a execução', <Square size={13} />, interrupt, { label: 'Parar' })}
        <span style={{ flex: 1 }} />
        <span title={kernel.message || (kernel.state === 'idle' ? 'Python pronto' : kernel.state === 'starting' ? 'Iniciando o Python' : 'O Python inicia na primeira execução')} style={{ width: 8, height: 8, borderRadius: 4, background: dot, flexShrink: 0 }} />
        <PythonPicker
          api={api}
          pythons={pythons}
          value={python}
          cwd={cwd}
          isDark={isDark}
          accentColor={accentColor}
          onPick={pickPython}
          onRefresh={async () => {
            const l = await api.pythons(cwd);
            setPythons(l);
            return l;
          }}
        />
      </div>
      {kernel.state === 'dead' && kernel.message && <div style={{ padding: '6px 14px', fontSize: 12, color: '#ef4444', background: 'rgba(239,68,68,0.08)', flexShrink: 0 }}>{kernel.message}</div>}
      <div style={{ flex: '1 1 0', minHeight: 0, overflow: 'auto', padding: '18px 14px 80px' }} onClick={(e) => e.target === e.currentTarget && setSelected(null)}>
        <div style={{ width: '100%' }}>
          {nb.cells.length === 0 && (
            <div style={{ display: 'flex', gap: 8, justifyContent: 'center', padding: 40 }}>
              {barBtn('Adicionar célula de código', <Plus size={13} />, () => addCell(0, 'code'), { label: 'Código' })}
              {barBtn('Adicionar célula de texto', <Plus size={13} />, () => addCell(0, 'markdown'), { label: 'Texto' })}
            </div>
          )}
          {nb.cells.map((c, i) => (
            <NotebookCell key={c.id} cell={c} index={i} total={nb.cells.length} selected={selected === c.id} editing={editing === c.id} status={status[c.id]} info={runInfo[c.id]} showOutputs={showOutputs} lang={lang} isDark={isDark} accentColor={accentColor} tokens={tokens} monacoTheme={monacoTheme} h={handlers} ops={ops} />
          ))}
        </div>
      </div>
    </div>
  );
};
