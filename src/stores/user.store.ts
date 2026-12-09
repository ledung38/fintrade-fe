import { StateCreator } from "zustand";
import { tokenStore } from "@/services/auth/token-store";
import { centrifugoClient } from "@/services/realtime/centrifugo-client";
import type { TUserDetail } from "@/types/user";

export type TUserSlice = {
  userDetail: TUserDetail | null;
  isAuthenticated: boolean;
  isHydrated: boolean;
  setUserDetail: (userDetail: TUserDetail | null) => void;
  setSession: (token: string, user: TUserDetail) => void;
  hydrateSession: () => void;
  logout: () => void;
  resetUserSlice: () => void;
};

const UserSliceInitialState = {
  userDetail: null as TUserDetail | null,
  isAuthenticated: false,
  isHydrated: false,
};

const createUserSlice: StateCreator<TUserSlice, [], [], TUserSlice> = (
  set,
) => ({
  ...UserSliceInitialState,

  setUserDetail: (userDetail) => {
    set(() => ({
      userDetail,
      isAuthenticated: Boolean(userDetail && tokenStore.getAccessToken()),
    }));
  },

  setSession: (token, user) => {
    tokenStore.setAccessToken(token);
    tokenStore.setSavedUser(user);
    set(() => ({
      userDetail: user,
      isAuthenticated: true,
      isHydrated: true,
    }));
  },

  hydrateSession: () => {
    const token = tokenStore.getAccessToken();
    const savedUser = tokenStore.getSavedUser();
    set(() => ({
      userDetail: token && savedUser ? savedUser : null,
      isAuthenticated: Boolean(token && savedUser),
      isHydrated: true,
    }));
  },

  logout: () => {
    tokenStore.clearAccessToken();
    centrifugoClient.disconnect();
    set(() => ({
      userDetail: null,
      isAuthenticated: false,
      isHydrated: true,
    }));
  },

  resetUserSlice: () => {
    tokenStore.clearAccessToken();
    set(() => ({
      ...UserSliceInitialState,
      isHydrated: true,
    }));
  },
});

export { createUserSlice };
