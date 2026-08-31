import type { ButtonHTMLAttributes } from "react";
import cn from "../../lib/cn";

type AuthButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary";
};

export function AuthButton({
  variant = "primary",
  className = "",
  ...props
}: AuthButtonProps): JSX.Element {
  const base = "w-full rounded-md px-4 py-2 font-semibold transition disabled:opacity-60";
  const styles =
    variant === "primary"
      ? "border-2 border-tavern-gold bg-tavern-ink text-tavern-cream hover:bg-tavern-gold hover:text-tavern-black"
      : "bg-transparent text-tavern-gold";

  return <button className={cn(base, styles, className)} {...props} />;
}