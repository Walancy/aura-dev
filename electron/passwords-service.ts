import { app, safeStorage } from 'electron';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { randomUUID } from 'node:crypto';

interface Entry {
  id: string;
  origin: string;
  username: string;
  /** senha cifrada com o cofre do sistema (Keychain no macOS, DPAPI no Windows), em base64 */
  secret: string;
  updatedAt: number;
}

interface Store {
  entries: Entry[];
  never: string[];
}

export interface SavedLogin {
  id: string;
  origin: string;
  username: string;
  updatedAt: number;
}

/** Senhas salvas dos logins feitos nas abas de navegador do app. A senha só sai daqui por `reveal`, para preencher ou copiar. */
export class PasswordsService {
  private file = () => path.join(app.getPath('userData'), 'browser-passwords.json');

  private read(): Store {
    try {
      const raw = JSON.parse(fs.readFileSync(this.file(), 'utf8'));
      return { entries: Array.isArray(raw.entries) ? raw.entries : [], never: Array.isArray(raw.never) ? raw.never : [] };
    } catch {
      return { entries: [], never: [] };
    }
  }

  private write(store: Store) {
    fs.writeFileSync(this.file(), JSON.stringify(store), { mode: 0o600 });
  }

  private plain(e: Entry): string {
    try {
      return safeStorage.decryptString(Buffer.from(e.secret, 'base64'));
    } catch {
      return '';
    }
  }

  private view = (e: Entry): SavedLogin => ({ id: e.id, origin: e.origin, username: e.username, updatedAt: e.updatedAt });

  available(): boolean {
    return safeStorage.isEncryptionAvailable();
  }

  list(origin?: string): SavedLogin[] {
    const all = this.read().entries.filter((e) => !origin || e.origin === origin);
    return all.sort((a, b) => b.updatedAt - a.updatedAt).map(this.view);
  }

  /** 'same' já está salva igual, 'changed' existe com outra senha, 'new' não existe, 'never' o usuário pediu para não perguntar neste site */
  check(origin: string, username: string, password: string): 'new' | 'changed' | 'same' | 'never' | 'unavailable' {
    if (!this.available()) return 'unavailable';
    const store = this.read();
    if (store.never.includes(origin)) return 'never';
    const found = store.entries.find((e) => e.origin === origin && e.username === username);
    if (!found) return 'new';
    return this.plain(found) === password ? 'same' : 'changed';
  }

  save(origin: string, username: string, password: string): boolean {
    if (!this.available() || !origin || !password) return false;
    const store = this.read();
    const secret = safeStorage.encryptString(password).toString('base64');
    const found = store.entries.find((e) => e.origin === origin && e.username === username);
    if (found) {
      found.secret = secret;
      found.updatedAt = Date.now();
    } else {
      store.entries.push({ id: randomUUID(), origin, username, secret, updatedAt: Date.now() });
    }
    this.write(store);
    return true;
  }

  reveal(id: string): string | null {
    const e = this.read().entries.find((x) => x.id === id);
    return e ? this.plain(e) : null;
  }

  remove(id: string) {
    const store = this.read();
    store.entries = store.entries.filter((e) => e.id !== id);
    this.write(store);
  }

  never(origin: string) {
    const store = this.read();
    if (!store.never.includes(origin)) store.never.push(origin);
    this.write(store);
  }
}
