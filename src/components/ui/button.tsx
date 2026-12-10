import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

const variants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-[background,box-shadow,transform,border-color] duration-150 active:scale-[0.985] disabled:pointer-events-none disabled:opacity-50 select-none",
  {
    variants: {
      variant: {
        primary: "bg-navy text-white shadow-soft hover:bg-navy-700",
        teal: "bg-teal text-white shadow-soft hover:bg-teal-700",
        outline: "border border-line bg-surface text-ink hover:border-navy/30 hover:bg-navy-50",
        ghost: "text-ink hover:bg-navy-50",
        danger: "bg-danger text-white hover:opacity-90",
        soft: "bg-teal-50 text-teal-700 hover:bg-teal-100",
        link: "text-teal-700 underline-offset-4 hover:underline px-0 h-auto",
      },
      size: { sm: "h-9 px-3", md: "h-11 px-4", lg: "h-12 px-6 text-[15px]", icon: "h-11 w-11" },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof variants> {
  asChild?: boolean;
  loading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild, loading, children, disabled, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp ref={ref} className={cn(variants({ variant, size }), className)} disabled={disabled || loading} {...props}>
        {asChild ? children : (<>{loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}{children}</>)}
      </Comp>
    );
  },
);
Button.displayName = "Button";
