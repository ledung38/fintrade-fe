import type { TUserDetail } from "@/types/user";

const TOKEN_STORAGE_KEY = "fintrade_access_token";
const USER_STORAGE_KEY = "fintrade_user_session";

let memoryAccessToken: string | null = null;

function safeSessionStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export const tokenStore = {
  getAccessToken: (): string | null => {
    if (memoryAccessToken) return memoryAccessToken;
    const storage = safeSessionStorage();
    const stored = storage?.getItem(TOKEN_STORAGE_KEY) ?? null;
    if (stored) {
      memoryAccessToken = stored;
    }
    return stored;
  },

  setAccessToken: (token: string | null): void => {
    memoryAccessToken = token;
    const storage = safeSessionStorage();
    if (!storage) return;
    if (token) {
      storage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      storage.removeItem(TOKEN_STORAGE_KEY);
    }
  },

  clearAccessToken: (): void => {
    memoryAccessToken = null;
    const storage = safeSessionStorage();
    storage?.removeItem(TOKEN_STORAGE_KEY);
    storage?.removeItem(USER_STORAGE_KEY);
  },

  getSavedUser: (): TUserDetail | null => {
    const storage = safeSessionStorage();
    const raw = storage?.getItem(USER_STORAGE_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as TUserDetail;
    } catch {
      return null;
    }
  },

  setSavedUser: (user: TUserDetail | null): void => {
    const storage = safeSessionStorage();
    if (!storage) return;
    if (user) {
      storage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
    } else {
      storage.removeItem(USER_STORAGE_KEY);
    }
  },
};
