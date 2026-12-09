"use client";

import type { NavigateOptions } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { useRouter } from "next/navigation";
import { useTopLoader } from "nextjs-toploader";

type TRouter = {
  push: (href: string, options?: NavigateOptions) => void;
  pushWithoutAnimation: (url: string, options?: NavigateOptions) => void;
  pushToNewTab: (url: string) => void;
  back: () => void;
  replace: (href: string, options?: NavigateOptions) => void;
};

export const useAppRouter = (): TRouter => {
  const router = useRouter();
  const loader = useTopLoader();

  return {
    push: (href, options) => {
      loader.start();
      router.push(href, options);
    },
    pushWithoutAnimation: (url, options) => {
      router.push(url, options);
    },
    pushToNewTab: (url) => {
      window.open(url, "_blank", "noopener,noreferrer");
    },
    back: () => {
      router.back();
    },
    replace: (href, options) => {
      router.replace(href, options);
    },
  };
};
