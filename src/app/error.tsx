"use client";

import { useTransition } from "react";
import Lottie from "lottie-react";
import animationData from "@/lib/assets/lotties/error.json";
import { Button } from "@/components/ui/Button";

export default function ErrorBoundary({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [isPending, startTransition] = useTransition();

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-4 text-center">
      <Lottie
        animationData={animationData}
        loop
        autoplay
        style={{ height: 320 }}
      />

      <h2 className="text-xl font-semibold">
        Có lỗi xảy ra, vui lòng thử lại!
      </h2>
      <Button
        variant="text"
        color="primary"
        disabled={isPending}
        onClick={() => {
          startTransition(() => {
            reset();
          });
        }}
      >
        Thử lại
      </Button>
    </div>
  );
}
