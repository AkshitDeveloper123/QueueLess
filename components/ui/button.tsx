import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full font-semibold transition-all duration-200 disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98]',
  {
    variants: {
      variant: {
        primary: 'bg-tomato text-white shadow-[0_10px_24px_-12px_rgba(230,91,61,0.9)] hover:bg-tomato-dark',
        dark: 'bg-ink text-white hover:bg-ink-soft',
        secondary: 'bg-sage text-ink hover:bg-[#cfdfce]',
        outline: 'border border-line bg-surface/70 text-ink hover:border-ink/30 hover:bg-surface',
        ghost: 'text-ink-soft hover:bg-ink/5 hover:text-ink',
        danger: 'bg-red-50 text-red-700 hover:bg-red-100',
      },
      size: {
        sm: 'h-9 px-4 text-[13px]',
        md: 'h-11 px-5 text-sm',
        lg: 'h-13 px-7 text-[15px]',
        icon: 'h-11 w-11',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return <Comp ref={ref} className={cn(buttonVariants({ variant, size }), className)} {...props} />;
  },
);
Button.displayName = 'Button';

export { buttonVariants };
