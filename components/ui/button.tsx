import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "@radix-ui/react-slot";
import { type ButtonHTMLAttributes, forwardRef } from "react";
import { cn } from "@/lib/utils";

const buttonVariants = cva("inline-flex items-center justify-center gap-2 rounded-md text-sm font-semibold transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 disabled:pointer-events-none disabled:opacity-50", {
  variants: {
    variant: {
      default: "bg-brand-700 text-on-brand shadow-sm hover:bg-brand-800",
      secondary: "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-100",
      outline: "border border-border bg-transparent text-primary hover:bg-brand-50 dark:hover:bg-brand-950",
      ghost: "text-secondary hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800",
      destructive: "bg-danger-500 text-white hover:bg-danger-700",
      link: "text-link underline-offset-4 hover:underline hover:text-link-hover",
    },
    size: { default: "h-10 px-4", sm: "h-8 px-3 text-xs", lg: "h-11 px-5", icon: "h-10 w-10" },
  }, defaultVariants: { variant: "default", size: "default" },
});

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> { asChild?: boolean }
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(({ className, variant, size, asChild = false, ...props }, ref) => {
  const Comp = asChild ? Slot : "button";
  return <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />;
});
Button.displayName = "Button";
