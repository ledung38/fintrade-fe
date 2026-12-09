import { z } from "zod";

const emptyToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

const optionalUrl = z.preprocess(emptyToUndefined, z.url().optional());

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  NEXT_PUBLIC_SITE_URL: optionalUrl.default("http://localhost:3038"),
  NEXT_PUBLIC_BASE_URL: optionalUrl.default("http://localhost:8000/api"),
  NEXT_PUBLIC_CENTRIFUGO_WS_URL: z
    .preprocess(emptyToUndefined, z.string().optional())
    .default("ws://localhost:8001/connection/websocket"),
  REVALIDATION_SECRET: z.preprocess(emptyToUndefined, z.string().optional()),
});

const parsedEnv = envSchema.safeParse({
  NODE_ENV: process.env.NODE_ENV,
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  NEXT_PUBLIC_BASE_URL: process.env.NEXT_PUBLIC_BASE_URL,
  NEXT_PUBLIC_CENTRIFUGO_WS_URL: process.env.NEXT_PUBLIC_CENTRIFUGO_WS_URL,
  REVALIDATION_SECRET: process.env.REVALIDATION_SECRET,
});

if (!parsedEnv.success) {
  console.error(
    "Invalid environment variables:",
    z.flattenError(parsedEnv.error).fieldErrors,
  );
  throw new Error("Invalid environment variables");
}

export const env = parsedEnv.data;
