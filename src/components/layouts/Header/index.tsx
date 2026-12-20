"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Activity, LogIn, LogOut, Menu, User, UserPlus, X } from "lucide-react";
import { ModeToggle } from "@/components/common/ModeToggle";
import { MENU_ITEMS } from "@/components/layouts/constants";
import { NavLink } from "@/components/layouts/Header/NavLink";
import { Button } from "@/components/ui/Button";
import { siteConfig } from "@/config/site";
import useDidUpdateEffect from "@/hooks/useDidUpdateEffect";
import { Routes } from "@/lib/enum/routes";
import { cn } from "@/lib/utils";
import useBoundStore from "@/stores";
import type { RealtimeConnectionState } from "@/types/trading";

const WS_BADGE_MAP: Record<
  RealtimeConnectionState,
  { label: string; dotClass: string; badgeClass: string }
> = {
  connected: {
    label: "WS Live",
    dotClass: "bg-emerald-500",
    badgeClass: "border-emerald-500/30 bg-emerald-500/10 text-emerald-500",
  },
  connecting: {
    label: "Connecting",
    dotClass: "bg-amber-500 animate-pulse",
    badgeClass: "border-amber-500/30 bg-amber-500/10 text-amber-500",
  },
  disconnected: {
    label: "WS Offline",
    dotClass: "bg-muted-foreground/60",
    badgeClass: "border-border bg-muted/50 text-muted-foreground",
  },
};

export const Header = () => {
  const pathname = usePathname();
  const router = useRouter();
  const userDetail = useBoundStore((s) => s.userDetail);
  const isAuthenticated = useBoundStore((s) => s.isAuthenticated);
  const realtimeState = useBoundStore((s) => s.realtimeState);
  const logout = useBoundStore((s) => s.logout);

  const [active, setActive] = useState(() => {
    const firstSegment = `/${pathname.split("/")[1]}`;
    return firstSegment === "/" ? Routes.HOME : firstSegment;
  });
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const toggleMobileMenu = useCallback(() => {
    setIsMobileMenuOpen((prev) => !prev);
  }, []);

  useDidUpdateEffect(() => {
    const firstSegment = `/${pathname.split("/")[1]}`;
    setActive(firstSegment === "/" ? Routes.HOME : firstSegment);
  }, [pathname]);

  useEffect(() => {
    document.body.style.overflow = isMobileMenuOpen ? "hidden" : "unset";
    return () => {
      document.body.style.overflow = "unset";
    };
  }, [isMobileMenuOpen]);

  const handleLogout = () => {
    logout();
    setIsMobileMenuOpen(false);
    router.push(Routes.LOGIN);
  };

  const wsBadge = WS_BADGE_MAP[realtimeState];

  return (
    <>
      <header className="fixed top-0 left-0 right-0 z-50 border-b border-border/70 bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-[1600px] items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <Link
              href={Routes.HOME}
              aria-label={siteConfig.name}
              className="flex items-center gap-2 text-base font-bold tracking-tight text-foreground"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <Activity className="h-4 w-4" />
              </span>
              <span>{siteConfig.name}</span>
              <span className="rounded border border-primary/30 bg-primary/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-primary">
                Paper
              </span>
            </Link>

            <nav className="hidden items-center gap-5 md:flex">
              {MENU_ITEMS.map((item) => (
                <NavLink
                  key={item.key}
                  href={item.key}
                  isActive={active === item.key}
                  isTextBlack
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            <div
              className={cn(
                "hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium sm:inline-flex",
                wsBadge.badgeClass,
              )}
              title="Centrifugo WebSocket status"
            >
              <span className={cn("h-1.5 w-1.5 rounded-full", wsBadge.dotClass)} />
              <span>{wsBadge.label}</span>
            </div>

            <ModeToggle />

            {isAuthenticated && userDetail ? (
              <div className="hidden items-center gap-2 sm:flex">
                <div className="flex items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1 text-xs font-medium text-foreground">
                  <User className="h-3.5 w-3.5 text-muted-foreground" />
                  <span>{userDetail.username}</span>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  color="default"
                  size="sm"
                  onClick={handleLogout}
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Logout</span>
                </Button>
              </div>
            ) : (
              <div className="hidden items-center gap-2 sm:flex">
                <Link href={Routes.REGISTER}>
                  <Button variant="outline" color="default" size="sm">
                    <UserPlus className="h-3.5 w-3.5" />
                    <span>Sign Up</span>
                  </Button>
                </Link>
                <Link href={Routes.LOGIN}>
                  <Button variant="container" color="primary" size="sm">
                    <LogIn className="h-3.5 w-3.5" />
                    <span>Sign In</span>
                  </Button>
                </Link>
              </div>
            )}

            <button
              type="button"
              aria-label="Toggle navigation menu"
              onClick={toggleMobileMenu}
              className="inline-flex items-center justify-center rounded-lg p-2 text-foreground transition-colors hover:bg-accent md:hidden"
            >
              {isMobileMenuOpen ? (
                <X className="h-5 w-5" />
              ) : (
                <Menu className="h-5 w-5" />
              )}
            </button>
          </div>
        </div>

        {isMobileMenuOpen && (
          <div className="border-t border-border bg-background md:hidden">
            <div className="space-y-1 px-4 py-3">
              {MENU_ITEMS.map((item) => (
                <Link
                  key={item.key}
                  href={item.key}
                  onClick={() => setIsMobileMenuOpen(false)}
                  className={cn(
                    "block rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                    active === item.key
                      ? "bg-primary/10 text-primary"
                      : "text-foreground hover:bg-accent",
                  )}
                >
                  {item.label}
                </Link>
              ))}
              <div className="border-t border-border pt-3">
                {isAuthenticated && userDetail ? (
                  <Button
                    type="button"
                    variant="outline"
                    color="error"
                    size="sm"
                    className="w-full"
                    onClick={handleLogout}
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Logout ({userDetail.username})</span>
                  </Button>
                ) : (
                  <div className="flex flex-col gap-2">
                    <Link
                      href={Routes.REGISTER}
                      onClick={() => setIsMobileMenuOpen(false)}
                    >
                      <Button
                        variant="outline"
                        color="default"
                        size="sm"
                        className="w-full"
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        <span>Sign Up</span>
                      </Button>
                    </Link>
                    <Link
                      href={Routes.LOGIN}
                      onClick={() => setIsMobileMenuOpen(false)}
                    >
                      <Button
                        variant="container"
                        color="primary"
                        size="sm"
                        className="w-full"
                      >
                        <LogIn className="h-3.5 w-3.5" />
                        <span>Sign In</span>
                      </Button>
                    </Link>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </header>

      <div className="h-14" />
    </>
  );
};
