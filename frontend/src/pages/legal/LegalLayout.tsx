import React, { useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { NavBar } from "../../components/NavBar";
import { useAuth } from "../../context/AuthContext";

// Shared frame + typographic helpers for the legal pages (/privacy, /terms).
// Kept in sync by hand with docs/legal/*.md, which stay the canonical source.
export function LegalLayout({
  title,
  updated,
  children,
}: {
  title: string;
  updated: string;
  children: React.ReactNode;
}): JSX.Element {
  const { authed, user, logout } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, []);

  const handleLogout = async () => {
    try {
      await logout();
    } finally {
      navigate("/", { replace: true });
    }
  };
  return (
    <div className="flex flex-1 flex-col text-tavern-gold-light">

      {authed ? (
        <NavBar
          username={user?.username ?? null}
          userId={user?.id ?? null}
          onLogout={handleLogout}
        />
      ) : (
        <nav className="bg-tavern-bg text-tavern-gold border-b border-tavern-divider px-4 sm:px-6 lg:px-10 py-3 shadow-md z-50 relative">
          <div className="flex items-center justify-between w-full">
            <Link to="/" className="flex items-center gap-5 group">
              <div className="w-10 h-10 flex-shrink-0 bg-tavern-gold rounded-xl shadow-[0_0_14px_rgba(201,168,76,0.55)]"></div>
              <div className="flex flex-col leading-none">
                <span className="text-tavern-cream font-bold tracking-[0.10em] text-2xl">BLINDSPOT</span>
                <span className="text-tavern-gold font-semibold tracking-[0.20em] text-s mt-1">
                  BEYOND THE BOARD
                </span>
              </div>
            </Link>
            <Link
              to="/login"
              className="px-6 py-2 rounded-xl border-2 border-tavern-gold bg-tavern-ink text-tavern-gold text-base font-semibold tracking-wide transition-all duration-200 hover:bg-tavern-gold hover:text-tavern-black"
            >
              Log in
            </Link>
          </div>
        </nav>
      )}

      <main className="flex-1 px-4 py-10 sm:px-8">
        <article className="mx-auto w-full max-w-3xl">
          <h1 className="text-3xl font-bold text-tavern-cream sm:text-4xl">{title}</h1>
          <p className="mt-2 text-sm text-tavern-gold-light/70">Last updated: {updated}</p>

          <div className="mt-8 space-y-4 text-base leading-relaxed text-tavern-cream/80">
            {children}
          </div>

          <div className="mt-12">
            <Link to="/" className="text-tavern-gold hover:underline">
              ← Back to Blindspot
            </Link>
          </div>
        </article>
      </main>
    </div>
  );
}

export function H2({ children }: { children: React.ReactNode }): JSX.Element {
  return <h2 className="pt-6 text-xl font-semibold text-tavern-cream">{children}</h2>;
}

export function P({ children }: { children: React.ReactNode }): JSX.Element {
  return <p>{children}</p>;
}

export function UL({ children }: { children: React.ReactNode }): JSX.Element {
  return <ul className="list-disc space-y-1 pl-6 marker:text-tavern-gold">{children}</ul>;
}

export function Strong({ children }: { children: React.ReactNode }): JSX.Element {
  return <strong className="font-semibold text-tavern-cream">{children}</strong>;
}

export const CONTACT_EMAIL = "beyondtheboard@team42.fr";

export function Mail(): JSX.Element {
  return (
    <a
      href={`mailto:${CONTACT_EMAIL}`}
      className="text-tavern-gold underline underline-offset-2 hover:text-tavern-cream"
    >
      {CONTACT_EMAIL}
    </a>
  );
}

export function Code({ children }: { children: React.ReactNode }): JSX.Element {
  return (
    <code className="rounded bg-tavern-ink/60 px-1.5 py-0.5 font-mono text-sm text-tavern-gold">
      {children}
    </code>
  );
}
