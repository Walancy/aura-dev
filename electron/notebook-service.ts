import { spawn, execFile, type ChildProcess } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { KERNEL_PY } from './notebook-kernel';

const MARK = '\u0001AURA\u0002';
const isWin = process.platform === 'win32';

export interface PythonOption {
  path: string;
  label: string;
  /** De onde vem: Ambiente virtual, Homebrew, Sistema, Conda... */
  source: string;
}

function sourceOf(p: string, venv: boolean): string {
  if (venv) return 'Ambiente virtual';
  const l = p.toLowerCase().replace(/\\/g, '/');
  if (l.includes('homebrew') || l.includes('/cellar/') || l.includes('linuxbrew')) return 'Homebrew';
  if (l.includes('pyenv')) return 'pyenv';
  if (/conda|miniforge|mambaforge/.test(l)) return 'Conda';
  if (l.includes('windowsapps')) return 'Microsoft Store';
  if (l.startsWith('/usr/bin') || l.startsWith('/system/')) return 'Sistema';
  return 'PATH';
}

function run(cmd: string, args: string[], env: Record<string, string>, timeout: number, cwd?: string): Promise<{ ok: boolean; output: string }> {
  return new Promise((resolve) => {
    execFile(cmd, args, { env, timeout, cwd, maxBuffer: 8 * 1024 * 1024 }, (err, stdout, stderr) => {
      resolve({ ok: !err, output: `${stdout}${stderr}`.trim().slice(-1500) || (err ? err.message : '') });
    });
  });
}

interface Kernel {
  proc: ChildProcess;
  python: string;
  cwd: string;
  buf: string;
  version?: string;
}

/** Kernels de Python dos notebooks: um por arquivo, com estado que persiste entre as células. */
export class NotebookService {
  private kernels = new Map<string, Kernel>();
  constructor(
    private send: (id: string, event: Record<string, unknown>) => void,
    private env: () => Record<string, string>,
    private scriptDir: () => string,
  ) {}

  private scriptPath(): string {
    const file = path.join(this.scriptDir(), 'aura-notebook-kernel.py');
    try {
      if (fs.readFileSync(file, 'utf8') === KERNEL_PY) return file;
    } catch {}
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, KERNEL_PY);
    return file;
  }

  /** Pythons que o notebook pode usar: ambientes virtuais da pasta do projeto e os do PATH. */
  async pythons(cwd: string): Promise<PythonOption[]> {
    const bin = isWin ? path.join('Scripts', 'python.exe') : path.join('bin', 'python');
    const found: string[] = [];
    const add = (p: string) => {
      if (p && !found.includes(p)) found.push(p);
    };
    for (const dir of [cwd, path.dirname(cwd)]) {
      for (const v of ['.venv', 'venv', 'env']) {
        const p = path.join(dir, v, bin);
        if (fs.existsSync(p)) add(p);
      }
    }
    for (const name of isWin ? ['python', 'py'] : ['python3', 'python']) {
      for (const dir of (this.env().PATH || '').split(path.delimiter)) {
        const p = path.join(dir, isWin ? `${name}.exe` : name);
        if (dir && fs.existsSync(p)) add(p);
      }
    }
    const out: PythonOption[] = [];
    await Promise.all(
      found.slice(0, 8).map(
        (p) =>
          new Promise<void>((resolve) => {
            execFile(p, ['--version'], { timeout: 4000, env: this.env() }, (err, stdout, stderr) => {
              const v = `${stdout}${stderr}`.trim().replace(/^Python\s*/i, '');
              if (!err && v) {
                const venvDir = path.basename(path.dirname(path.dirname(p)));
                const venv = ['.venv', 'venv', 'env'].includes(venvDir);
                out.push({ path: p, label: `Python ${v}${venv ? ` (${venvDir})` : ''}`, source: sourceOf(p, venv) });
              }
              resolve();
            });
          }),
      ),
    );
    return found.map((p) => out.find((o) => o.path === p)).filter((o): o is PythonOption => !!o);
  }

  private which(name: string): string | null {
    for (const dir of (this.env().PATH || '').split(path.delimiter)) {
      const p = path.join(dir, isWin ? `${name}.exe` : name);
      if (dir && fs.existsSync(p)) return p;
    }
    return null;
  }

  /** Instala ou atualiza o Python pelo gerenciador do sistema (Homebrew no Mac, winget no Windows). No Linux pede instalação manual. */
  async installPython(): Promise<{ success: boolean; manual?: boolean; action?: 'install' | 'upgrade'; output: string }> {
    const env = this.env();
    const long = 15 * 60 * 1000;
    if (process.platform === 'darwin') {
      const brew = this.which('brew');
      if (!brew) return { success: false, manual: true, output: 'O Homebrew não está instalado.' };
      const has = (await run(brew, ['list', '--versions', 'python'], env, 30000)).ok;
      const r = await run(brew, has ? ['upgrade', 'python'] : ['install', 'python'], env, long);
      return { success: r.ok, action: has ? 'upgrade' : 'install', output: r.output };
    }
    if (isWin) {
      const winget = this.which('winget');
      if (!winget) return { success: false, manual: true, output: 'O winget não está disponível.' };
      const flags = ['--id', 'Python.Python.3.13', '-e', '--accept-package-agreements', '--accept-source-agreements'];
      const up = await run(winget, ['upgrade', ...flags], env, long);
      if (up.ok) return { success: true, action: 'upgrade', output: up.output };
      const r = await run(winget, ['install', ...flags], env, long);
      return { success: r.ok || /already installed|já instalado/i.test(r.output), action: 'install', output: r.output };
    }
    return { success: false, manual: true, output: 'No Linux, instale o Python pelo gerenciador de pacotes da distribuição.' };
  }

  /** Cria a pasta .venv no projeto com o Python escolhido. */
  async createVenv(cwd: string, python: string): Promise<{ success: boolean; python?: string; output: string }> {
    const dir = path.join(cwd, '.venv');
    if (fs.existsSync(dir)) return { success: false, output: 'Já existe uma pasta .venv neste projeto.' };
    const r = await run(python, ['-m', 'venv', dir], this.env(), 120000, cwd);
    return { success: r.ok, python: path.join(dir, isWin ? 'Scripts' : 'bin', isWin ? 'python.exe' : 'python'), output: r.output };
  }

  start(id: string, python: string, cwd: string): { success: boolean; error?: string } {
    this.shutdown(id);
    try {
      const proc = spawn(python, ['-u', this.scriptPath()], {
        cwd,
        env: { ...this.env(), PYTHONUNBUFFERED: '1', PYTHONIOENCODING: 'utf-8', MPLBACKEND: 'Agg' },
        stdio: ['pipe', 'pipe', 'pipe'],
      });
      const k: Kernel = { proc, python, cwd, buf: '' };
      this.kernels.set(id, k);
      proc.stdout!.setEncoding('utf8');
      proc.stdout!.on('data', (chunk: string) => {
        k.buf += chunk;
        let i: number;
        while ((i = k.buf.indexOf('\n')) >= 0) {
          const line = k.buf.slice(0, i);
          k.buf = k.buf.slice(i + 1);
          if (!line.startsWith(MARK)) continue;
          try {
            const ev = JSON.parse(line.slice(MARK.length));
            if (ev.t === 'ready') k.version = ev.version;
            this.send(id, ev);
          } catch {}
        }
      });
      proc.stderr!.setEncoding('utf8');
      let errTail = '';
      proc.stderr!.on('data', (c: string) => {
        errTail = (errTail + c).slice(-2000);
      });
      proc.on('error', (e) => {
        this.send(id, { t: 'exit', code: -1, message: e.message });
        this.kernels.delete(id);
      });
      proc.on('exit', (code) => {
        if (this.kernels.get(id)?.proc === proc) this.kernels.delete(id);
        this.send(id, { t: 'exit', code, message: errTail.trim() });
      });
      return { success: true };
    } catch (e: any) {
      return { success: false, error: e?.message || String(e) };
    }
  }

  execute(id: string, cell: string, code: string): boolean {
    const k = this.kernels.get(id);
    if (!k || !k.proc.stdin?.writable) return false;
    k.proc.stdin.write(`${JSON.stringify({ op: 'exec', cell, code })}\n`);
    return true;
  }

  /** Interrompe a célula em execução; no Windows não há SIGINT, então o app reinicia o kernel. */
  interrupt(id: string): boolean {
    const k = this.kernels.get(id);
    if (!k || isWin) return false;
    return k.proc.kill('SIGINT');
  }

  status(id: string): { running: boolean; python?: string; version?: string } {
    const k = this.kernels.get(id);
    return k ? { running: true, python: k.python, version: k.version } : { running: false };
  }

  shutdown(id: string) {
    const k = this.kernels.get(id);
    if (!k) return;
    this.kernels.delete(id);
    try {
      k.proc.kill(isWin ? undefined : 'SIGKILL');
    } catch {}
  }

  shutdownAll() {
    for (const id of Array.from(this.kernels.keys())) this.shutdown(id);
  }
}
