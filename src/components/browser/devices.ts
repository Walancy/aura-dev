export interface DevicePreset {
  id: string;
  label: string;
  w: number;
  h: number;
  dpr: number;
  /** dispositivo de toque: simula tela móvel (toque, viewport) e usa o user agent do aparelho */
  mobile: boolean;
  ua?: string;
  /** moldura desenhada em volta da tela */
  kind: 'phone' | 'phone-home' | 'tablet' | 'laptop' | 'monitor';
  /** recorte da câmera: ilha dinâmica, furo ou nenhum */
  cutout?: 'island' | 'punch';
}

export interface FrameSpec {
  /** tamanho total, com moldura e base */
  totalW: number;
  totalH: number;
  frameW: number;
  frameH: number;
  /** posição da tela na caixa total */
  screenX: number;
  screenY: number;
  /** deslocamento horizontal da moldura na caixa total (o notebook tem base mais larga) */
  ox: number;
  radius: number;
  inner: number;
}

/** Medidas da moldura (em px do aparelho) para o tamanho de tela atual. */
export const frameSpec = (d: DevicePreset, w: number, h: number): FrameSpec => {
  const [bx, bt, bb, radius, extra] =
    d.kind === 'phone-home' ? [14, 56, 56, 38, 0]
    : d.kind === 'phone' ? [12, 12, 12, 46, 0]
    : d.kind === 'tablet' ? [18, 18, 18, 30, 0]
    : d.kind === 'laptop' ? [14, 16, 14, 16, 18]
    : [14, 14, 40, 12, 70];
  const ox = d.kind === 'laptop' ? 45 : 0;
  const frameW = w + bx * 2;
  const frameH = h + bt + bb;
  return { totalW: frameW + ox * 2, totalH: frameH + extra, frameW, frameH, screenX: ox + bx, screenY: bt, ox, radius, inner: Math.max(4, radius - Math.min(bx, 12)) };
};

/** Forma desenhada da moldura: serve tanto para o DOM quanto para o PNG capturado. */
export interface Shape {
  x: number;
  y: number;
  w: number;
  h: number;
  r?: number | number[];
  fill?: string;
  stroke?: { w: number; c: string };
}

/** `under` fica atrás da tela (corpo, botões, bases) e `over` por cima dela (câmera, ilha, barra de gestos). */
export const frameShapes = (d: DevicePreset, f: FrameSpec, w: number, h: number, landscape: boolean, dark: boolean): { under: Shape[]; over: Shape[] } => {
  const metal = '#3d3e43';
  const base = dark ? '#17181b' : '#2a2b30';
  const cx = f.ox + f.frameW / 2;
  const under: Shape[] = [{ x: f.ox, y: 0, w: f.frameW, h: f.frameH, r: f.radius, fill: '#050506', stroke: { w: 3, c: d.kind === 'laptop' || d.kind === 'monitor' ? '#2c2d31' : metal } }];
  const over: Shape[] = [];
  const phone = d.kind === 'phone' || d.kind === 'phone-home';
  if (phone && !landscape) {
    under.push(
      { x: f.ox - 4, y: 60, w: 4, h: 28, r: [3, 0, 0, 3], fill: metal },
      { x: f.ox - 4, y: 170, w: 4, h: 56, r: [3, 0, 0, 3], fill: metal },
      { x: f.ox - 4, y: 230, w: 4, h: 56, r: [3, 0, 0, 3], fill: metal },
      { x: f.ox + f.frameW, y: 190, w: 4, h: 84, r: [0, 3, 3, 0], fill: metal },
    );
    if (d.cutout === 'island') {
      over.push({ x: cx - 48, y: f.screenY + 10, w: 96, h: 28, r: 14, fill: '#000' }, { x: cx - 60, y: f.screenY + h - 12, w: 120, h: 4, r: 2, fill: 'rgba(0,0,0,0.55)' });
    }
    if (d.cutout === 'punch') over.push({ x: cx - 7, y: f.screenY + 10, w: 14, h: 14, r: 7, fill: '#000' });
    if (d.kind === 'phone-home') {
      over.push({ x: cx - 28, y: 22, w: 56, h: 6, r: 3, fill: '#1f2023' }, { x: cx - 20, y: f.frameH - 48, w: 40, h: 40, r: 20, stroke: { w: 2, c: '#2a2b2f' } });
    }
  }
  if (d.kind === 'tablet') {
    if (!landscape) under.push({ x: f.ox + f.frameW - 80 - 44, y: -4, w: 44, h: 4, r: [3, 3, 0, 0], fill: metal });
    over.push({ x: landscape ? f.ox + 8 : cx - 3, y: landscape ? f.frameH / 2 - 3 : 7, w: 6, h: 6, r: 3, fill: '#1f2023' });
  }
  if (d.kind === 'laptop') {
    under.push({ x: 0, y: f.frameH - 2, w: f.totalW, h: 18, r: [0, 0, 14, 14], fill: base }, { x: cx - 50, y: f.frameH - 2, w: 100, h: 6, r: [0, 0, 8, 8], fill: dark ? '#0c0c0e' : '#1a1b1e' });
    over.push({ x: cx - 3, y: 5, w: 6, h: 6, r: 3, fill: '#1f2023' });
  }
  if (d.kind === 'monitor') under.push({ x: cx - 30, y: f.frameH, w: 60, h: 40, fill: base }, { x: cx - 110, y: f.frameH + 38, w: 220, h: 12, r: 6, fill: base });
  return { under, over };
};

const pathOf = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number | number[] = 0) => {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
};

/** Monta o PNG do aparelho inteiro: moldura, a captura da tela recortada e os detalhes por cima. */
export const composeMockup = (img: CanvasImageSource, d: DevicePreset, w: number, h: number, landscape: boolean, dark: boolean): HTMLCanvasElement => {
  const f = frameSpec(d, w, h);
  const { under, over } = frameShapes(d, f, w, h, landscape, dark);
  const pad = 10;
  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = (f.totalW + pad * 2) * scale;
  canvas.height = (f.totalH + pad * 2) * scale;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);
  ctx.translate(pad, pad);
  const draw = (sh: Shape) => {
    if (sh.fill) {
      ctx.fillStyle = sh.fill;
      pathOf(ctx, sh.x, sh.y, sh.w, sh.h, sh.r);
      ctx.fill();
    }
    if (sh.stroke) {
      const i = sh.stroke.w / 2;
      const r = typeof sh.r === 'number' ? Math.max(0, sh.r - i) : sh.r;
      ctx.lineWidth = sh.stroke.w;
      ctx.strokeStyle = sh.stroke.c;
      pathOf(ctx, sh.x + i, sh.y + i, sh.w - sh.stroke.w, sh.h - sh.stroke.w, r);
      ctx.stroke();
    }
  };
  under.forEach(draw);
  ctx.save();
  pathOf(ctx, f.screenX, f.screenY, w, h, f.inner);
  ctx.clip();
  ctx.drawImage(img, f.screenX, f.screenY, w, h);
  ctx.restore();
  over.forEach(draw);
  return canvas;
};

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const IPAD = 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36';

export const DEVICES: DevicePreset[] = [
  { id: 'iphone-se', label: 'iPhone SE', w: 375, h: 667, dpr: 2, mobile: true, ua: IPHONE, kind: 'phone-home' },
  { id: 'iphone-14-pro', label: 'iPhone 14 Pro', w: 393, h: 852, dpr: 3, mobile: true, ua: IPHONE, kind: 'phone', cutout: 'island' },
  { id: 'iphone-15-pro-max', label: 'iPhone 15 Pro Max', w: 430, h: 932, dpr: 3, mobile: true, ua: IPHONE, kind: 'phone', cutout: 'island' },
  { id: 'pixel-7', label: 'Pixel 7', w: 412, h: 915, dpr: 2.6, mobile: true, ua: ANDROID, kind: 'phone', cutout: 'punch' },
  { id: 'galaxy-s20', label: 'Galaxy S20', w: 360, h: 800, dpr: 3, mobile: true, ua: ANDROID, kind: 'phone', cutout: 'punch' },
  { id: 'ipad-mini', label: 'iPad Mini', w: 768, h: 1024, dpr: 2, mobile: true, ua: IPAD, kind: 'tablet' },
  { id: 'ipad-pro-11', label: 'iPad Pro 11"', w: 834, h: 1194, dpr: 2, mobile: true, ua: IPAD, kind: 'tablet' },
  { id: 'laptop', label: 'Notebook 1280', w: 1280, h: 800, dpr: 1, mobile: false, kind: 'laptop' },
  { id: 'desktop', label: 'Desktop Full HD', w: 1920, h: 1080, dpr: 1, mobile: false, kind: 'monitor' },
];
