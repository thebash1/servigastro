import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B86FA]/35 focus-visible:ring-offset-1 disabled:pointer-events-none disabled:opacity-45 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 cursor-pointer select-none",
  {
    variants: {
      variant: {
        default:
          "bg-zinc-950 text-white shadow-[0_1px_2px_rgba(0,0,0,0.08)] hover:bg-zinc-800 active:bg-black",
        secondary:
          "bg-zinc-100 text-zinc-900 border border-zinc-200/80 hover:bg-zinc-200/70 active:bg-zinc-200",
        outline:
          "border border-zinc-200 bg-white text-zinc-700 shadow-[0_1px_1px_rgba(0,0,0,0.02)] hover:bg-zinc-50 hover:text-zinc-950 hover:border-zinc-300 active:bg-zinc-100",
        ghost:
          "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 active:bg-zinc-200/60",
        destructive:
          "bg-red-600 text-white shadow-[0_1px_2px_rgba(0,0,0,0.06)] hover:bg-red-700 active:bg-red-800 focus-visible:ring-red-600/30",
        accent:
          "bg-[#2563EB] text-white shadow-[0_1px_2px_rgba(37,99,235,0.2)] hover:bg-[#1D4ED8] active:bg-[#1E40AF] focus-visible:ring-[#3B86FA]/40",
      },
      size: {
        sm: "h-8 rounded-md px-2.5 text-xs",
        default: "h-9 px-3.5 py-2 text-sm",
        lg: "h-10 rounded-md px-5 text-sm",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";

export { Button, buttonVariants };
