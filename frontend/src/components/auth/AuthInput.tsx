import type { InputHTMLAttributes } from "react";
import cn from "../../lib/cn";

type AuthInputProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
};

export function AuthInput({
  label,
  id,
  name,
  className,
  ...props
}: AuthInputProps): JSX.Element {
  const inputId = id ?? name;

  return (
    <div>
      <label htmlFor={inputId} className="mb-1 block text-sm text-tavern-gold-light">
        {label}
      </label>
      <input
        id={inputId}
        name={name}
        className={cn(
          "w-full rounded-md border border-tavern-gold-light/30 bg-tavern-bg px-3 py-2 text-tavern-cream outline-none focus:border-tavern-gold",
          className
        )}
        {...props}
      />
    </div>
  );
}