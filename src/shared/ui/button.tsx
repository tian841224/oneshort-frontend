import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';

// 取自 shadcn/ui Button，使用站內色票並保留原生按鈕語意。
export const buttonVariants = cva(
  'inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-4 text-md font-bold disabled:pointer-events-none disabled:bg-secondary disabled:text-body [&_svg]:size-5',
  {
    variants: {
      variant: {
        default: 'bg-primary text-on-primary hover:underline',
        secondary: 'bg-secondary text-body hover:text-title',
        ghost: 'text-body hover:bg-secondary hover:text-title',
      },
    },
    defaultVariants: { variant: 'default' },
  },
);

type ButtonProps = ComponentProps<'button'> & VariantProps<typeof buttonVariants>;

export function Button({ className, variant, type = 'button', ...props }: ButtonProps) {
  return (
    <button
      type={type}
      data-slot="button"
      className={buttonVariants({ variant, className })}
      {...props}
    />
  );
}
