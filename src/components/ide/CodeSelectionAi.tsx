import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, Loader2, Send, Sparkles, X } from 'lucide-react';
import { renderAiIcon } from '../icons/AiProviderIcons';
import { getFieldTokens } from '../../utils/fieldTokens';
import { popupColors } from '../ui/PopupPortal';

interface Props {
  /** instância do editor Monaco (null enquanto não montou) */
  editor: any | null;
  filePath: string;
  language?: string;
  aiProviderId: string;
  aiName: string;
  model?: string;
  cwd?: string;
  isDark: boolean;
  accentColor: string;
}

interface Msg {
  role: 'user' | 'ai';
  text: string;
}

const QUICK: Array<[string, string]> = [
  ['Explicar', 'Explique o que este trecho faz, de forma curta e direta.'],
  ['Refatorar', 'Refatore este trecho deixando-o mais limpo e legível, sem mudar o comportamento. Devolva o trecho completo alterado.'],
  ['Corrigir bugs', 'Procure bugs ou problemas neste trecho e devolva o trecho completo corrigido, explicando o que mudou em poucas linhas.'],
  ['Testes', 'Escreva testes para este trecho.'],
  ['Comentar', 'Adicione comentários curtos e úteis neste trecho. Devolva o trecho completo comentado.'],
  ['Otimizar', 'Otimize este trecho (desempenho e clareza). Devolva o trecho completo alterado.'],
];

const WIDTH = 400;

/** Quebra a resposta em texto e blocos de código para poder copiar e aplicar. */
const parts = (text: string): Array<{ code: boolean; body: string }> => {
  const out: Array<{ code: boolean; body: string }> = [];
  const re = /```[\w-]*\n([\s\S]*?)```/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    if (m.index! > last) out.push({ code: false, body: text.slice(last, m.index) });
    out.push({ code: true, body: m[1].replace(/\n$/, '') });
    last = m.index! + m[0].length;
  }
  if (last < text.length) out.push({ code: false, body: text.slice(last) });
  return out.filter((p) => p.body.trim());
};

/** Ao selecionar um trecho no editor, mostra um popup com ações de IA e um mini chat temporário sobre a seleção. */
export const CodeSelectionAi: React.FC<Props> = ({ editor, filePath, language, aiProviderId, aiName, model, cwd, isDark, accentColor }) => {
  const pc = popupColors(isDark);
  const ft = getFieldTokens(isDark);
  const [sel, setSel] = useState<{ text: string; range: any; startLine: number; endLine: number } | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const dismissed = useRef('');
  const runId = useRef(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const hasChat = msgs.length > 0 || busy;
  const hasChatRef = useRef(false);
  hasChatRef.current = hasChat;

  const close = useCallback(() => {
    runId.current++;
    if (sel) dismissed.current = sel.text;
    setSel(null);
    setMsgs([]);
    setInput('');
    setBusy(false);
  }, [sel]);

  // acompanha a seleção do editor (espera o fim do arrasto antes de mostrar)
  useEffect(() => {
    if (!editor) return;
    let timer: any;
    const read = () => {
      const s = editor.getSelection?.();
      const model = editor.getModel?.();
      if (!s || !model || s.isEmpty()) {
        if (!hasChatRef.current) setSel(null);
        return;
      }
      const text = model.getValueInRange(s);
      if (text.trim().length < 3) {
        if (!hasChatRef.current) setSel(null);
        return;
      }
      if (text === dismissed.current) return;
      setSel({ text, range: s, startLine: s.startLineNumber, endLine: s.endLineNumber });
    };
    const d1 = editor.onDidChangeCursorSelection?.(() => {
      clearTimeout(timer);
      timer = setTimeout(read, 380);
    });
    return () => {
      clearTimeout(timer);
      d1?.dispose?.();
    };
  }, [editor]);

  // posição: logo abaixo do fim da seleção; sobe quando falta espaço
  const place = useCallback(() => {
    if (!editor || !sel) return;
    const dom = editor.getDomNode?.();
    const vp = editor.getScrolledVisiblePosition?.({ lineNumber: sel.range.endLineNumber, column: sel.range.endColumn });
    if (!dom || !vp) return;
    const r = dom.getBoundingClientRect();
    const h = boxRef.current?.offsetHeight || 120;
    const left = Math.max(8, Math.min(r.left + vp.left, window.innerWidth - WIDTH - 8));
    const below = r.top + vp.top + vp.height + 8;
    const top = below + h > window.innerHeight - 8 ? Math.max(8, r.top + vp.top - h - 8) : below;
    setPos({ left, top });
  }, [editor, sel]);
  useLayoutEffect(place, [place, msgs, busy]);
  useEffect(() => {
    if (!editor || !sel) return;
    const d = editor.onDidScrollChange?.(place);
    window.addEventListener('resize', place);
    return () => {
      d?.dispose?.();
      window.removeEventListener('resize', place);
    };
  }, [editor, sel, place]);
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [msgs, busy]);
  useEffect(() => {
    if (!sel) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sel, close]);
  // trocou de arquivo: o popup e o chat temporário somem
  useEffect(() => {
    runId.current++;
    setSel(null);
    setMsgs([]);
    setBusy(false);
    dismissed.current = '';
  }, [filePath]);

  const ask = async (instruction: string) => {
    if (!sel || busy || !instruction.trim()) return;
    const id = ++runId.current;
    const history = msgs.map((m) => `${m.role === 'user' ? 'Usuário' : 'Assistente'}: ${m.text}`).join('\n\n');
    const prompt = `Você é um assistente de código dentro do editor. Responda em português do Brasil, de forma curta e direta. NÃO modifique nenhum arquivo e não rode comandos: apenas responda. Se devolver código alterado, use um único bloco de código com o trecho completo.\n\nArquivo: ${filePath}\nLinguagem: ${language || 'desconhecida'}\nTrecho selecionado (linhas ${sel.startLine} a ${sel.endLine}):\n\`\`\`\n${sel.text}\n\`\`\`\n${history ? `\nConversa até agora:\n${history}\n` : ''}\nPedido do usuário: ${instruction.trim()}`;
    setMsgs((m) => [...m, { role: 'user', text: instruction.trim() }]);
    setInput('');
    setBusy(true);
    try {
      const res: any = await window.electronAPI.ai.prompt(prompt, model || '', cwd, aiProviderId, 180000);
      if (id !== runId.current) return;
      const text = String(typeof res === 'string' ? res : res?.response || '').trim();
      setMsgs((m) => [...m, { role: 'ai', text: text || res?.error || 'A IA não devolveu resposta.' }]);
    } catch (e: any) {
      if (id === runId.current) setMsgs((m) => [...m, { role: 'ai', text: `Falhou: ${e?.message || e}` }]);
    } finally {
      if (id === runId.current) setBusy(false);
    }
  };

  const apply = (code: string) => {
    if (!editor || !sel) return;
    editor.executeEdits('aura-ai-selection', [{ range: sel.range, text: code, forceMoveMarkers: true }]);
    editor.pushUndoStop?.();
    close();
  };
  const copy = (key: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopied(key);
    setTimeout(() => setCopied((c) => (c === key ? null : c)), 1200);
  };

  if (!sel || !pos) return null;
  const chip = (label: string, run: () => void) => (
    <button
      key={label}
      type="button"
      className="df-pressable"
      disabled={busy}
      onClick={run}
      style={{ height: 24, border: 'none', borderRadius: 12, padding: '0 10px', background: pc.field, color: pc.text, fontSize: 11.5, cursor: busy ? 'default' : 'pointer', opacity: busy ? 0.55 : 1, fontFamily: 'inherit', transition: 'background-color 150ms var(--ease-out)' }}
      onMouseEnter={(e) => !busy && (e.currentTarget.style.background = pc.hover)}
      onMouseLeave={(e) => (e.currentTarget.style.background = pc.field)}
    >
      {label}
    </button>
  );

  return createPortal(
    <div
      ref={boxRef}
      className="df-dropdown-menu"
      onMouseDown={(e) => e.stopPropagation()}
      style={{ position: 'fixed', left: pos.left, top: pos.top, width: WIDTH, maxWidth: 'calc(100vw - 16px)', zIndex: 100001, background: pc.bg, color: pc.text, borderRadius: 10, padding: 8, display: 'flex', flexDirection: 'column', gap: 8, boxSizing: 'border-box' }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        {renderAiIcon(aiProviderId, 14) || <Sparkles size={14} color={accentColor} />}
        <span style={{ flex: 1, fontSize: 12, fontWeight: 500 }}>{aiName} · linhas {sel.startLine}{sel.endLine !== sel.startLine ? `–${sel.endLine}` : ''}</span>
        <button type="button" className="df-pressable" title="Fechar (Esc)" onClick={close} style={{ width: 20, height: 20, border: 'none', borderRadius: 4, background: 'transparent', color: pc.sub, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}><X size={13} /></button>
      </div>

      {!hasChat && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>{QUICK.map(([label, prompt]) => chip(label, () => ask(prompt)))}</div>}

      {hasChat && (
        <div ref={scrollRef} style={{ maxHeight: 300, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
          {msgs.map((m, i) =>
            m.role === 'user' ? (
              <div key={i} style={{ alignSelf: 'flex-end', maxWidth: '88%', background: `${accentColor}26`, borderRadius: 8, padding: '6px 10px', fontSize: 12.5, whiteSpace: 'pre-wrap' }}>{m.text}</div>
            ) : (
              <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12.5, lineHeight: 1.5 }}>
                {parts(m.text).map((p, j) =>
                  p.code ? (
                    <div key={j} style={{ background: pc.field, borderRadius: 6, overflow: 'hidden' }}>
                      <pre style={{ margin: 0, padding: 8, fontSize: 11.5, fontFamily: 'JetBrains Mono, Menlo, monospace', overflowX: 'auto', whiteSpace: 'pre' }}>{p.body}</pre>
                      <div style={{ display: 'flex', gap: 6, padding: '0 8px 8px' }}>
                        <button type="button" className="df-pressable" onClick={() => apply(p.body)} title="Troca o trecho selecionado por este código" style={{ height: 22, border: 'none', borderRadius: 5, padding: '0 8px', background: accentColor, color: '#fff', fontSize: 11.5, cursor: 'pointer', fontFamily: 'inherit' }}>Aplicar</button>
                        <button type="button" className="df-pressable" onClick={() => copy(`${i}-${j}`, p.body)} style={{ height: 22, border: 'none', borderRadius: 5, padding: '0 8px', background: pc.hover, color: pc.text, fontSize: 11.5, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4, fontFamily: 'inherit' }}>
                          {copied === `${i}-${j}` ? <Check size={11} color={accentColor} /> : <Copy size={11} />} Copiar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <span key={j} style={{ whiteSpace: 'pre-wrap' }}>{p.body.trim()}</span>
                  ),
                )}
              </div>
            ),
          )}
          {busy && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: pc.sub }}>
              <Loader2 size={13} className="spin-animate" color={accentColor} /> Pensando...
            </div>
          )}
        </div>
      )}

      <div style={{ display: 'flex', gap: 6 }}>
        <input
          className="df-field"
          autoFocus={false}
          value={input}
          disabled={busy}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Enter' && !e.shiftKey) ask(input);
          }}
          placeholder="Pergunte sobre o trecho selecionado..."
          style={{ flex: 1, minWidth: 0, height: 28, background: ft.fieldBg, border: ft.fieldBorder, boxShadow: 'none', borderRadius: 6, padding: '0 10px', color: pc.text, fontSize: 12.5, fontFamily: 'inherit', outline: 'none', boxSizing: 'border-box' }}
        />
        <button type="button" className="df-pressable" title="Enviar" disabled={busy || !input.trim()} onClick={() => ask(input)} style={{ width: 28, height: 28, border: 'none', borderRadius: 6, background: accentColor, color: '#fff', cursor: busy || !input.trim() ? 'default' : 'pointer', opacity: busy || !input.trim() ? 0.5 : 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}><Send size={13} /></button>
      </div>
      {hasChat && <span style={{ fontSize: 10.5, color: pc.sub }}>Conversa temporária: some ao fechar. O arquivo só muda se você clicar em Aplicar.</span>}
    </div>,
    document.body,
  );
};
