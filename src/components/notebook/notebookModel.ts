export type NbMime = Record<string, string | string[] | unknown>;

export interface NbOutput {
  output_type: 'stream' | 'execute_result' | 'display_data' | 'error';
  name?: string;
  text?: string | string[];
  data?: NbMime;
  metadata?: Record<string, unknown>;
  execution_count?: number | null;
  ename?: string;
  evalue?: string;
  traceback?: string[];
}

export interface NbCell {
  id: string;
  cell_type: 'code' | 'markdown' | 'raw';
  /** texto da célula (no arquivo vira uma lista de linhas) */
  source: string;
  metadata: Record<string, unknown>;
  execution_count?: number | null;
  outputs?: NbOutput[];
}

export interface Nb {
  cells: NbCell[];
  metadata: Record<string, any>;
  nbformat: number;
  nbformat_minor: number;
}

const join = (v: unknown): string => (Array.isArray(v) ? v.join('') : typeof v === 'string' ? v : '');
const newId = () => Math.random().toString(36).slice(2, 10);

export const emptyNotebook = (): Nb => ({ cells: [], metadata: { kernelspec: { display_name: 'Python 3', language: 'python', name: 'python3' }, language_info: { name: 'python' } }, nbformat: 4, nbformat_minor: 5 });

export function parseNotebook(text: string): { nb?: Nb; error?: string } {
  if (!text.trim()) return { nb: emptyNotebook() };
  try {
    const raw = JSON.parse(text);
    if (!raw || !Array.isArray(raw.cells)) return { error: 'O arquivo não parece um notebook do Jupyter.' };
    const cells: NbCell[] = raw.cells.map((c: any) => ({
      id: typeof c.id === 'string' && c.id ? c.id : newId(),
      cell_type: c.cell_type === 'markdown' || c.cell_type === 'raw' ? c.cell_type : 'code',
      source: join(c.source),
      metadata: c.metadata && typeof c.metadata === 'object' ? c.metadata : {},
      ...(c.cell_type === 'code' || !c.cell_type ? { execution_count: c.execution_count ?? null, outputs: Array.isArray(c.outputs) ? c.outputs : [] } : {}),
    }));
    return { nb: { cells, metadata: raw.metadata || {}, nbformat: raw.nbformat || 4, nbformat_minor: Math.max(5, raw.nbformat_minor || 0) } };
  } catch {
    return { error: 'O JSON do notebook está inválido. Abra como JSON para corrigir.' };
  }
}

const lines = (s: string): string[] => (s ? s.split(/(?<=\n)/) : []);

/** Texto do arquivo .ipynb: 1 espaço de indentação e o código em lista de linhas, como o Jupyter e o VS Code gravam. */
export function serializeNotebook(nb: Nb): string {
  const cells = nb.cells.map((c) => {
    const base: Record<string, unknown> = { cell_type: c.cell_type, id: c.id, metadata: c.metadata, source: lines(c.source) };
    if (c.cell_type === 'code') {
      base.execution_count = c.execution_count ?? null;
      base.outputs = (c.outputs || []).map((o) => (typeof o.text === 'string' ? { ...o, text: lines(o.text) } : o));
    }
    return base;
  });
  return `${JSON.stringify({ cells, metadata: nb.metadata, nbformat: nb.nbformat, nbformat_minor: nb.nbformat_minor }, null, 1)}\n`;
}

export const makeCell = (type: NbCell['cell_type'], source = ''): NbCell => ({
  id: newId(),
  cell_type: type,
  source,
  metadata: {},
  ...(type === 'code' ? { execution_count: null, outputs: [] } : {}),
});

const replaceCell = (nb: Nb, id: string, fn: (c: NbCell) => NbCell): Nb => ({ ...nb, cells: nb.cells.map((c) => (c.id === id ? fn(c) : c)) });

export const insertCell = (nb: Nb, index: number, cell: NbCell): Nb => ({ ...nb, cells: [...nb.cells.slice(0, index), cell, ...nb.cells.slice(index)] });
export const deleteCell = (nb: Nb, id: string): Nb => ({ ...nb, cells: nb.cells.filter((c) => c.id !== id) });
export const moveCell = (nb: Nb, id: string, delta: number): Nb => {
  const i = nb.cells.findIndex((c) => c.id === id);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= nb.cells.length) return nb;
  const cells = nb.cells.slice();
  [cells[i], cells[j]] = [cells[j], cells[i]];
  return { ...nb, cells };
};
export const setSource = (nb: Nb, id: string, source: string): Nb => replaceCell(nb, id, (c) => (c.source === source ? c : { ...c, source }));
export const setType = (nb: Nb, id: string, type: NbCell['cell_type']): Nb =>
  replaceCell(nb, id, (c) => {
    if (c.cell_type === type) return c;
    const { outputs, execution_count, ...rest } = c;
    return { ...rest, cell_type: type, ...(type === 'code' ? { execution_count: null, outputs: [] } : {}) } as NbCell;
  });
export const clearOutputs = (nb: Nb, id?: string): Nb => ({
  ...nb,
  cells: nb.cells.map((c) => (c.cell_type === 'code' && (!id || c.id === id) && (c.outputs?.length || c.execution_count != null) ? { ...c, outputs: [], execution_count: id ? c.execution_count : null } : c)),
});

const MAX_STREAM = 1_000_000;

/** Aplica os eventos do kernel (saídas, contagem de execução) às células. */
export function applyKernelEvents(nb: Nb, events: Array<Record<string, any>>): Nb {
  let cells = nb.cells;
  const touch = (id: string, fn: (c: NbCell) => NbCell) => {
    cells = cells.map((c) => (c.id === id && c.cell_type === 'code' ? fn(c) : c));
  };
  for (const e of events) {
    if (!e.cell) continue;
    if (e.t === 'start') touch(e.cell, (c) => ({ ...c, execution_count: e.count }));
    else if (e.t === 'done') touch(e.cell, (c) => ({ ...c, execution_count: e.count }));
    else if (e.t === 'stream')
      touch(e.cell, (c) => {
        const outs = (c.outputs || []).slice();
        const last = outs[outs.length - 1];
        if (last && last.output_type === 'stream' && last.name === e.name) {
          const text = (typeof last.text === 'string' ? last.text : join(last.text)) + e.text;
          outs[outs.length - 1] = { ...last, text: text.length > MAX_STREAM ? `[início cortado]\n${text.slice(-MAX_STREAM)}` : text };
        } else outs.push({ output_type: 'stream', name: e.name, text: e.text });
        return { ...c, outputs: outs };
      });
    else if (e.t === 'display') touch(e.cell, (c) => ({ ...c, outputs: [...(c.outputs || []), { output_type: 'display_data', data: e.data, metadata: {} }] }));
    else if (e.t === 'result') touch(e.cell, (c) => ({ ...c, outputs: [...(c.outputs || []), { output_type: 'execute_result', execution_count: e.count, data: e.data, metadata: {} }] }));
    else if (e.t === 'error') touch(e.cell, (c) => ({ ...c, outputs: [...(c.outputs || []), { output_type: 'error', ename: e.ename, evalue: e.evalue, traceback: e.traceback }] }));
  }
  return cells === nb.cells ? nb : { ...nb, cells };
}
