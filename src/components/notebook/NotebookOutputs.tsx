import React, { useRef, useState } from 'react';
import type { NbOutput } from './notebookModel';

interface Tokens {
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
}

const join = (v: unknown): string => (Array.isArray(v) ? v.join('') : typeof v === 'string' ? v : '');

const ANSI_FG: Record<number, string> = { 30: '#6b7280', 31: '#ef4444', 32: '#22c55e', 33: '#eab308', 34: '#3b82f6', 35: '#d946ef', 36: '#06b6d4', 37: '#d1d5db', 90: '#9ca3af', 91: '#f87171', 92: '#4ade80', 93: '#facc15', 94: '#60a5fa', 95: '#e879f9', 96: '#22d3ee', 97: '#f3f4f6' };

/** Cores de terminal (ANSI) do texto de erros e barras de progresso viram spans coloridos. */
const ansi = (text: string): React.ReactNode[] => {
  const out: React.ReactNode[] = [];
  let color: string | undefined;
  let bold = false;
  let last = 0;
  const re = /\u001b\[([0-9;]*)m/g;
  const push = (s: string) => s && out.push(<span key={out.length} style={{ color, fontWeight: bold ? 600 : undefined }}>{s}</span>);
  for (const m of text.matchAll(re)) {
    push(text.slice(last, m.index));
    last = m.index! + m[0].length;
    for (const code of (m[1] || '0').split(';').map(Number)) {
      if (code === 0) {
        color = undefined;
        bold = false;
      } else if (code === 1) bold = true;
      else if (ANSI_FG[code]) color = ANSI_FG[code];
      else if (code === 39) color = undefined;
    }
  }
  push(text.slice(last));
  return out;
};

/** \r volta ao começo da linha (barras de progresso como o tqdm reescrevem a mesma linha). */
const carriage = (t: string) =>
  t
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => (l.includes('\r') ? l.split('\r').filter(Boolean).pop() || '' : l))
    .join('\n')
    .replace(/\u001b\[[0-9;?]*[A-HJKSTfhlnsu]/g, '');

const Text: React.FC<{ text: string; tone?: string; tokens: Tokens }> = ({ text, tone, tokens }) => (
  <pre style={{ margin: 0, fontSize: 12.5, lineHeight: 1.5, fontFamily: 'JetBrains Mono, Menlo, monospace', whiteSpace: 'pre-wrap', wordBreak: 'break-word', color: tone || tokens.textPrimary, maxHeight: 460, overflow: 'auto' }}>{ansi(carriage(text))}</pre>
);

/** Tabelas e HTML das saídas (pandas etc.): iframe sem scripts, com a altura ajustada ao conteúdo. */
const HtmlOutput: React.FC<{ html: string; isDark: boolean; fg: string }> = ({ html, isDark, fg }) => {
  const ref = useRef<HTMLIFrameElement>(null);
  const [h, setH] = useState(60);
  const doc = `<!doctype html><meta charset="utf-8"><style>html,body{margin:0}body{padding:4px;font:12.5px -apple-system,'Segoe UI',sans-serif;color:${fg};color-scheme:${isDark ? 'dark' : 'light'}}table{border-collapse:collapse}th,td{padding:4px 8px;text-align:right}th{font-weight:600}tr+tr td,thead th{border-top:1px solid ${isDark ? '#ffffff22' : '#00000018'}}img{max-width:100%}</style>${html}`;
  return (
    <iframe
      ref={ref}
      title="Saída HTML"
      sandbox="allow-same-origin"
      srcDoc={doc}
      onLoad={() => {
        const d = ref.current?.contentDocument;
        if (d) setH(Math.min(700, Math.max(30, d.documentElement.scrollHeight + 4)));
      }}
      style={{ width: '100%', height: h, border: 'none', background: 'transparent', display: 'block' }}
    />
  );
};

/** Saídas de uma célula de código (o que está gravado no arquivo ou veio do kernel). */
export const NotebookOutputs: React.FC<{ outputs: NbOutput[]; isDark: boolean; tokens: Tokens }> = ({ outputs, isDark, tokens }) => (
  <>
    {outputs.map((o, i) => {
      if (o.output_type === 'stream') return <Text key={i} text={join(o.text)} tone={o.name === 'stderr' ? '#f87171' : undefined} tokens={tokens} />;
      if (o.output_type === 'error') return <Text key={i} text={o.traceback?.length ? o.traceback.join('\n') : `${o.ename}: ${o.evalue}`} tone="#f87171" tokens={tokens} />;
      const d = (o.data || {}) as Record<string, unknown>;
      const img = (['image/png', 'image/jpeg', 'image/gif'] as const).find((m) => d[m]);
      let node: React.ReactNode = null;
      if (d['text/html']) node = <HtmlOutput html={join(d['text/html'])} isDark={isDark} fg={tokens.textPrimary} />;
      else if (img) node = <img src={`data:${img};base64,${join(d[img]).replace(/\s/g, '')}`} alt="Saída" style={{ maxWidth: '100%', borderRadius: 4, background: '#fff', display: 'block' }} />;
      else if (d['image/svg+xml']) node = <img src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(join(d['image/svg+xml']))}`} alt="Saída" style={{ maxWidth: '100%', background: '#fff', borderRadius: 4, display: 'block' }} />;
      else if (d['application/json']) node = <Text text={typeof d['application/json'] === 'string' ? (d['application/json'] as string) : JSON.stringify(d['application/json'], null, 2)} tokens={tokens} />;
      else if (d['text/plain']) node = <Text text={join(d['text/plain'])} tokens={tokens} />;
      return node ? <div key={i}>{node}</div> : null;
    })}
  </>
);
