import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Eye, Minus, Plus, Maximize2 } from 'lucide-react';

interface Props {
  content: string;
  accentColor: string;
  isDark: boolean;
  tokens: { textPrimary: string; textSecondary: string; textMuted: string; bgCard: string };
}

type Bg = 'auto' | 'grid' | 'light' | 'dark';

const BG_LABEL: Record<Bg, string> = { auto: 'Auto', grid: 'Xadrez', light: 'Claro', dark: 'Escuro' };

const NAMED: Record<string, string> = { white: '#ffffff', black: '#000000', red: '#ff0000', yellow: '#ffff00', gray: '#808080', grey: '#808080', silver: '#c0c0c0', lightgray: '#d3d3d3', whitesmoke: '#f5f5f5', ivory: '#fffff0', beige: '#f5f5dc', gold: '#ffd700', orange: '#ffa500', lime: '#00ff00', cyan: '#00ffff', pink: '#ffc0cb', navy: '#000080', blue: '#0000ff', green: '#008000', purple: '#800080', brown: '#a52a2a' };

/** Luminância média (0 a 1) das cores usadas no SVG; sem cor definida vale preto, como no padrão do SVG. */
function svgLuminance(svg: string): number {
  const vals = [...svg.matchAll(/(?:fill|stroke|stop-color|color)\s*[=:]\s*["']?\s*(#[0-9a-f]{3,8}|rgba?\([^)]*\)|[a-z]+)/gi)].map((m) => m[1].toLowerCase());
  const lums: number[] = [];
  for (const v of vals) {
    let r = -1, g = 0, b = 0;
    if (v[0] === '#') {
      const h = v.length <= 5 ? v.slice(1, 4).replace(/./g, (c) => c + c) : v.slice(1, 7);
      if (h.length === 6) [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
    } else if (v.startsWith('rgb')) {
      const n = v.match(/[\d.]+/g)?.map(Number);
      if (n && n.length >= 3) [r, g, b] = n;
    } else if (NAMED[v]) {
      [r, g, b] = [1, 3, 5].map((i) => parseInt(NAMED[v].slice(i, i + 2), 16));
    } else if (v === 'currentcolor') {
      [r, g, b] = [0, 0, 0];
    }
    if (r >= 0) lums.push((0.2126 * r + 0.7152 * g + 0.0722 * b) / 255);
  }
  return lums.length ? lums.reduce((a, c) => a + c, 0) / lums.length : 0;
}

/** Visualizador de SVG: renderiza como imagem (scripts do arquivo não rodam), com zoom e fundo trocável. */
export const SvgPreview: React.FC<Props> = ({ content, accentColor, isDark, tokens }) => {
  const [zoom, setZoom] = useState<number | 'fit'>('fit');
  const [bg, setBg] = useState<Bg>('auto');
  const [broken, setBroken] = useState(false);
  const areaRef = useRef<HTMLDivElement>(null);
  const [area, setArea] = useState({ w: 0, h: 0 });

  const src = useMemo(() => {
    let svg = content.trim();
    // sem xmlns o navegador não desenha o SVG como imagem
    if (/<svg\b/i.test(svg) && !/<svg\b[^>]*\sxmlns\s*=/i.test(svg)) svg = svg.replace(/<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }, [content]);

  useEffect(() => setBroken(false), [src]);

  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setArea({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const size = useMemo(() => {
    const tag = /<svg\b[^>]*>/i.exec(content)?.[0] || '';
    const num = (n: string) => {
      const v = new RegExp(`\\s${n}\\s*=\\s*["']([\\d.]+)(?:px)?["']`, 'i').exec(tag)?.[1];
      return v ? Number(v) : 0;
    };
    const vb = /viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(tag);
    const w = num('width') || (vb ? Number(vb[1]) : 0);
    const h = num('height') || (vb ? Number(vb[2]) : 0);
    return w && h ? { w: Math.round(w), h: Math.round(h) } : null;
  }, [content]);

  // zoom que faz o SVG caber inteiro na área (amplia SVGs pequenos e reduz os grandes)
  const fit = size && area.w && area.h ? Math.min((area.w * 0.92) / size.w, (area.h * 0.92) / size.h) : 1;
  const z = zoom === 'fit' ? fit : zoom;
  const step = (d: number) => setZoom(Math.min(16, Math.max(0.05, Math.round((z + d * Math.max(1, z)) * 100) / 100)));
  // automático: SVG claro vai para fundo escuro e SVG escuro para fundo claro
  const lum = useMemo(() => svgLuminance(content), [content]);
  const eff: Bg = bg === 'auto' ? (lum > 0.6 ? 'dark' : lum < 0.4 ? 'light' : 'grid') : bg;
  const surface = eff === 'light' ? '#ffffff' : eff === 'dark' ? '#16181d' : undefined;
  const grid = isDark ? ['#2b2c2f', '#232427'] : ['#e6e8ec', '#f4f5f7'];
  const bgStyle: React.CSSProperties = surface
    ? { background: surface }
    : { backgroundColor: grid[1], backgroundImage: `linear-gradient(45deg, ${grid[0]} 25%, transparent 25%, transparent 75%, ${grid[0]} 75%), linear-gradient(45deg, ${grid[0]} 25%, transparent 25%, transparent 75%, ${grid[0]} 75%)`, backgroundSize: '16px 16px', backgroundPosition: '0 0, 8px 8px' };

  const btn = (active: boolean): React.CSSProperties => ({ height: 20, padding: '0 6px', border: 'none', borderRadius: 4, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 4, cursor: 'pointer', fontSize: 11, fontFamily: 'inherit', background: active ? `${accentColor}26` : 'transparent', color: active ? accentColor : tokens.textSecondary, transition: 'background-color 150ms var(--ease-out), color 150ms var(--ease-out)' });

  return (
    <div style={{ flex: '1 1 0', minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
      <div style={{ height: 26, padding: '0 8px', display: 'flex', alignItems: 'center', gap: 6, background: isDark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.03)', fontSize: 11, color: tokens.textSecondary, flexShrink: 0 }}>
        <Eye size={11} color={accentColor} />
        <span>SVG{size ? ` · ${size.w} × ${size.h}` : ''}</span>
        <span style={{ flex: 1 }} />
        {(['auto', 'grid', 'light', 'dark'] as Bg[]).map((b) => (
          <button key={b} type="button" className="df-pressable" title={b === 'auto' ? 'Fundo automático: escolhe claro ou escuro conforme as cores do SVG' : `Fundo ${BG_LABEL[b].toLowerCase()}`} onClick={() => setBg(b)} style={btn(bg === b)}>{BG_LABEL[b]}</button>
        ))}
        <button type="button" className="df-pressable" title="Reduzir" onClick={() => step(-0.1)} style={{ ...btn(false), width: 20, padding: 0 }}><Minus size={11} /></button>
        <button type="button" className="df-pressable" title="Ampliar" onClick={() => step(0.1)} style={{ ...btn(false), width: 20, padding: 0 }}><Plus size={11} /></button>
        <button type="button" className="df-pressable" title="Ajustar à área" onClick={() => setZoom('fit')} style={{ ...btn(zoom === 'fit'), minWidth: 38 }}>
          {zoom === 'fit' && <Maximize2 size={11} />}{Math.round(z * 100)}%
        </button>
      </div>
      <div ref={areaRef} style={{ flex: '1 1 0', minHeight: 0, overflow: 'auto', display: 'flex', ...bgStyle }}>
        {broken ? (
          <span style={{ margin: 'auto', fontSize: 12, color: tokens.textMuted }}>O SVG tem um erro e não pôde ser desenhado.</span>
        ) : (
          <img
            src={src}
            alt="SVG"
            draggable={false}
            onError={() => setBroken(true)}
            style={size
              ? { margin: 'auto', width: size.w * z, height: size.h * z, flexShrink: 0, transition: 'width 150ms var(--ease-out), height 150ms var(--ease-out)' }
              : { margin: 'auto', maxWidth: '92%', maxHeight: '92%', objectFit: 'contain' }}
          />
        )}
      </div>
    </div>
  );
};
