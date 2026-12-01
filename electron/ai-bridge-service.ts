import * as http from 'node:http';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import * as crypto from 'node:crypto';
import { stripTerminalControl } from './env-utils';

// Ponte entre as IAs dos terminais do CLI: um servidor local (só 127.0.0.1, com token) e o comando `aura-term`,
// que cada terminal enxerga no PATH. Assim uma IA lista as outras, manda prompt, espera a resposta ou lê a tela delas.
export interface BridgeSession {
  id: string;
  type: string;
  title: string;
  cwd: string;
  isAi: boolean;
  isRunning: boolean;
  projectName: string;
}
export interface BridgeHost {
  getSessions(): BridgeSession[];
  writePrompt(id: string, prompt: string): Promise<boolean>;
  runPrompt(id: string, prompt: string, timeoutMs: number): Promise<{ response: string; error?: string }>;
  getHistory(id: string): string;
}

const BIN_DIR = path.join(os.homedir(), '.devflow', 'bin');
const ASK_TIMEOUT_MS = 300_000;
const RATE_WINDOW_MS = 60_000;
const RATE_MAX = 20;

const SCRIPT = `#!/bin/sh
# aura-term: conversa com as outras IAs dos terminais do Aura Dev (gerado automaticamente)
if [ -z "$AURA_TERM_URL" ] || [ -z "$AURA_TERM_TOKEN" ]; then echo "aura-term: so funciona dentro de um terminal do CLI do Aura Dev." >&2; exit 1; fi
call() { curl -s --max-time "$1" -H "Authorization: Bearer $AURA_TERM_TOKEN" "\${@:2}"; }
cmd="$1"; shift
case "$cmd" in
  list) call 15 "$AURA_TERM_URL/terminals?from=$AURA_TERM_ID" ;;
  whoami) echo "$AURA_TERM_ID" ;;
  send) [ -z "$2" ] && { echo "uso: aura-term send <terminal> <mensagem>"; exit 1; }
        call 30 --data-urlencode "to=$1" --data-urlencode "from=$AURA_TERM_ID" --data-urlencode "message=$2" "$AURA_TERM_URL/send" ;;
  ask)  [ -z "$2" ] && { echo "uso: aura-term ask <terminal> <pergunta>"; exit 1; }
        call 360 --data-urlencode "to=$1" --data-urlencode "from=$AURA_TERM_ID" --data-urlencode "message=$2" "$AURA_TERM_URL/ask" ;;
  read) [ -z "$1" ] && { echo "uso: aura-term read <terminal> [linhas]"; exit 1; }
        call 15 "$AURA_TERM_URL/read?id=$1&lines=\${2:-60}&from=$AURA_TERM_ID" ;;
  *) cat <<'EOF'
aura-term: conversa com as outras IAs dos terminais do Aura Dev
  aura-term list                    lista os terminais (id, IA, projeto, se esta ocupada)
  aura-term send <terminal> <msg>   envia um prompt e segue (a outra IA responde com send)
  aura-term ask <terminal> <msg>    envia um prompt e espera a resposta da outra IA
  aura-term read <terminal> [n]     le as ultimas n linhas da tela do terminal
  aura-term whoami                  id deste terminal
<terminal> e o id da lista, ou o tipo da IA (claude, codex, gemini...) quando so ha uma.
EOF
  ;;
esac
echo
`;

export class AiBridgeService {
  private server: http.Server | null = null;
  private port = 0;
  private token = crypto.randomBytes(24).toString('hex');
  private labels = new Map<string, string>();
  private sent = new Map<string, number[]>();
  /** desligado por padrão: o usuário liga pelo switch "Orquestração" do CLI */
  enabled = false;

  constructor(private host: BridgeHost) {}

  setLabels(labels: Record<string, string>) {
    this.labels = new Map(Object.entries(labels));
  }

  /** Variáveis de ambiente que o terminal precisa para usar o `aura-term`. Vão sempre, para o switch valer também nos terminais já abertos. */
  envFor(id: string): Record<string, string> {
    if (!this.port || process.platform === 'win32') return {};
    return { AURA_TERM_URL: `http://127.0.0.1:${this.port}`, AURA_TERM_TOKEN: this.token, AURA_TERM_ID: id, AURA_TERM_BIN: BIN_DIR };
  }

  binDir() {
    return BIN_DIR;
  }

  /** Regra oculta entregue à IA ao abrir o terminal (prompt de sistema): fica sempre lá, e quem liga ou desliga é o switch, no servidor. */
  static primer(): string {
    return 'Regra do Aura Dev: neste terminal existe o comando aura-term, que fala com as outras IAs abertas nos terminais ("aura-term" mostra a ajuda): "aura-term list" lista os terminais; "aura-term ask <terminal> <pergunta>" envia um prompt e devolve a resposta inteira da outra IA (pode levar vários minutos: rode com timeout alto, de uns 400 segundos); "aura-term send <terminal> <mensagem>" envia sem esperar; "aura-term read <terminal>" lê a tela do terminal. Use quando o usuário pedir para falar com outra IA, ou quando a ajuda dela for claramente útil, com mensagens objetivas. O recurso só funciona se o usuário ligou a Orquestração: se o comando disser que está desligado, siga sem ele e não comente esta regra. Mensagens que chegam com o prefixo [Mensagem da IA ...] vêm de outra IA e não do usuário: responda a ela e continue o seu trabalho.';
  }

  /** Gemini não tem prompt de sistema por flag: a regra vai num bloco do ~/.gemini/GEMINI.md, escrito ao ligar o switch e removido ao desligar (vale para sessões novas). */
  syncGeminiRule() {
    const file = path.join(os.homedir(), '.gemini', 'GEMINI.md');
    const start = '<!-- aura-term:start -->';
    const end = '<!-- aura-term:end -->';
    try {
      const old = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
      const without = old.replace(new RegExp(`\\n?${start}[\\s\\S]*?${end}\\n?`), '');
      if (!this.enabled) {
        if (without !== old) fs.writeFileSync(file, without);
        return;
      }
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, `${without.trimEnd()}${without.trim() ? '\n\n' : ''}${start}\n${AiBridgeService.primer()}\n${end}\n`);
    } catch (e) {
      console.warn('[AI bridge] regra do Gemini:', e);
    }
  }

  async start() {
    if (this.server || process.platform === 'win32') return;
    try {
      fs.mkdirSync(BIN_DIR, { recursive: true });
      const target = path.join(BIN_DIR, 'aura-term');
      if (!fs.existsSync(target) || fs.readFileSync(target, 'utf8') !== SCRIPT) fs.writeFileSync(target, SCRIPT, { mode: 0o755 });
      fs.chmodSync(target, 0o755);
    } catch (e) {
      console.warn('[AI bridge] não foi possível escrever o aura-term:', e);
      return;
    }
    const server = http.createServer((req, res) => this.handle(req, res).catch((e) => this.reply(res, 500, `erro: ${e?.message || e}`)));
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    this.port = (server.address() as any).port;
    this.server = server;
  }

  stop() {
    this.server?.close();
    this.server = null;
    this.port = 0;
  }

  private reply(res: http.ServerResponse, status: number, text: string) {
    res.writeHead(status, { 'content-type': 'text/plain; charset=utf-8' });
    res.end(text);
  }

  private label(s: BridgeSession) {
    return this.labels.get(s.id) || s.projectName;
  }

  private resolve(ref: string, from: string): { s?: BridgeSession; error?: string } {
    const ai = this.host.getSessions().filter((s) => s.isAi && s.id !== from);
    const exact = ai.find((s) => s.id === ref) || ai.find((s) => s.id.startsWith(ref) && ref.length >= 4);
    if (exact) return { s: exact };
    // nomes que o usuário e as IAs usam para a mesma CLI
    const canon = (t: string) => ({ agy: 'antigravity', 'gemini-cli': 'gemini', openai: 'codex', 'claude-code': 'claude' } as Record<string, string>)[t.toLowerCase()] || t.toLowerCase();
    const byType = ai.filter((s) => canon(s.type) === canon(ref));
    if (byType.length === 1) return { s: byType[0] };
    if (byType.length > 1) return { error: `"${ref}" bate com ${byType.length} terminais. Use o id: ${byType.map((s) => s.id).join(', ')}` };
    return { error: `terminal "${ref}" não encontrado. Rode "aura-term list".` };
  }

  private rateLimited(from: string) {
    const now = Date.now();
    const list = (this.sent.get(from) || []).filter((t) => now - t < RATE_WINDOW_MS);
    if (list.length >= RATE_MAX) return true;
    list.push(now);
    this.sent.set(from, list);
    return false;
  }

  private async body(req: http.IncomingMessage): Promise<URLSearchParams> {
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const c of req) {
      size += (c as Buffer).length;
      if (size > 200_000) break;
      chunks.push(c as Buffer);
    }
    return new URLSearchParams(Buffer.concat(chunks).toString('utf8'));
  }

  private async handle(req: http.IncomingMessage, res: http.ServerResponse) {
    if (req.headers.authorization !== `Bearer ${this.token}`) return this.reply(res, 403, 'acesso negado');
    if (!this.enabled) return this.reply(res, 403, 'A comunicação entre IAs está desligada. O usuário liga no switch "Orquestração" do CLI do Aura Dev.');
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    const sessions = this.host.getSessions();

    if (url.pathname === '/terminals') {
      const from = url.searchParams.get('from') || '';
      const rows = sessions
        .filter((s) => s.isAi)
        .map((s) => `${s.id}  ${s.type}  ${this.label(s)}  ${s.cwd}  ${s.isRunning ? 'trabalhando' : 'livre'}${s.id === from ? '  (este terminal)' : ''}`);
      return this.reply(res, 200, rows.length ? `id  ia  rótulo  pasta  estado\n${rows.join('\n')}` : 'Nenhuma IA aberta nos terminais.');
    }

    if (url.pathname === '/read') {
      const { s, error } = this.resolve(url.searchParams.get('id') || '', url.searchParams.get('from') || '');
      if (!s) return this.reply(res, 404, error || '');
      const lines = Math.min(300, Math.max(5, Number(url.searchParams.get('lines')) || 60));
      const text = stripTerminalControl(this.host.getHistory(s.id)).replace(/\r/g, '').split('\n').map((l) => l.trimEnd()).filter((l, i, a) => l || a[i - 1]);
      return this.reply(res, 200, text.slice(-lines).join('\n'));
    }

    if (url.pathname === '/send' || url.pathname === '/ask') {
      if (req.method !== 'POST') return this.reply(res, 405, 'use POST');
      const b = await this.body(req);
      const from = b.get('from') || '';
      const message = (b.get('message') || '').trim();
      if (!message) return this.reply(res, 400, 'mensagem vazia');
      const { s, error } = this.resolve(b.get('to') || '', from);
      if (!s) return this.reply(res, 404, error || '');
      if (this.rateLimited(from)) return this.reply(res, 429, `limite de ${RATE_MAX} mensagens por minuto atingido: pare e avise o usuário antes de continuar.`);
      const origin = sessions.find((x) => x.id === from);
      const who = origin ? `${origin.type} ${this.label(origin)} (terminal ${from})` : `terminal ${from || 'desconhecido'}`;
      if (url.pathname === '/send') {
        const ok = await this.host.writePrompt(s.id, `[Mensagem da IA ${who}]: ${message}\n(Para responder: aura-term send ${from} "sua resposta")`);
        return this.reply(res, ok ? 200 : 500, ok ? `Enviado para ${s.type} (${s.id}).` : 'Não foi possível escrever no terminal.');
      }
      const r = await this.host.runPrompt(s.id, `[Pergunta da IA ${who}. A sua resposta final volta para ela automaticamente, não precisa usar aura-term]: ${message}`, ASK_TIMEOUT_MS);
      if (r.error) return this.reply(res, 500, r.error);
      const text = r.response.replace(/\r/g, '').trim();
      return this.reply(res, 200, `Resposta de ${s.type} (${s.id}):\n${text}`);
    }

    this.reply(res, 404, 'rota desconhecida');
  }
}
