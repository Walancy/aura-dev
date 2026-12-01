import React, { useEffect, useRef, useState } from 'react';
import {
  AlignHorizontalJustifyCenter, AlignHorizontalJustifyEnd, AlignHorizontalJustifyStart, AlignHorizontalSpaceAround, AlignHorizontalSpaceBetween,
  AlignVerticalJustifyCenter, AlignVerticalJustifyEnd, AlignVerticalJustifyStart, ArrowDown, ArrowDownUp, ArrowLeft, ArrowRight, ArrowUp, Baseline, Box, Check,
  Camera, ChevronsUpDown, Columns3, Copy, Crosshair, ExternalLink, Eye, EyeOff, Grid3x3, KeyRound, LayoutGrid, Loader2, Maximize, Move, MousePointerClick, Palette, Pin,
  RectangleHorizontal, RotateCcw, RotateCw, Scissors, Smartphone, Square, StretchHorizontal, StretchVertical, TextAlignCenter, TextAlignEnd, TextAlignJustify,
  TextAlignStart, Trash2, Type,
} from 'lucide-react';
import { getFieldTokens } from '../../utils/fieldTokens';
import { PopupPortal } from '../ui/PopupPortal';
import { DevFlowColorPicker } from '../ui/DevFlowColorPicker';
import { DevFlowSelect } from '../ui/DevFlowSelect';
import { rgbToHex } from '../../utils/color';
import { hostLabel, normalizeUrl, rememberFavicon, type BrowserTab } from './browserTabs';
import { INSPECT_PREFIX, INSPECT_SCRIPT } from './inspectorScript';
import { DEVICES, composeMockup, frameShapes, frameSpec, type DevicePreset, type Shape } from './devices';
import { CRED_PREFIX, CRED_SCRIPT } from './credentialScript';

interface Props {
  tab: BrowserTab;
  active: boolean;
  isDark: boolean;
  accentColor: string;
  tokens: { textPrimary: string; textSecondary: string; textMuted: string; bgCard: string };
  onChange: (patch: Partial<BrowserTab>) => void;
  /** mostra o botão de inspecionar elemento e o painel de CSS */
  inspector?: boolean;
}

/** Propriedades com valores fixos: viram dropdown no painel. */
const CHOICES: Record<string, string[]> = {
  display: ['block', 'inline', 'inline-block', 'flex', 'inline-flex', 'grid', 'inline-grid', 'none', 'contents'],
  position: ['static', 'relative', 'absolute', 'fixed', 'sticky'],
  'font-weight': ['100', '200', '300', '400', '500', '600', '700', '800', '900'],
  'text-align': ['start', 'end', 'left', 'right', 'center', 'justify'],
  'flex-direction': ['row', 'row-reverse', 'column', 'column-reverse'],
  'justify-content': ['normal', 'flex-start', 'flex-end', 'center', 'space-between', 'space-around', 'space-evenly', 'stretch'],
  'align-items': ['normal', 'stretch', 'flex-start', 'flex-end', 'center', 'baseline'],
  overflow: ['visible', 'hidden', 'scroll', 'auto', 'clip'],
};
/** Categorias do painel, na ordem em que aparecem. */
const GROUPS: Array<{ title: string; props: string[] }> = [
  { title: 'Layout', props: ['display', 'position', 'width', 'height', 'overflow', 'z-index'] },
  { title: 'Espaçamento', props: ['margin', 'padding', 'gap'] },
  { title: 'Flexbox', props: ['flex-direction', 'justify-content', 'align-items'] },
  { title: 'Tipografia', props: ['color', 'font-family', 'font-size', 'font-weight', 'line-height', 'text-align'] },
  { title: 'Aparência', props: ['background-color', 'border', 'border-radius', 'opacity', 'box-shadow'] },
];
/** Ícone de cada opção dos dropdowns do painel. */
const CHOICE_ICONS: Record<string, Record<string, React.ElementType>> = {
  display: { block: Square, inline: RectangleHorizontal, 'inline-block': RectangleHorizontal, flex: Columns3, 'inline-flex': Columns3, grid: Grid3x3, 'inline-grid': Grid3x3, none: EyeOff, contents: Box },
  position: { static: Square, relative: Move, absolute: Crosshair, fixed: Pin, sticky: Pin },
  'text-align': { start: TextAlignStart, left: TextAlignStart, end: TextAlignEnd, right: TextAlignEnd, center: TextAlignCenter, justify: TextAlignJustify },
  'flex-direction': { row: ArrowRight, 'row-reverse': ArrowLeft, column: ArrowDown, 'column-reverse': ArrowUp },
  'justify-content': { normal: StretchHorizontal, stretch: StretchHorizontal, 'flex-start': AlignHorizontalJustifyStart, 'flex-end': AlignHorizontalJustifyEnd, center: AlignHorizontalJustifyCenter, 'space-between': AlignHorizontalSpaceBetween, 'space-around': AlignHorizontalSpaceAround, 'space-evenly': AlignHorizontalSpaceAround },
  'align-items': { normal: StretchVertical, stretch: StretchVertical, 'flex-start': AlignVerticalJustifyStart, 'flex-end': AlignVerticalJustifyEnd, center: AlignVerticalJustifyCenter, baseline: Baseline },
  overflow: { visible: Eye, hidden: EyeOff, scroll: ChevronsUpDown, auto: ArrowDownUp, clip: Scissors },
};
const GROUP_ICONS: Record<string, React.ElementType> = { Layout: LayoutGrid, 'Espaçamento': Maximize, Flexbox: Columns3, Tipografia: Type, 'Aparência': Palette };
const UNITLESS = new Set(['opacity', 'z-index', 'font-weight', 'line-height']);
const NUM = /^(-?\d*\.?\d+)(px|em|rem|%|vh|vw|pt)?$/;

/** rgb()/rgba()/#hex para hex (para o seletor de cor) e a transparência original. */
const parseColor = (v: string): { hex: string; a: number } => {
  if (/^#[0-9a-f]{6}$/i.test(v.trim())) return { hex: v.trim(), a: 1 };
  const m = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+)(%?))?/.exec(v);
  if (!m) return { hex: '#000000', a: 1 };
  const a = m[4] === undefined ? 1 : m[5] ? Number(m[4]) / 100 : Number(m[4]);
  return { hex: rgbToHex(Math.round(Number(m[1])), Math.round(Number(m[2])), Math.round(Number(m[3]))), a };
};

const shapeStyle = (sh: Shape): React.CSSProperties => ({
  position: 'absolute',
  left: sh.x,
  top: sh.y,
  width: sh.w,
  height: sh.h,
  boxSizing: 'border-box',
  pointerEvents: 'none',
  borderRadius: Array.isArray(sh.r) ? sh.r.map((v) => `${v}px`).join(' ') : sh.r,
  background: sh.fill,
  border: sh.stroke ? `${sh.stroke.w}px solid ${sh.stroke.c}` : undefined,
});

interface Picked {
  selector: string;
  tag: string;
  w: number;
  h: number;
  styles: Record<string, string>;
}

/** Navegador embutido (webview): voltar, avançar, recarregar, endereço e abrir no navegador padrão. O título da página vira o nome da aba. */
export const BrowserView: React.FC<Props> = ({ tab, active, isDark, accentColor, tokens, onChange, inspector }) => {
  const ref = useRef<any>(null);
  const initialUrl = useRef(tab.url);
  const [input, setInput] = useState(tab.url);
  const [loading, setLoading] = useState(true);
  const [nav, setNav] = useState({ back: false, forward: false });
  const [failed, setFailed] = useState<string | null>(null);
  const ft = getFieldTokens(isDark);
  const [inspecting, setInspecting] = useState(false);
  const inspectingRef = useRef(false);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [edited, setEdited] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState<string | null>(null);
  // simulação de dispositivo: a página roda no tamanho do aparelho e é reduzida para caber na área
  const [deviceId, setDeviceId] = useState('responsive');
  const [landscape, setLandscape] = useState(false);
  const [deviceMenu, setDeviceMenu] = useState<HTMLElement | null>(null);
  const [stage, setStage] = useState({ w: 0, h: 0 });
  const stageRef = useRef<HTMLDivElement>(null);
  const device: DevicePreset | null = DEVICES.find((d) => d.id === deviceId) || null;
  const dev = device ? { ...device, w: landscape ? device.h : device.w, h: landscape ? device.w : device.h } : null;
  const fr = device && dev ? frameSpec(device, dev.w, dev.h) : null;
  const shapes = device && dev && fr ? frameShapes(device, fr, dev.w, dev.h, landscape, isDark) : null;
  const devScale = fr && stage.w ? Math.min(1, (stage.w - 24) / fr.totalW, (stage.h - 24) / fr.totalH) : 1;

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setStage({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    const wv = ref.current;
    if (!wv) return;
    const apply = () => {
      try {
        window.electronAPI?.browser?.emulate(wv.getWebContentsId(), dev ? { w: dev.w, h: dev.h, dpr: dev.dpr, mobile: dev.mobile, ua: dev.ua } : null)
          .then(() => dev && wv.reload?.());
      } catch {}
    };
    apply();
    // o id do conteúdo só existe depois que a página anexou; repete ao ficar pronta
    wv.addEventListener('dom-ready', apply, { once: true });
    return () => wv.removeEventListener('dom-ready', apply);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deviceId, landscape]);

  // senhas salvas: captura o login enviado na página e oferece guardar; o botão de chave preenche logins salvos
  type Login = { id: string; origin: string; username: string; updatedAt: number };
  const [cred, setCred] = useState<{ origin: string; username: string; password: string; changed: boolean } | null>(null);
  const [keyMenu, setKeyMenu] = useState<HTMLElement | null>(null);
  const [logins, setLogins] = useState<Login[]>([]);
  const [noVault, setNoVault] = useState(false);
  const originOf = (u: string) => { try { return new URL(u).origin; } catch { return ''; } };
  const siteOrigin = originOf(tab.url);
  const loadLogins = () => window.electronAPI?.passwords?.list().then(setLogins).catch(() => {});
  useEffect(() => { loadLogins(); }, [tab.url]);
  const siteLogins = logins.filter((l) => l.origin === siteOrigin);
  const fill = async (l: Login) => {
    const pw = await window.electronAPI?.passwords?.reveal(l.id);
    if (pw === null || pw === undefined) return;
    run(`window.__auraFill && window.__auraFill(${JSON.stringify(l.username)}, ${JSON.stringify(pw)})`);
    setKeyMenu(null);
  };
  const copyPassword = async (l: Login) => {
    const pw = await window.electronAPI?.passwords?.reveal(l.id);
    if (pw) copy(`pw-${l.id}`, pw);
  };
  const saveCred = async () => {
    if (!cred) return;
    await window.electronAPI?.passwords?.save(cred.origin, cred.username, cred.password);
    setCred(null);
    loadLogins();
  };
  const neverCred = async () => {
    if (!cred) return;
    await window.electronAPI?.passwords?.never(cred.origin);
    setCred(null);
  };

  const [colorFor, setColorFor] = useState<{ prop: string; anchor: HTMLElement } | null>(null);

  const run = (code: string) => {
    try {
      return ref.current?.executeJavaScript(code);
    } catch {
      return undefined;
    }
  };
  const toggleInspect = () => {
    const next = !inspecting;
    setInspecting(next);
    inspectingRef.current = next;
    if (next) run(INSPECT_SCRIPT);
    else run('window.__auraInspect && window.__auraInspect.off()');
  };
  const applyStyle = (prop: string, value: string) => {
    setEdited((e) => ({ ...e, [prop]: value }));
    run(`window.__auraInspect && window.__auraInspect.set(${JSON.stringify(prop)}, ${JSON.stringify(value)})`);
  };
  const resetStyles = () => {
    setEdited({});
    run('window.__auraInspect && window.__auraInspect.reset()');
  };
  /** Arrastar na horizontal altera valores numéricos (px, em, %, opacidade...). Shift acelera, Alt afina. */
  const startScrub = (e: React.MouseEvent, prop: string, value: string, input?: HTMLInputElement) => {
    const m = NUM.exec(value.trim());
    if (!m || (!m[2] && !UNITLESS.has(prop))) return;
    if (input) e.preventDefault();
    const start = Number(m[1]);
    const unit = m[2] || '';
    const startX = e.clientX;
    const base = prop === 'opacity' ? 0.01 : unit === 'em' || unit === 'rem' || (prop === 'line-height' && !unit) ? 0.1 : 1;
    let moved = false;
    const move = (ev: MouseEvent) => {
      const dx = ev.clientX - startX;
      if (!moved && Math.abs(dx) < 3) return;
      moved = true;
      document.body.style.cursor = 'ew-resize';
      const mult = ev.shiftKey ? 10 : ev.altKey ? 0.1 : 1;
      let v = Math.round((start + dx * base * mult) * 100) / 100;
      if (prop === 'opacity') v = Math.min(1, Math.max(0, v));
      applyStyle(prop, `${v}${unit}`);
    };
    const up = () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
      document.body.style.cursor = '';
      if (input && !moved) input.focus();
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  };
  /** Captura a página; com um dispositivo escolhido, o PNG sai com a moldura do aparelho. Salva o arquivo e copia a imagem. */
  const [shotBusy, setShotBusy] = useState(false);
  const capture = async () => {
    const wv = ref.current;
    if (!wv || shotBusy) return;
    setShotBusy(true);
    try {
      const shot = await wv.capturePage();
      const img = new Image();
      img.src = shot.toDataURL();
      await img.decode();
      let canvas: HTMLCanvasElement;
      if (device && dev) canvas = composeMockup(img, device, dev.w, dev.h, landscape, isDark);
      else {
        canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        canvas.getContext('2d')!.drawImage(img, 0, 0);
      }
      const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
      if (!blob) return;
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      } catch {}
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${hostLabel(tab.url).replace(/[^\w.-]+/g, '_')}${device ? `-${device.id}` : ''}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      setCopied('shot');
      setTimeout(() => setCopied((c) => (c === 'shot' ? null : c)), 1800);
    } catch {
    } finally {
      setShotBusy(false);
    }
  };
  const copy = (key: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopied(key);
    setTimeout(() => setCopied((c) => (c === key ? null : c)), 1200);
  };
  const cssText = () => {
    if (!picked) return '';
    const keys = Object.keys(edited).length ? Object.keys(edited) : Object.keys(picked.styles);
    return `${picked.selector} {\n${keys.map((k) => `  ${k}: ${edited[k] ?? picked.styles[k]};`).join('\n')}\n}`;
  };

  useEffect(() => {
    const wv = ref.current;
    if (!wv) return;
    const sync = () => {
      try {
        setNav({ back: wv.canGoBack(), forward: wv.canGoForward() });
      } catch {}
    };
    // o script de login é seguro de injetar várias vezes (ele se protege); injeta em todos os eventos de carga para não perder o primeiro
    const injectCred = () => {
      try {
        wv.executeJavaScript(CRED_SCRIPT).catch(() => {});
      } catch {}
    };
    injectCred();
    const onNav = (e: any) => {
      if (e.isMainFrame === false) return;
      setInput(e.url);
      setFailed(null);
      onChange({ url: e.url });
      sync();
    };
    const handlers: Array<[string, (e: any) => void]> = [
      ['did-start-loading', () => setLoading(true)],
      ['dom-ready', () => { injectCred(); if (inspectingRef.current) ref.current?.executeJavaScript(INSPECT_SCRIPT).catch(() => {}); }],
      ['did-finish-load', injectCred],
      ['did-navigate', injectCred],
      ['console-message', (e) => {
        if (typeof e.message === 'string' && e.message.startsWith(CRED_PREFIX)) {
          try {
            const c = JSON.parse(e.message.slice(CRED_PREFIX.length));
            window.electronAPI?.passwords?.check(c.origin, c.username, c.password).then((st) => {
              if (st === 'unavailable') setNoVault(true);
              else if (st === 'new' || st === 'changed') setCred({ ...c, changed: st === 'changed' });
            });
          } catch {}
          return;
        }
        if (typeof e.message !== 'string' || !e.message.startsWith(INSPECT_PREFIX)) return;
        try {
          const data = JSON.parse(e.message.slice(INSPECT_PREFIX.length)) as Picked;
          setPicked((prev) => {
            if (prev?.selector !== data.selector) setEdited({});
            return data;
          });
        } catch {}
      }],
      ['did-stop-loading', () => { setLoading(false); sync(); }],
      ['did-navigate', onNav],
      ['did-navigate-in-page', onNav],
      ['page-favicon-updated', (e) => { const f = Array.isArray(e.favicons) ? e.favicons.find((x: string) => /^https?:|^data:/.test(x)) : undefined; if (f) { onChange({ favicon: f }); rememberFavicon(wv.getURL?.() || tab.url, f); } }],
      ['page-title-updated', (e) => onChange({ title: e.title || hostLabel(wv.getURL?.() || tab.url) })],
      ['did-fail-load', (e) => { if (e.isMainFrame && e.errorCode !== -3) setFailed(`${e.errorDescription || 'Falha ao carregar'} (${e.validatedURL})`); }],
    ];
    handlers.forEach(([n, h]) => wv.addEventListener(n, h));
    return () => handlers.forEach(([n, h]) => wv.removeEventListener(n, h));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // a aba pediu outro endereço de fora (ex.: clique em outro link) sem o usuário ter navegado
  useEffect(() => {
    const wv = ref.current;
    if (!wv || tab.url === input) return;
    try {
      if (wv.getURL?.() !== tab.url) wv.loadURL(tab.url);
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab.url]);

  const go = (v: string) => {
    const url = normalizeUrl(v);
    setInput(url);
    try {
      ref.current?.loadURL(url);
    } catch {}
  };
  const btn = (enabled = true): React.CSSProperties => ({ width: 24, height: 24, border: 'none', borderRadius: 5, background: 'transparent', color: enabled ? tokens.textSecondary : tokens.textMuted, opacity: enabled ? 1 : 0.45, cursor: enabled ? 'pointer' : 'default', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: 0, transition: 'background-color 150ms var(--ease-out), color 150ms var(--ease-out)' });

  return (
    <div style={{ flex: '1 1 0', minWidth: 0, minHeight: 0, display: active ? 'flex' : 'none', flexDirection: 'column', background: tokens.bgCard }}>
      <div style={{ height: 36, padding: '0 8px', display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
        <button type="button" className="df-pressable" title="Voltar" disabled={!nav.back} onClick={() => ref.current?.goBack()} style={btn(nav.back)}><ArrowLeft size={14} /></button>
        <button type="button" className="df-pressable" title="Avançar" disabled={!nav.forward} onClick={() => ref.current?.goForward()} style={btn(nav.forward)}><ArrowRight size={14} /></button>
        <button type="button" className="df-pressable" title="Recarregar" onClick={() => ref.current?.reload()} style={btn()}>
          {loading ? <Loader2 size={14} className="spin-animate" color={accentColor} /> : <RotateCw size={14} />}
        </button>
        <input
          className="df-field"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && go(input)}
          onFocus={(e) => e.currentTarget.select()}
          placeholder="Digite um endereço"
          style={{ flex: 1, minWidth: 0, height: 26, background: ft.fieldBg, border: ft.fieldBorder, boxShadow: 'none', borderRadius: 6, padding: '0 10px', color: tokens.textPrimary, fontSize: 12, fontFamily: 'inherit', outline: 'none', boxSizing: 'border-box' }}
        />
        <button
          type="button"
          className="df-pressable"
          title={siteLogins.length ? 'Logins salvos deste site' : 'Senhas salvas'}
          onClick={(e) => setKeyMenu(e.currentTarget)}
          style={{ ...btn(), color: siteLogins.length ? accentColor : tokens.textSecondary, background: siteLogins.length ? `${accentColor}26` : 'transparent' }}
        >
          <KeyRound size={14} />
        </button>
        <button
          type="button"
          className="df-pressable"
          title="Simular dispositivo: ver a página em celular, tablet ou outras larguras"
          onClick={(e) => setDeviceMenu(e.currentTarget)}
          style={{ ...btn(), width: 'auto', padding: '0 6px', gap: 5, fontSize: 11.5, background: device ? `${accentColor}26` : 'transparent', color: device ? accentColor : tokens.textSecondary }}
        >
          <Smartphone size={14} />
          {dev && <span style={{ whiteSpace: 'nowrap' }}>{dev.label} · {dev.w}×{dev.h}{devScale < 1 ? ` · ${Math.round(devScale * 100)}%` : ''}</span>}
        </button>
        <button
          type="button"
          className="df-pressable"
          title={device ? 'Capturar a tela com a moldura do aparelho (salva o PNG e copia a imagem)' : 'Capturar a página (salva o PNG e copia a imagem)'}
          disabled={shotBusy}
          onClick={capture}
          style={{ ...btn(), color: copied === 'shot' ? accentColor : tokens.textSecondary }}
        >
          {shotBusy ? <Loader2 size={14} className="spin-animate" color={accentColor} /> : copied === 'shot' ? <Check size={14} /> : <Camera size={14} />}
        </button>
        {device && (
          <button type="button" className="df-pressable" title="Girar o dispositivo" onClick={() => setLandscape((v) => !v)} style={{ ...btn(), color: landscape ? accentColor : tokens.textSecondary }}><RotateCw size={14} style={{ transform: 'rotate(90deg)' }} /></button>
        )}
        {inspector && (
          <button
            type="button"
            className="df-pressable"
            title={inspecting ? 'Parar de inspecionar' : 'Inspecionar elemento: passe o mouse para identificar e clique para editar o CSS'}
            onClick={toggleInspect}
            style={{ ...btn(), background: inspecting ? `${accentColor}26` : 'transparent', color: inspecting ? accentColor : tokens.textSecondary }}
          >
            <MousePointerClick size={14} />
          </button>
        )}
        <button type="button" className="df-pressable" title="Abrir no navegador padrão" onClick={() => window.electronAPI?.shell?.openExternal?.(tab.url)} style={btn()}><ExternalLink size={14} /></button>
      </div>
      {(cred || noVault) && (
        <div className="df-subtle-enter" style={{ margin: '0 8px 6px', padding: '6px 10px', borderRadius: 6, background: `${accentColor}1f`, display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0, fontSize: 12, color: tokens.textPrimary }}>
          <KeyRound size={14} color={accentColor} style={{ flexShrink: 0 }} />
          {noVault ? (
            <>
              <span style={{ flex: 1 }}>O cofre do sistema não está disponível, então não é possível salvar senhas com segurança.</span>
              <button type="button" className="df-pressable" onClick={() => setNoVault(false)} style={{ ...btn(), width: 'auto', padding: '0 8px', fontSize: 12 }}>Fechar</button>
            </>
          ) : cred && (
            <>
              <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {cred.changed ? 'Atualizar a senha' : 'Salvar a senha'} de <b style={{ fontWeight: 500 }}>{cred.username || 'este login'}</b> em {hostLabel(cred.origin)}?
              </span>
              <button type="button" className="df-pressable" onClick={saveCred} style={{ height: 24, border: 'none', borderRadius: 5, padding: '0 10px', background: accentColor, color: '#fff', fontSize: 12, cursor: 'pointer', fontFamily: 'inherit' }}>{cred.changed ? 'Atualizar' : 'Salvar'}</button>
              <button type="button" className="df-pressable" onClick={() => setCred(null)} style={{ ...btn(), width: 'auto', padding: '0 8px', fontSize: 12 }}>Agora não</button>
              <button type="button" className="df-pressable" title="Não perguntar mais neste site" onClick={neverCred} style={{ ...btn(), width: 'auto', padding: '0 8px', fontSize: 12 }}>Nunca</button>
            </>
          )}
        </div>
      )}
      <div style={{ flex: '1 1 0', minHeight: 0, display: 'flex' }}>
      <div ref={stageRef} style={{ flex: '1 1 0', minWidth: 0, minHeight: 0, position: 'relative', borderRadius: 10, overflow: 'hidden', background: dev ? (isDark ? '#1b1c1f' : '#d9dce1') : '#ffffff' }}>
        <div
          style={dev && fr
            ? { position: 'absolute', left: Math.max(0, (stage.w - fr.totalW * devScale) / 2), top: 12, width: fr.totalW, height: fr.totalH, transform: `scale(${devScale})`, transformOrigin: 'top left' }
            : { position: 'absolute', inset: 0 }}
        >
          {shapes?.under.map((sh, i) => <div key={`u${i}`} style={shapeStyle(sh)} />)}
          {/* a tela é recortada com os cantos arredondados do aparelho */}
          <div
            key="screen"
            style={dev && fr
              ? { position: 'absolute', left: fr.screenX, top: fr.screenY, width: dev.w, height: dev.h, borderRadius: fr.inner, overflow: 'hidden', background: '#fff' }
              : { position: 'absolute', inset: 0, borderRadius: 10, overflow: 'hidden', background: '#fff' }}
          >
            {React.createElement('webview', {
              ref,
              src: initialUrl.current,
              partition: 'persist:aura-browser',
              allowpopups: 'true',
              style: { position: 'absolute', inset: 0, width: '100%', height: '100%' },
            })}
          </div>
          {shapes?.over.map((sh, i) => <div key={`o${i}`} style={{ ...shapeStyle(sh), zIndex: 1 }} />)}
        </div>
        {failed && (
          <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, textAlign: 'center', fontSize: 12.5, color: tokens.textSecondary, background: tokens.bgCard }}>
            Não foi possível abrir a página. {failed}
          </div>
        )}
      </div>
      {keyMenu && (
        <PopupPortal anchor={keyMenu} open onClose={() => setKeyMenu(null)} width={290} maxHeight={380} isDark={isDark}>
          {[{ title: `Deste site (${hostLabel(siteOrigin) || 'sem endereço'})`, items: siteLogins, here: true }, { title: 'Outros sites', items: logins.filter((l) => l.origin !== siteOrigin), here: false }].map((g) => g.items.length > 0 && (
            <div key={g.title} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span style={{ padding: '4px 8px 2px', fontSize: 10.5, fontWeight: 500, letterSpacing: 0.4, textTransform: 'uppercase', color: tokens.textMuted }}>{g.title}</span>
              {g.items.map((l) => (
                <div key={l.id} style={{ display: 'flex', alignItems: 'center', gap: 4, borderRadius: 6, padding: '0 4px 0 8px', height: 32, color: tokens.textPrimary }}>
                  <button
                    type="button"
                    className="df-pressable"
                    disabled={!g.here}
                    title={g.here ? 'Preencher o login na página' : hostLabel(l.origin)}
                    onClick={() => fill(l)}
                    style={{ flex: 1, minWidth: 0, height: 28, border: 'none', background: 'transparent', color: 'inherit', textAlign: 'left', fontSize: 12.5, cursor: g.here ? 'pointer' : 'default', fontFamily: 'inherit', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', padding: 0 }}
                  >
                    {l.username || 'Sem usuário'}{!g.here && <span style={{ color: tokens.textMuted }}> · {hostLabel(l.origin)}</span>}
                  </button>
                  <button type="button" className="df-pressable" title="Copiar senha" onClick={() => copyPassword(l)} style={{ ...btn(), width: 22, height: 22 }}>{copied === `pw-${l.id}` ? <Check size={12} color={accentColor} /> : <Copy size={12} />}</button>
                  <button type="button" className="df-pressable" title="Apagar login salvo" onClick={async () => { await window.electronAPI?.passwords?.remove(l.id); loadLogins(); }} style={{ ...btn(), width: 22, height: 22 }}><Trash2 size={12} /></button>
                </div>
              ))}
            </div>
          ))}
          {logins.length === 0 && <span style={{ padding: '8px', fontSize: 12, color: tokens.textSecondary }}>Nenhuma senha salva ainda. Ao fazer login em um site, o app pergunta se você quer guardar.</span>}
        </PopupPortal>
      )}
      {deviceMenu && (
        <PopupPortal anchor={deviceMenu} open onClose={() => setDeviceMenu(null)} width={230} maxHeight={420} isDark={isDark}>
          {[{ id: 'responsive', label: 'Responsivo (tamanho da área)', w: 0, h: 0 }, ...DEVICES].map((d) => {
            const on = d.id === deviceId;
            return (
              <button
                key={d.id}
                type="button"
                className="df-pressable"
                onClick={() => { setDeviceId(d.id); setDeviceMenu(null); }}
                style={{ height: 30, border: 'none', borderRadius: 6, padding: '0 8px', background: on ? `${accentColor}26` : 'transparent', color: on ? accentColor : tokens.textPrimary, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, fontSize: 12.5, cursor: 'pointer', fontFamily: 'inherit', transition: 'background-color 150ms var(--ease-out)' }}
                onMouseEnter={(e) => { if (!on) e.currentTarget.style.background = `${tokens.textMuted}22`; }}
                onMouseLeave={(e) => { if (!on) e.currentTarget.style.background = 'transparent'; }}
              >
                <span>{d.label}</span>
                {d.w > 0 && <span style={{ fontSize: 11, color: tokens.textMuted }}>{d.w}×{d.h}</span>}
              </button>
            );
          })}
        </PopupPortal>
      )}
      {colorFor && picked && (
        <PopupPortal anchor={colorFor.anchor} open onClose={() => setColorFor(null)} width={240} maxHeight={380} isDark={isDark}>
          {(() => {
            const cur = parseColor(edited[colorFor.prop] ?? picked.styles[colorFor.prop] ?? '');
            return (
              <DevFlowColorPicker
                color={cur.hex}
                isDark={isDark}
                onChange={(hex) => {
                  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
                  applyStyle(colorFor.prop, cur.a > 0 && cur.a < 1 ? `rgba(${r}, ${g}, ${b}, ${cur.a})` : hex);
                }}
              />
            );
          })()}
        </PopupPortal>
      )}
      {inspector && (
        // o painel de CSS expande e contrai na lateral; o conteúdo mantém a largura durante a animação
        <div style={{ width: inspecting ? 300 : 0, flexShrink: 0, overflow: 'hidden', opacity: inspecting ? 1 : 0, transition: 'width 0.26s var(--ease-out), opacity 0.2s ease', display: 'flex' }}>
        <div style={{ width: 300, flexShrink: 0, display: 'flex', flexDirection: 'column', background: tokens.bgCard, color: tokens.textPrimary, minHeight: 0 }}>
          {!picked ? (
            <div style={{ margin: 'auto', padding: 16, fontSize: 12, color: tokens.textSecondary, textAlign: 'center' }}>Passe o mouse sobre a página para identificar os elementos e clique em um para editar o CSS.</div>
          ) : (
            <>
              <div style={{ padding: '8px 10px', display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 12, fontWeight: 500, color: accentColor }}>{picked.tag} <span style={{ color: tokens.textMuted, fontWeight: 400 }}>{picked.w} × {picked.h}</span></div>
                  <div title={picked.selector} style={{ fontSize: 11, color: tokens.textSecondary, fontFamily: 'JetBrains Mono, Menlo, monospace', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{picked.selector}</div>
                </div>
                <button type="button" className="df-pressable" title="Copiar seletor" onClick={() => copy('sel', picked.selector)} style={btn()}>{copied === 'sel' ? <Check size={13} color={accentColor} /> : <Copy size={13} />}</button>
              </div>
              <div style={{ flex: '1 1 0', minHeight: 0, overflowY: 'auto', padding: '0 10px', display: 'flex', flexDirection: 'column', gap: 4 }}>
                {GROUPS.map((g, gi) => {
                  const keys = g.props.filter((x) => x in picked.styles);
                  if (!keys.length) return null;
                  return (
                    <div key={g.title} style={{ display: 'flex', flexDirection: 'column', gap: 4, paddingTop: gi ? 8 : 0, marginTop: gi ? 4 : 0, borderTop: gi ? `1px solid ${tokens.textMuted}33` : 'none' }}>
                      <span style={{ fontSize: 10.5, fontWeight: 500, letterSpacing: 0.4, textTransform: 'uppercase', color: tokens.textMuted, paddingBottom: 2, display: 'flex', alignItems: 'center', gap: 6 }}>
                        {(() => { const GI = GROUP_ICONS[g.title]; return GI ? <GI size={12} /> : null; })()}
                        {g.title}
                      </span>
                {keys.map((k) => {
                  const val = edited[k] ?? picked.styles[k];
                  const changed = k in edited;
                  const choices = CHOICES[k];
                  const scrubbable = (() => { const m = NUM.exec(val.trim()); return !!m && (!!m[2] || UNITLESS.has(k)); })();
                  return (
                    <div key={k + picked.selector} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span
                        title={scrubbable ? `${k}: arraste para a esquerda ou direita para alterar (Shift acelera, Alt afina)` : k}
                        onMouseDown={(e) => startScrub(e, k, val)}
                        style={{ width: 96, flexShrink: 0, fontSize: 11, color: changed ? accentColor : tokens.textSecondary, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', cursor: scrubbable ? 'ew-resize' : 'default', userSelect: 'none' }}
                      >{k}</span>
                      {(k === 'color' || k === 'background-color') && (
                        <button
                          type="button"
                          title="Escolher cor"
                          onClick={(e) => setColorFor({ prop: k, anchor: e.currentTarget })}
                          style={{ width: 14, height: 14, borderRadius: 3, flexShrink: 0, padding: 0, border: 'none', cursor: 'pointer', background: val, boxShadow: `inset 0 0 0 1px ${tokens.textMuted}66` }}
                        />
                      )}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        {choices ? (
                          <DevFlowSelect
                            value={val}
                            onChange={(v) => applyStyle(k, String(v))}
                            options={(choices.includes(val) ? choices : [val, ...choices]).map((c) => { const Icon = CHOICE_ICONS[k]?.[c]; return { value: c, label: c, icon: Icon ? <Icon size={14} /> : undefined }; })}
                            isEffectiveDark={isDark}
                            accentColor={accentColor}
                            width="100%"
                          />
                        ) : (
                          <input
                            className="df-field"
                            defaultValue={val}
                            key={val}
                            onMouseDown={(e) => startScrub(e, k, val, e.currentTarget)}
                            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                            onBlur={(e) => e.currentTarget.value !== val && applyStyle(k, e.currentTarget.value)}
                            style={{ width: '100%', height: 26, background: ft.fieldBg, border: ft.fieldBorder, boxShadow: 'none', borderRadius: 5, padding: '0 8px', color: tokens.textPrimary, fontSize: 11.5, fontFamily: 'JetBrains Mono, Menlo, monospace', outline: 'none', boxSizing: 'border-box', cursor: scrubbable ? 'ew-resize' : 'text' }}
                          />
                        )}
                      </div>
                      <button type="button" className="df-pressable" title={`Copiar ${k}`} onClick={() => copy(k, `${k}: ${val};`)} style={{ ...btn(), width: 22, height: 22 }}>{copied === k ? <Check size={12} color={accentColor} /> : <Copy size={12} />}</button>
                    </div>
                  );
                })}
                    </div>
                  );
                })}
              </div>
              <div style={{ padding: 10, display: 'flex', gap: 8, flexShrink: 0 }}>
                <button type="button" className="df-pressable" onClick={() => copy('css', cssText())} title={Object.keys(edited).length ? 'Copiar só as propriedades alteradas' : 'Copiar todas as propriedades mostradas'} style={{ flex: 1, height: 28, border: 'none', borderRadius: 6, background: accentColor, color: '#fff', fontSize: 12, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, fontFamily: 'inherit' }}>
                  {copied === 'css' ? <Check size={13} /> : <Copy size={13} />} {copied === 'css' ? 'Copiado' : Object.keys(edited).length ? 'Copiar alterações' : 'Copiar CSS'}
                </button>
                <button type="button" className="df-pressable" disabled={!Object.keys(edited).length} title="Desfazer as alterações" onClick={resetStyles} style={{ height: 28, border: 'none', borderRadius: 6, padding: '0 10px', background: ft.fieldBg, color: tokens.textPrimary, fontSize: 12, cursor: Object.keys(edited).length ? 'pointer' : 'default', opacity: Object.keys(edited).length ? 1 : 0.5, display: 'inline-flex', alignItems: 'center', gap: 6, fontFamily: 'inherit' }}>
                  <RotateCcw size={13} />
                </button>
              </div>
            </>
          )}
        </div>
        </div>
      )}
      </div>
    </div>
  );
};
