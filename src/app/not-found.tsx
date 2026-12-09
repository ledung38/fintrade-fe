"use client";

import Link from "next/link";
import Lottie from "lottie-react";
import animationData from "@/lib/assets/lotties/404.json";
import { Button } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { Text } from "@/components/ui/Text";

export default function NotFound() {
  return (
    <Container className="flex min-h-screen flex-col items-center justify-center gap-4 text-center">
      <Lottie
        animationData={animationData}
        loop
        autoplay
        style={{ height: 320 }}
      />
      <Text size="large">Trang không tồn tại</Text>
      <Button variant="text" asChild>
        <Link href="/" className="text-primary">
          Quay lại trang chủ
        </Link>
      </Button>
    </Container>
  );
}
