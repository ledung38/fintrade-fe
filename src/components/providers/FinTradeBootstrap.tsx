"use client";

import { useEffect } from "react";
import { centrifugoClient } from "@/services/realtime/centrifugo-client";
import useBoundStore from "@/stores";

export function FinTradeBootstrap() {
  const hydrateSession = useBoundStore((s) => s.hydrateSession);
  const setRealtimeState = useBoundStore((s) => s.setRealtimeState);
  const userDetail = useBoundStore((s) => s.userDetail);
  const isHydrated = useBoundStore((s) => s.isHydrated);

  useEffect(() => {
    hydrateSession();
    return centrifugoClient.onStateChange((state) => {
      setRealtimeState(state);
    });
  }, [hydrateSession, setRealtimeState]);

  useEffect(() => {
    if (!isHydrated) return;
    if (userDetail?.id) {
      centrifugoClient.connect(userDetail.id);
    }
  }, [isHydrated, userDetail?.id]);

  return null;
}
