import { Link } from "react-router-dom";

// Global footer, rendered on every route (see App.tsx). Gives app-wide access to
// the Privacy Policy and Terms of Service pages.
export function Footer(): JSX.Element {
  return (
    <footer className="border-t border-tavern-divider/40 px-4 py-6 text-sm text-tavern-gold-light/70 sm:px-8">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-3 text-center sm:flex-row sm:justify-between sm:text-left">
        <span>
          © {new Date().getFullYear()} Blindspot — Beyond the Board · 42 student project
        </span>
        <nav className="flex items-center gap-6">
          <Link to="/privacy" className="transition hover:text-tavern-cream">
            Privacy Policy
          </Link>
          <Link to="/terms" className="transition hover:text-tavern-cream">
            Terms of Service
          </Link>
        </nav>
      </div>
    </footer>
  );
}
