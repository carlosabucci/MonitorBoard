/**
 * Onde os tokens da sessão moram no cliente.
 *
 * É I/O (localStorage), então mora em `platform/` como tudo que fala com o
 * mundo de fora. A API pública é a mesma de antes: `getAccess`, `setTokens`,
 * `isLoggedIn`, `setRememberMe`, `hasSession`.
 */

const KEYS = { access: "inserth:accessToken", refresh: "inserth:refreshToken" };
const REMEMBER_KEY = "inserth:rememberMe";

export const TokenStore = {
  getAccess: () => localStorage.getItem(KEYS.access),
  getRefresh: () => localStorage.getItem(KEYS.refresh),
  setAccess: (t: string) => localStorage.setItem(KEYS.access, t),
  setRefresh: (t: string) => localStorage.setItem(KEYS.refresh, t),
  setTokens: (a: string, r: string) => {
    TokenStore.setAccess(a);
    TokenStore.setRefresh(r);
  },
  clearTokens: () => {
    localStorage.removeItem(KEYS.access);
    localStorage.removeItem(KEYS.refresh);
  },
  isLoggedIn: () => !!TokenStore.getAccess(),
  // Persistência de sessão — "Lembrar de mim"
  setRememberMe: (val: boolean) =>
    val ? localStorage.setItem(REMEMBER_KEY, "1") : localStorage.removeItem(REMEMBER_KEY),
  isRemembered: () => localStorage.getItem(REMEMBER_KEY) === "1",
  hasSession: () => !!(localStorage.getItem(KEYS.access) || localStorage.getItem(KEYS.refresh)),
};
