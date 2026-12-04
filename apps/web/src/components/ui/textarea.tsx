import * as React from "react";
import { cn } from "@/lib/utils";

export type TextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement>;

const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, ...props }, ref) => {
    return (
      <textarea
        className={cn(
          "flex min-h-[80px] w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-950 shadow-[0_1px_1px_rgba(0,0,0,0.02)] transition-colors placeholder:text-zinc-400 hover:border-zinc-300 focus-visible:outline-none focus-visible:border-[#3B86FA] focus-visible:ring-2 focus-visible:ring-[#3B86FA]/20 disabled:cursor-not-allowed disabled:bg-zinc-50 disabled:opacity-60",
          className
        )}
        ref={ref}
        {...props}
      />
    );
  }
);
Textarea.displayName = "Textarea";

export { Textarea };
