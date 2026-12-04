// Kernel de Python do editor de notebooks: um processo por notebook, com estado que persiste entre as células.
// Fala com o app por linhas de JSON: comandos pelo stdin, eventos pelo stdout (cada linha começa com um marcador,
// então o que bibliotecas escreverem direto no stdout não corrompe o protocolo).
export const KERNEL_PY = String.raw`
import sys, os, json, ast, traceback, base64, io, subprocess, builtins, signal, linecache

MARK = '\x01AURA\x02'
_out = sys.__stdout__
os.environ.setdefault('MPLBACKEND', 'Agg')
sys.path.insert(0, os.getcwd())

def emit(o):
    _out.write(MARK + json.dumps(o, default=str) + '\n')
    _out.flush()

CUR = [None]
COUNT = [0]
RUNNING = [False]

class Stream:
    encoding = 'utf-8'
    errors = 'strict'
    def __init__(self, name):
        self.name = name
    def write(self, t):
        if t:
            emit({'t': 'stream', 'cell': CUR[0], 'name': self.name, 'text': str(t)})
            return len(t)
        return 0
    def flush(self):
        pass
    def isatty(self):
        return False
    def writable(self):
        return True
    def fileno(self):
        raise io.UnsupportedOperation('fileno')

sys.stdout = Stream('stdout')
sys.stderr = Stream('stderr')

def _no_input(prompt=''):
    raise RuntimeError('input() não é suportado neste notebook')
builtins.input = _no_input

def _b64(v):
    return base64.b64encode(v).decode() if isinstance(v, bytes) else v

def mime(o):
    d = {}
    for attr, key in (('_repr_html_', 'text/html'), ('_repr_markdown_', 'text/markdown'), ('_repr_svg_', 'image/svg+xml'), ('_repr_latex_', 'text/latex'), ('_repr_json_', 'application/json')):
        f = getattr(o, attr, None)
        if callable(f):
            try:
                v = f()
                if v is not None:
                    d[key] = v
            except Exception:
                pass
    for attr, key in (('_repr_png_', 'image/png'), ('_repr_jpeg_', 'image/jpeg')):
        f = getattr(o, attr, None)
        if callable(f):
            try:
                v = f()
                if v:
                    d[key] = _b64(v)
            except Exception:
                pass
    if 'image/png' not in d and type(o).__module__.startswith('matplotlib') and hasattr(o, 'savefig'):
        try:
            buf = io.BytesIO()
            o.savefig(buf, format='png', bbox_inches='tight', dpi=100)
            d['image/png'] = _b64(buf.getvalue())
        except Exception:
            pass
    try:
        d['text/plain'] = repr(o)
    except Exception:
        d['text/plain'] = '<objeto sem representação>'
    return d

def display(*objs):
    for o in objs:
        emit({'t': 'display', 'cell': CUR[0], 'data': mime(o)})

def __sh__(cmd):
    p = subprocess.Popen(cmd, shell=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, errors='replace')
    for line in p.stdout:
        sys.stdout.write(line)
    p.wait()

def __magic__(line):
    s = line.strip()
    name, _, rest = s.lstrip('%').partition(' ')
    if name in ('pip', 'conda', 'uv'):
        cmd = [sys.executable, '-m', 'pip'] + rest.split() if name == 'pip' else [name] + rest.split()
        __sh__(' '.join(cmd))
    elif name == 'cd':
        os.chdir(os.path.expanduser(rest.strip() or '~'))
    elif name == 'pwd':
        print(os.getcwd())
    elif name == 'env':
        if '=' in rest:
            k, _, v = rest.partition('=')
            os.environ[k.strip()] = v.strip()
        elif rest.strip():
            print(os.environ.get(rest.strip(), ''))
    elif name in ('matplotlib', 'load_ext', 'reload_ext', 'autoreload', 'config', 'pylab'):
        pass
    else:
        print('Comando mágico não suportado: ' + s)

ns = {'__name__': '__main__', 'display': display, '__sh__': __sh__, '__magic__': __magic__}

def preprocess(code):
    out = []
    for ln in code.split('\n'):
        s = ln.lstrip()
        ind = ln[:len(ln) - len(s)]
        if s.startswith('!'):
            out.append(ind + '__sh__(' + repr(s[1:]) + ')')
        elif s.startswith('%'):
            out.append(ind + '__magic__(' + repr(s) + ')')
        else:
            out.append(ln)
    return '\n'.join(out)

def flush_figs(cell):
    plt = sys.modules.get('matplotlib.pyplot')
    if not plt:
        return
    try:
        for n in plt.get_fignums():
            buf = io.BytesIO()
            plt.figure(n).savefig(buf, format='png', bbox_inches='tight', dpi=100)
            emit({'t': 'display', 'cell': cell, 'data': {'image/png': _b64(buf.getvalue()), 'text/plain': '<Figure>'}})
        plt.close('all')
    except Exception:
        pass

def report_error(cell, e):
    tb = e.__traceback__
    while tb and tb.tb_frame.f_code.co_filename != '<cell>':
        tb = tb.tb_next
    text = ''.join(traceback.format_exception(type(e), e, tb)).replace('File "<cell>", line', 'Cell In[%d], line' % COUNT[0])
    emit({'t': 'error', 'cell': cell, 'ename': type(e).__name__, 'evalue': str(e), 'traceback': text.rstrip('\n').split('\n')})

def run(cell, code):
    CUR[0] = cell
    COUNT[0] += 1
    emit({'t': 'start', 'cell': cell, 'count': COUNT[0]})
    RUNNING[0] = True
    try:
        src = preprocess(code)
        linecache.cache['<cell>'] = (len(src), None, src.splitlines(True), '<cell>')
        tree = ast.parse(src, '<cell>', 'exec')
        last = None
        if tree.body and isinstance(tree.body[-1], ast.Expr):
            last = ast.Expression(tree.body.pop().value)
            ast.fix_missing_locations(last)
        exec(compile(tree, '<cell>', 'exec'), ns)
        if last is not None:
            v = eval(compile(last, '<cell>', 'eval'), ns)
            if v is not None:
                ns['_'] = v
                if not code.rstrip().endswith(';'):
                    emit({'t': 'result', 'cell': cell, 'count': COUNT[0], 'data': mime(v)})
        flush_figs(cell)
    except KeyboardInterrupt:
        emit({'t': 'error', 'cell': cell, 'ename': 'KeyboardInterrupt', 'evalue': '', 'traceback': ['KeyboardInterrupt']})
    except SystemExit:
        pass
    except BaseException as e:
        report_error(cell, e)
    finally:
        RUNNING[0] = False
        emit({'t': 'done', 'cell': cell, 'count': COUNT[0]})

def _sigint(signum, frame):
    if RUNNING[0]:
        raise KeyboardInterrupt()
signal.signal(signal.SIGINT, _sigint)

emit({'t': 'ready', 'version': sys.version.split()[0], 'exe': sys.executable})
for line in sys.stdin:
    try:
        msg = json.loads(line)
    except Exception:
        continue
    if msg.get('op') == 'exec':
        run(msg['cell'], msg['code'])
`;
