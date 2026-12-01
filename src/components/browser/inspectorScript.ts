/** Prefixo das mensagens que a página inspecionada manda de volta pelo console. */
export const INSPECT_PREFIX = '__AURA_INSPECT__';

/** Propriedades de CSS mostradas e editáveis no painel do inspetor. */
export const INSPECT_PROPS = [
  'display', 'position', 'width', 'height', 'margin', 'padding', 'color', 'background-color', 'font-family', 'font-size', 'font-weight', 'line-height', 'text-align',
  'border', 'border-radius', 'opacity', 'flex-direction', 'justify-content', 'align-items', 'gap', 'overflow', 'z-index', 'box-shadow',
];

/** Script injetado na página: destaca o elemento sob o mouse, seleciona ao clicar e permite alterar estilos inline. */
export const INSPECT_SCRIPT = `(() => {
  const PREFIX = ${JSON.stringify(INSPECT_PREFIX)};
  const PROPS = ${JSON.stringify(INSPECT_PROPS)};
  if (window.__auraInspect) { window.__auraInspect.on(); return; }
  let box = null, label = null, selBox = null, on = false, sel = null, orig = null;
  const own = (el) => el === box || el === label || el === selBox;
  const selectorOf = (el) => {
    const parts = [];
    let cur = el;
    while (cur && cur.nodeType === 1 && cur !== document.documentElement) {
      if (cur.id) { parts.unshift('#' + CSS.escape(cur.id)); break; }
      let part = cur.tagName.toLowerCase();
      const cls = [...cur.classList].slice(0, 2).map((c) => '.' + CSS.escape(c)).join('');
      part += cls;
      const sib = cur.parentElement ? [...cur.parentElement.children].filter((c) => c.tagName === cur.tagName) : [];
      if (sib.length > 1 && !cls) part += ':nth-of-type(' + (sib.indexOf(cur) + 1) + ')';
      parts.unshift(part);
      const q = parts.join(' > ');
      try { if (document.querySelectorAll(q).length === 1) break; } catch (e) {}
      cur = cur.parentElement;
    }
    return parts.join(' > ');
  };
  const place = (el) => {
    const r = el.getBoundingClientRect();
    box.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483646;background:rgba(80,140,255,.22);outline:1px solid rgba(80,140,255,.9);left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px';
    const name = el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + [...el.classList].slice(0, 2).map((c) => '.' + c).join('');
    label.textContent = name + '  ' + Math.round(r.width) + ' × ' + Math.round(r.height);
    label.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483647;font:11px/1 -apple-system,sans-serif;color:#fff;background:#3b6fe0;padding:3px 6px;border-radius:3px;white-space:nowrap;left:' + Math.max(0, r.left) + 'px;top:' + (r.top > 22 ? r.top - 20 : r.bottom + 2) + 'px';
  };
  const placeSel = () => {
    if (!sel || !selBox) return;
    if (!sel.isConnected) { sel = null; selBox.style.display = 'none'; return; }
    const r = sel.getBoundingClientRect();
    selBox.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483645;background:rgba(80,140,255,.12);outline:2px solid rgba(80,140,255,1);left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px';
  };
  const hideHover = () => { if (box) box.style.display = 'none'; if (label) label.style.display = 'none'; };
  const leave = (e) => { if (!e.relatedTarget) hideHover(); };
  const reposition = () => requestAnimationFrame(placeSel);
  const report = (el) => {
    const cs = getComputedStyle(el);
    const styles = {};
    PROPS.forEach((p) => { styles[p] = cs.getPropertyValue(p); });
    const r = el.getBoundingClientRect();
    console.log(PREFIX + JSON.stringify({ selector: selectorOf(el), tag: el.tagName.toLowerCase(), w: Math.round(r.width), h: Math.round(r.height), styles }));
  };
  const move = (e) => { if (!own(e.target)) place(e.target); };
  const click = (e) => {
    if (own(e.target)) return;
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    sel = e.target; orig = sel.getAttribute('style');
    hideHover(); placeSel();
    report(sel);
  };
  const block = (e) => { if (!own(e.target)) { e.preventDefault(); e.stopPropagation(); } };
  window.__auraInspect = {
    on() {
      if (on) return; on = true;
      box = document.createElement('div'); label = document.createElement('div'); selBox = document.createElement('div');
      document.documentElement.append(selBox, box, label);
      document.addEventListener('mouseout', leave, true);
      window.addEventListener('scroll', reposition, true);
      window.addEventListener('resize', reposition);
      placeSel();
      document.addEventListener('mousemove', move, true);
      document.addEventListener('click', click, true);
      document.addEventListener('mousedown', block, true);
      document.addEventListener('mouseup', block, true);
      document.documentElement.style.cursor = 'crosshair';
    },
    off() {
      if (!on) return; on = false;
      document.removeEventListener('mousemove', move, true);
      document.removeEventListener('click', click, true);
      document.removeEventListener('mousedown', block, true);
      document.removeEventListener('mouseup', block, true);
      document.removeEventListener('mouseout', leave, true);
      window.removeEventListener('scroll', reposition, true);
      window.removeEventListener('resize', reposition);
      box && box.remove(); label && label.remove(); selBox && selBox.remove();
      document.documentElement.style.cursor = '';
    },
    set(prop, value) { if (sel) { sel.style.setProperty(prop, value); placeSel(); report(sel); } },
    reset() { if (sel) { if (orig === null) sel.removeAttribute('style'); else sel.setAttribute('style', orig); placeSel(); report(sel); } },
  };
  window.__auraInspect.on();
})()`;
