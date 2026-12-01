/** Prefixo das mensagens de login capturadas na página. */
export const CRED_PREFIX = '__AURA_CRED__';

/** Injetado em toda página das abas de navegador: detecta o envio de um formulário com senha e sabe preencher login salvo. */
export const CRED_SCRIPT = `(() => {
  if (window.__auraCred) return;
  const PREFIX = ${JSON.stringify(CRED_PREFIX)};
  let last = '', lastAt = 0;
  const fields = (scope) => {
    const inputs = [...scope.querySelectorAll('input')];
    const pw = inputs.find((i) => i.type === 'password' && i.value);
    if (!pw) return null;
    let user = '';
    for (let i = inputs.indexOf(pw) - 1; i >= 0; i--) {
      const t = (inputs[i].type || 'text').toLowerCase();
      if (['text', 'email', 'tel'].includes(t) && inputs[i].value) { user = inputs[i].value; break; }
    }
    return { username: user, password: pw.value };
  };
  const send = (scope) => {
    const f = fields(scope);
    if (!f) return;
    const key = f.username + '\\u0000' + f.password;
    if (key === last && Date.now() - lastAt < 1500) return;
    last = key; lastAt = Date.now();
    console.log(PREFIX + JSON.stringify({ origin: location.origin, ...f }));
  };
  document.addEventListener('submit', (e) => send(e.target), true);
  document.addEventListener('click', (e) => {
    const b = e.target && e.target.closest && e.target.closest('button,input[type=submit],[role=button]');
    if (b) send(b.closest('form') || document);
  }, true);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target && e.target.tagName === 'INPUT') send(e.target.closest('form') || document);
  }, true);
  const setVal = (el, v) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(el, v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  };
  window.__auraFill = (username, password) => {
    const visible = (i) => i.offsetParent !== null;
    const inputs = [...document.querySelectorAll('input')].filter(visible);
    const pw = inputs.find((i) => i.type === 'password');
    if (!pw) return false;
    for (let i = inputs.indexOf(pw) - 1; i >= 0; i--) {
      const t = (inputs[i].type || 'text').toLowerCase();
      if (['text', 'email', 'tel'].includes(t)) { setVal(inputs[i], username); break; }
    }
    setVal(pw, password);
    return true;
  };
  window.__auraCred = true;
})()`;
