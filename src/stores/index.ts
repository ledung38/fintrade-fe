import { create } from "zustand";
import { devtools } from "zustand/middleware";
import { createMarketSlice, type TMarketSlice } from "@/stores/market.store";
import { createUserSlice, type TUserSlice } from "@/stores/user.store";

type TBoundSlice = TUserSlice & TMarketSlice;

const useBoundStore = create<TBoundSlice>()(
  devtools((...a) => ({
    ...createUserSlice(...a),
    ...createMarketSlice(...a),
  })),
);

export default useBoundStore;
