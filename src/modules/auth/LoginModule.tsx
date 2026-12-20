"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Activity, KeyRound, Lock, User } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/Button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/Form";
import { Input } from "@/components/ui/Input";
import { Routes } from "@/lib/enum/routes";
import { authApi } from "@/services/fintrade";
import { centrifugoClient } from "@/services/realtime/centrifugo-client";
import useBoundStore from "@/stores";

const loginSchema = z.object({
  username: z.string().trim().min(1, "Vui lòng nhập tên đăng nhập"),
  password: z.string().min(1, "Vui lòng nhập mật khẩu"),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export function LoginModule() {
  const router = useRouter();
  const setSession = useBoundStore((s) => s.setSession);
  const [submitting, setSubmitting] = useState(false);

  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      username: "",
      password: "",
    },
  });

  const handleQuickFillSandbox = () => {
    form.setValue("username", "admin", { shouldValidate: true });
    form.setValue("password", "Admin@123", { shouldValidate: true });
  };

  const onSubmit = async (values: LoginFormValues) => {
    setSubmitting(true);
    try {
      const res = await authApi.login(values);
      const user = {
        id: res.payload.sub,
        username: res.payload.username,
      };
      setSession(res.token, user);
      centrifugoClient.connect(user.id);
      toast.success(`Đăng nhập thành công (${user.username})`);
      router.push(Routes.TRADE);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Đăng nhập thất bại. Vui lòng kiểm tra backend và thông tin tài khoản.";
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-8rem)] max-w-md flex-col justify-center px-4 py-10">
      <div className="rounded-2xl border border-border bg-card p-6 shadow-lg sm:p-8">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
            <Activity className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            FinTrade Terminal
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Đăng nhập tài khoản để giao dịch Paper-Trading & vận hành Bot
          </p>
        </div>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-2">
            <FormField
              control={form.control}
              name="username"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Username</FormLabel>
                  <FormControl>
                    <Input
                      placeholder="admin"
                      autoComplete="username"
                      containerClassName="text-foreground"
                      className="rounded-lg py-2.5 text-foreground"
                      prefix={
                        <User className="h-4 w-4 text-muted-foreground" />
                      }
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="password"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Password</FormLabel>
                  <FormControl>
                    <Input
                      type="password"
                      placeholder="••••••••"
                      autoComplete="current-password"
                      containerClassName="text-foreground"
                      className="rounded-lg py-2.5 text-foreground"
                      prefix={
                        <Lock className="h-4 w-4 text-muted-foreground" />
                      }
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="pt-2">
              <Button
                type="submit"
                color="primary"
                size="lg"
                loading={submitting}
                className="w-full"
              >
                Đăng nhập
              </Button>
            </div>
          </form>
        </Form>

        <div className="mt-6 flex items-center justify-between rounded-lg border border-border/80 bg-muted/40 px-3.5 py-2.5 text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            <KeyRound className="h-3.5 w-3.5 text-primary" />
            <span>
              Sandbox: <code className="font-mono text-foreground">admin</code>{" "}
              / <code className="font-mono text-foreground">Admin@123</code>
            </span>
          </div>
          <button
            type="button"
            onClick={handleQuickFillSandbox}
            className="font-medium text-primary hover:underline"
          >
            Điền nhanh
          </button>
        </div>

        <p className="mt-5 text-center text-sm text-muted-foreground">
          Chưa có tài khoản?{" "}
          <Link
            href={Routes.REGISTER}
            className="font-medium text-primary hover:underline"
          >
            Đăng ký ngay
          </Link>
        </p>
      </div>
    </div>
  );
}
