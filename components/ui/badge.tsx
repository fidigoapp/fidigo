import type { ComponentProps } from "react";
import { cn } from "cn";

const badgeVariants = {
  default: "bg-primary-container text-primary",
  success: "bg-success/10 text-success",
  warning: "bg-warning/10 text-warning",
  error: "bg-error/10 text-error",
  outline: "border border-border bg-card text-secondary-text",
} as const;

type BadgeVariant = keyof typeof badgeVariants;
type BadgeProps = ComponentProps<"span"> & { variant?: BadgeVariant };

function Badge({ className, variant = "default", ...props }: BadgeProps) {
  return (
    <span
      data-slot="badge"
      className={cn(
        "inline-flex w-fit items-center gap-1 rounded-full px-2 py-1 text-xs leading-none font-medium",
        badgeVariants[variant],
        className,
      )}
      {...props}
    />
  );
}

export { Badge, badgeVariants };
export type { BadgeProps, BadgeVariant };
