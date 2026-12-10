import { cn } from "@/lib/utils/index";
import Link from "next/link";
import React from "react";

export const NavLink = ({
  className,
  isActive,
  isTextBlack,
  ...props
}: React.ComponentProps<typeof Link> & {
  isActive?: boolean;
  isTextBlack?: boolean;
}) => {
  return (
    <Link
      {...props}
      className={cn(
        "relative inline-flex items-center justify-center font-semibold text-muted-foreground transition-colors duration-300 pb-1 min-w-15",
        isTextBlack && "text-muted-foreground hover:text-foreground",
        // Underline animation - crisp institutional accent
        "after:absolute after:bottom-0 after:left-1/2 after:h-[2px] after:w-0 after:-translate-x-1/2 after:origin-center after:bg-secondary after:transition-all after:duration-300 after:ease-out rounded-sm",
        // Hover state - smooth expand from center
        "hover:after:w-full hover:after:left-1/2 hover:after:-translate-x-1/2 hover:text-secondary",
        // Active state
        isActive &&
          "text-secondary after:w-full after:left-1/2 after:-translate-x-1/2 after:bg-secondary",
        className,
      )}
    >
      {props.children}
    </Link>
  );
};
