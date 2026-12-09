import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { env } from "@/config/env";
import { TokenType } from "@/lib/enum/common";

export const dynamic = "force-dynamic";

const REFRESH_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
};

interface BackendRefreshResponse {
  accessToken?: string;
  access_token?: string;
  refreshToken?: string;
  refresh_token?: string;
  maxAge?: number;
}

/**
 * BFF Route Handler for refreshing sessions using an HttpOnly refresh token cookie.
 *
 * Adapt the upstream URL (`/auth/refresh`) and response field mapping
 * to match your project's backend auth contract.
 */
export async function POST() {
  const cookieStore = await cookies();
  const refreshToken = cookieStore.get(TokenType.REFRESH_TOKEN)?.value;

  if (!refreshToken) {
    return NextResponse.json(
      { message: "Missing refresh token" },
      { status: 401 },
    );
  }

  try {
    const upstreamUrl = `${env.NEXT_PUBLIC_BASE_URL.replace(/\/+$/, "")}/auth/refresh`;
    const upstreamRes = await fetch(upstreamUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({ refreshToken }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });

    if (!upstreamRes.ok) {
      const response = NextResponse.json(
        { message: "Session expired" },
        { status: 401 },
      );
      response.cookies.delete(TokenType.REFRESH_TOKEN);
      return response;
    }

    const data = (await upstreamRes
      .json()
      .catch(() => ({}))) as BackendRefreshResponse;
    const nextAccessToken = data.accessToken ?? data.access_token ?? null;
    const nextRefreshToken = data.refreshToken ?? data.refresh_token ?? null;

    const response = NextResponse.json({
      accessToken: nextAccessToken,
    });

    if (nextRefreshToken) {
      response.cookies.set(TokenType.REFRESH_TOKEN, nextRefreshToken, {
        ...REFRESH_COOKIE_OPTIONS,
        ...(data.maxAge ? { maxAge: data.maxAge } : {}),
      });
    }

    return response;
  } catch (error) {
    console.error("Refresh token upstream request failed:", error);
    return NextResponse.json(
      { message: "Unable to refresh session" },
      { status: 502 },
    );
  }
}
