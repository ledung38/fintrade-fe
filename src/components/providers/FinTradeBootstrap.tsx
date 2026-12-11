"use client";

import { useEffect } from "react";
import { loadStoredTimezone } from "@/lib/utils/datetime";
import { centrifugoClient } from "@/services/realtime/centrifugo-client";
import useBoundStore from "@/stores";

export function FinTradeBootstrap() {
  const hydrateSession = useBoundStore((s) => s.hydrateSession);
  const setRealtimeState = useBoundStore((s) => s.setRealtimeState);
  const setDisplayTimezone = useBoundStore((s) => s.setDisplayTimezone);
  const userDetail = useBoundStore((s) => s.userDetail);
  const isHydrated = useBoundStore((s) => s.isHydrated);

  useEffect(() => {
    hydrateSession();
    setDisplayTimezone(loadStoredTimezone());
    return centrifugoClient.onStateChange((state) => {
      setRealtimeState(state);
    });
  }, [hydrateSession, setDisplayTimezone, setRealtimeState]);

  useEffect(() => {
    if (!isHydrated) return;
    if (userDetail?.id) {
      centrifugoClient.connect(userDetail.id);
    }
  }, [isHydrated, userDetail?.id]);

  return null;
}
