import { jwtDecode } from 'jwt-decode';
import { z } from 'zod';
import { ApiError, requestJson } from '../../shared/api/http';
import type { components } from '../../shared/api/generated';

type Credentials = components['schemas']['LoginRequest'];
type Transport = typeof requestJson;
const tokensSchema = z.object({ token: z.string().min(1), refreshToken: z.string().min(1) });
const claimsSchema = z.object({
  sub: z.string().min(1),
  role: z.enum(['USER', 'PROVIDER']),
  exp: z.number().int().positive(),
});
export type AuthSession = { id: string; role: 'USER' | 'PROVIDER'; expiresAt: number };
export const SESSION_STORAGE_KEY = 'petcare_session';
type Tokens = z.infer<typeof tokensSchema>;

export function createAuthSession(transport: Transport = requestJson, storage?: Storage) {
  let tokens: Tokens | null = null;
  let snapshot: AuthSession | null = null;
  let generation = 0;
  let storageAvailable = !!storage;
  let renewal: { generation: number; promise: Promise<string> } | null = null;
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((listener) => listener());
  const assertGeneration = (expected: number) => {
    if (expected !== generation)
      throw new ApiError('La sesión cambió. Vuelve a iniciar sesión para continuar.', 401);
  };
  const readStored = (): Tokens | null => {
    try {
      const value = storage?.getItem(SESSION_STORAGE_KEY);
      if (!value) return null;
      return tokensSchema.parse(JSON.parse(value));
    } catch {
      return null;
    }
  };
  const persist = (value: Tokens | null) => {
    try {
      if (value) storage?.setItem(SESSION_STORAGE_KEY, JSON.stringify(value));
      else storage?.removeItem(SESSION_STORAGE_KEY);
    } catch {
      storageAvailable = false;
      // Storage may be disabled; the session remains usable in memory.
    }
  };
  const clear = (persistChange = true) => {
    generation++;
    tokens = null;
    snapshot = null;
    renewal = null;
    if (persistChange) persist(null);
    emit();
  };
  const store = (data: unknown, options: { allowExpired?: boolean; persist?: boolean } = {}) => {
    const parsed = tokensSchema.safeParse(data);
    if (!parsed.success)
      throw new ApiError('El servidor no devolvió los tokens de autenticación esperados.', 0);
    let claims: z.infer<typeof claimsSchema>;
    try {
      claims = claimsSchema.parse(jwtDecode(parsed.data.token));
    } catch {
      throw new ApiError('El token recibido no contiene una identidad y un rol válidos.', 401);
    }
    if (!options.allowExpired && claims.exp * 1000 <= Date.now())
      throw new ApiError('El token recibido ya ha expirado. Vuelve a iniciar sesión.', 401);
    if (snapshot && (snapshot.id !== claims.sub || snapshot.role !== claims.role))
      throw new ApiError('La identidad de la cuenta cambió durante la renovación.', 401);
    tokens = parsed.data;
    snapshot = { id: claims.sub, role: claims.role, expiresAt: claims.exp * 1000 };
    if (options.persist !== false) persist(tokens);
    emit();
    return parsed.data.token;
  };
  const syncFromStorage = () => {
    if (!storage || !storageAvailable) return;
    const stored = readStored();
    if (!stored) {
      if (tokens) clear(false);
      return;
    }
    if (stored.token === tokens?.token && stored.refreshToken === tokens.refreshToken) return;
    try {
      const claims = claimsSchema.parse(jwtDecode(stored.token));
      if (snapshot && (snapshot.id !== claims.sub || snapshot.role !== claims.role)) clear(false);
      store(stored, { allowExpired: true, persist: false });
    } catch {
      clear();
    }
  };
  syncFromStorage();
  const refresh = (): Promise<string> => {
    if (renewal?.generation === generation) return renewal.promise;
    if (!tokens) return Promise.reject(new ApiError('Inicia sesión para continuar.', 401));
    const expected = generation;
    const refreshToken = tokens.refreshToken;
    const execute = async () => {
      try {
        // Another tab may have rotated the pair while this tab waited for the lock.
        if (storage && storageAvailable) {
          const stored = readStored();
          if (stored && stored.refreshToken !== refreshToken) {
            syncFromStorage();
            assertGeneration(expected);
            if (tokens && snapshot && snapshot.expiresAt - Date.now() >= 20_000)
              return tokens.token;
          } else if (!stored) {
            // Distinguish a cross-tab logout from unavailable browser storage.
            let removed = false;
            try {
              removed = storage.getItem(SESSION_STORAGE_KEY) === null;
            } catch {
              storageAvailable = false;
              // Continue with the in-memory session when storage is unavailable.
            }
            if (removed) {
              clear(false);
              assertGeneration(expected);
            }
          }
        }
        assertGeneration(expected);
        const activeRefreshToken = tokens?.refreshToken;
        const data = await transport('/auth/refresh', {
          method: 'POST',
          body: JSON.stringify({ refreshToken: activeRefreshToken }),
        });
        assertGeneration(expected);
        if (storage && storageAvailable) {
          try {
            const storedValue = storage.getItem(SESSION_STORAGE_KEY);
            if (storedValue === null) {
              clear(false);
              assertGeneration(expected);
            }
            const latest = readStored();
            if (!latest || latest.refreshToken !== activeRefreshToken) {
              generation++;
              syncFromStorage();
              throw new ApiError('La sesión cambió. Vuelve a intentarlo.', 401);
            }
          } catch (error) {
            if (error instanceof ApiError) throw error;
          }
        }
        return store(data);
      } catch (error) {
        // A consumed refresh token is never retried, even after an ambiguous network failure.
        if (expected === generation) clear();
        throw error;
      } finally {
        if (renewal?.generation === expected) renewal = null;
      }
    };
    const promise =
      storage && typeof navigator !== 'undefined' && navigator.locks
        ? Promise.resolve(navigator.locks.request('petcare-session-refresh', execute))
        : execute();
    renewal = { generation: expected, promise };
    return promise;
  };
  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => snapshot,
    getGeneration: () => generation,
    getToken: () => tokens?.token ?? null,
    assertGeneration,
    clear,
    syncFromStorage,
    refresh,
    async accessToken() {
      if (!tokens || !snapshot) throw new ApiError('Inicia sesión para continuar.', 401);
      return snapshot.expiresAt - Date.now() < 20_000 ? refresh() : tokens.token;
    },
    async login(credentials: Credentials) {
      clear();
      const expected = generation;
      const data = await transport('/auth/login', {
        method: 'POST',
        body: JSON.stringify(credentials),
      });
      assertGeneration(expected);
      store(data);
    },
  };
}

let browserStorage: Storage | undefined;
try {
  browserStorage = globalThis.localStorage;
} catch {
  // Some browsers deny access to storage entirely.
}
export const authSession = createAuthSession(requestJson, browserStorage);
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === SESSION_STORAGE_KEY || event.key === null) authSession.syncFromStorage();
  });
}
