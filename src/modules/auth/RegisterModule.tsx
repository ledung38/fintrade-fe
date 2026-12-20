"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Activity, Lock, Mail, Phone, User, UserPlus } from "lucide-react";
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

const registerSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, "Họ và tên phải có ít nhất 2 ký tự")
      .max(100, "Họ và tên tối đa 100 ký tự"),
    username: z
      .string()
      .trim()
      .min(3, "Tên đăng nhập phải có ít nhất 3 ký tự")
      .max(50, "Tên đăng nhập tối đa 50 ký tự")
      .regex(
        /^[a-zA-Z0-9_.-]+$/,
        "Tên đăng nhập chỉ gồm chữ, số, dấu chấm, gạch dưới hoặc gạch ngang",
      ),
    email: z
      .string()
      .trim()
      .refine(
        (val) => val === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val),
        "Email không hợp lệ",
      ),
    phoneNumber: z
      .string()
      .trim()
      .max(20, "Số điện thoại tối đa 20 ký tự"),
    password: z
      .string()
      .min(6, "Mật khẩu phải có ít nhất 6 ký tự")
      .max(100, "Mật khẩu tối đa 100 ký tự"),
    confirmPassword: z.string().min(1, "Vui lòng xác nhận mật khẩu"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Mật khẩu xác nhận không khớp",
    path: ["confirmPassword"],
  });

type RegisterFormValues = z.infer<typeof registerSchema>;

export function RegisterModule() {
  const router = useRouter();
  const setSession = useBoundStore((s) => s.setSession);
  const [submitting, setSubmitting] = useState(false);

  const form = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      fullName: "",
      username: "",
      email: "",
      phoneNumber: "",
      password: "",
      confirmPassword: "",
    },
  });

  const onSubmit = async (values: RegisterFormValues) => {
    setSubmitting(true);
    try {
      const payload = {
        fullName: values.fullName.trim(),
        username: values.username.trim(),
        password: values.password,
        ...(values.email.trim() ? { email: values.email.trim() } : {}),
        ...(values.phoneNumber.trim()
          ? { phoneNumber: values.phoneNumber.trim() }
          : {}),
      };

      const res = await authApi.register(payload);
      const user = {
        id: res.payload.sub,
        username: res.payload.username,
      };
      setSession(res.token, user);
      centrifugoClient.connect(user.id);
      toast.success(`Đăng ký thành công! Chào mừng ${user.username}`);
      router.push(Routes.TRADE);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Đăng ký thất bại. Vui lòng kiểm tra thông tin và thử lại.";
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
            Tạo tài khoản FinTrade
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Đăng ký tài khoản mới để giao dịch Paper-Trading & vận hành Bot
          </p>
        </div>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-2">
            <FormField
              control={form.control}
              name="fullName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Họ và tên</FormLabel>
                  <FormControl>
                    <Input
                      placeholder="Nguyen Van A"
                      autoComplete="name"
                      containerClassName="text-foreground"
                      className="rounded-lg py-2.5 text-foreground"
                      prefix={
                        <UserPlus className="h-4 w-4 text-muted-foreground" />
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
              name="username"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Username</FormLabel>
                  <FormControl>
                    <Input
                      placeholder="trader01"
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
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Email (tuỳ chọn)</FormLabel>
                  <FormControl>
                    <Input
                      type="email"
                      placeholder="trader01@example.com"
                      autoComplete="email"
                      containerClassName="text-foreground"
                      className="rounded-lg py-2.5 text-foreground"
                      prefix={
                        <Mail className="h-4 w-4 text-muted-foreground" />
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
              name="phoneNumber"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Số điện thoại (tuỳ chọn)</FormLabel>
                  <FormControl>
                    <Input
                      type="tel"
                      placeholder="+84328111597"
                      autoComplete="tel"
                      containerClassName="text-foreground"
                      className="rounded-lg py-2.5 text-foreground"
                      prefix={
                        <Phone className="h-4 w-4 text-muted-foreground" />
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
                  <FormLabel>Mật khẩu</FormLabel>
                  <FormControl>
                    <Input
                      type="password"
                      placeholder="••••••••"
                      autoComplete="new-password"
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

            <FormField
              control={form.control}
              name="confirmPassword"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Xác nhận mật khẩu</FormLabel>
                  <FormControl>
                    <Input
                      type="password"
                      placeholder="••••••••"
                      autoComplete="new-password"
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
                Đăng ký
              </Button>
            </div>
          </form>
        </Form>

        <p className="mt-5 text-center text-sm text-muted-foreground">
          Đã có tài khoản?{" "}
          <Link
            href={Routes.LOGIN}
            className="font-medium text-primary hover:underline"
          >
            Đăng nhập
          </Link>
        </p>
      </div>
    </div>
  );
}
