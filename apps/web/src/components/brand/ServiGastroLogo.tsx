import * as React from "react";
import { cn } from "@/lib/utils";

interface ServiGastroLogoProps {
  variant?: "horizontal" | "stacked" | "mark";
  size?: "sm" | "md" | "lg";
  className?: string;
}

export function ServiGastroLogo({
  variant = "horizontal",
  size = "md",
  className,
}: ServiGastroLogoProps) {
  if (variant === "mark") {
    const dim = size === "sm" ? "h-6 w-6" : size === "lg" ? "h-10 w-10" : "h-8 w-8";
    return (
      <img
        src="/logo-mark.png"
        alt="ServiGastro"
        className={cn(dim, "object-contain shrink-0 select-none", className)}
      />
    );
  }

  if (variant === "stacked") {
    const height =
      size === "sm" ? "h-12" : size === "lg" ? "h-20" : "h-16";
    return (
      <img
        src="/logo-full.png"
        alt="ServiGastro"
        className={cn(height, "w-auto object-contain select-none", className)}
      />
    );
  }

  const iconDim = size === "sm" ? "h-6 w-6" : size === "lg" ? "h-9 w-9" : "h-7 w-7";
  const textDim =
    size === "sm" ? "text-sm" : size === "lg" ? "text-lg" : "text-[15px]";

  return (
    <span className={cn("inline-flex items-center gap-2 select-none", className)}>
      <img
        src="/logo-mark.png"
        alt="ServiGastro"
        className={cn(iconDim, "object-contain shrink-0")}
      />
      <span
        className={cn(
          textDim,
          "font-bold tracking-[-0.03em] leading-none"
        )}
      >
        <span className="text-zinc-950">Servi</span>
        <span className="text-[#3B86FA]">Gastro</span>
      </span>
    </span>
  );
}
