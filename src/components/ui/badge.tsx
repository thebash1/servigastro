import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium leading-4 transition-colors focus:outline-none focus:ring-2 focus:ring-[#3B86FA]/25",
  {
    variants: {
      variant: {
        default: "border-[#2563EB]/20 bg-[#EFF6FF] text-[#1D4ED8]",
        secondary: "border-zinc-200/80 bg-zinc-100 text-zinc-700",
        outline: "border-zinc-200 bg-white text-zinc-600",
        success: "border-emerald-200/90 bg-emerald-50 text-emerald-800",
        warning: "border-amber-200/90 bg-amber-50 text-amber-800",
        destructive: "border-red-200/90 bg-red-50 text-red-700",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
