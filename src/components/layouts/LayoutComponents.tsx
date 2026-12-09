import React, { PropsWithChildren } from "react";
import Footer from "@/components/layouts/Footer";
import { Header } from "@/components/layouts/Header";
import { FinTradeBootstrap } from "@/components/providers/FinTradeBootstrap";

interface LayoutComponentsProps extends PropsWithChildren {
  fullWidth?: boolean;
  hideFooter?: boolean;
}

const LayoutComponents = ({
  children,
  fullWidth = false,
  hideFooter = false,
}: LayoutComponentsProps) => {
  return (
    <div className="relative flex min-h-screen flex-col bg-background text-foreground">
      <FinTradeBootstrap />
      <Header />
      <main
        className={
          fullWidth
            ? "flex-1 w-full"
            : "flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6"
        }
      >
        {children}
      </main>
      {!hideFooter && <Footer />}
    </div>
  );
};

export default LayoutComponents;
