import type { ReactNode } from "react";

type AuthLayoutProps = {
  title: string;
  subtitle?: string;
  children: ReactNode;
};

export function AuthLayout({
	title,
	subtitle,
	children }: AuthLayoutProps): JSX.Element {
  return (
    <div className="flex flex-1 items-center justify-center px-4">

      <div className="w-full max-w-md rounded-xl bg-tavern-ink p-6 text-tavern-cream">

        <h1 className="text-3xl font-bold text-tavern-gold text-center">{title}</h1>

        {subtitle ? <p className="mt-2 text-m text-tavern-gold-light text-center">{subtitle}</p> : null}

        <div className="mt-6">{children}</div>

      </div>
    </div>
  );
}