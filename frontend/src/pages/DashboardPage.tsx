import { NavLink } from "react-router-dom";

export function DashboardPage(): JSX.Element {
  return (
    <div className="min-h-full flex flex-col items-center px-4 sm:px-6">
      <h1 className="pt-6 md:pt-12 text-3xl md:text-5xl font-bold text-center">Transcendence</h1>

      <p className="mt-3 text-lg text-tavern-gold-light text-center">
        <span className="text-tavern-cream font-semibold">Play beyond the </span>
        <span className="text-tavern-gold font-semibold">Blindspot</span>
      </p>

      <div className="flex items-center gap-4 mt-6">
          <NavLink to="/game">
            <button
              className="w-full max-w-md p-6 bg-tavern-ink/40 hover:bg-tavern-ink/70 rounded-lg shadow-md cursor-pointer text-left"
            >
              <div className="text-xl font-semibold">Solo mode</div>
              <div className="text-sm text-tavern-gold-light mt-1">Train against our AI</div>
            </button>
          </NavLink>
      </div>
    </div>
  );
}