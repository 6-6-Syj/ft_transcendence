import React from "react";

// Shared "tavern" surface (gradient only, font is applied via the font-tavern
// class). Each caller keeps its own boxShadow since it varies slightly from
// one overlay to another.
export const TAVERN_SURFACE = {
  background: "linear-gradient(#6f4d27, #4a3117)",
} as const;

// Main button styled like an engraved wooden plaque.
export function TavernButton({
  children,
  className,
  style,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement>): JSX.Element {
  return (
    <button
      {...rest}
      className={`cursor-pointer rounded-md border border-tavern-edge text-tavern-cream font-tavern font-semibold transition-all hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed ${className ?? ""}`}
      style={{
        ...TAVERN_SURFACE,
        boxShadow:
          "inset 0 1px 0 rgba(255,220,150,0.25), 0 2px 6px rgba(0,0,0,0.4)",
        ...style,
      }}
    >
      {children}
    </button>
  );
}

// Small round (pill) button for the in-game HUD. `variant` sets the colors,
type PillVariant = "neutral" | "danger" | "active" | "success";
type PillSize = "md" | "sm";

const PILL_VARIANT: Record<PillVariant, string> = {
  neutral: "bg-black/65 text-white/80 border-white/30",
  danger: "bg-[#7f1d1d]/80 text-white border-[#ef4444]/50",
  active: "bg-[#3b82f6]/80 text-white border-[#3b82f6]",
  success: "bg-[#15803d]/80 text-white border-[#4ade80]/40",
};

const PILL_SIZE: Record<PillSize, string> = {
  md: "px-[clamp(8px,2.2vmin,20px)] py-[clamp(4px,1vmin,8px)]",
  sm: "px-[clamp(8px,2vmin,16px)] py-[clamp(4px,1vmin,8px)]",
};

export function PillButton({
  variant = "neutral",
  size = "md",
  className,
  style,
  children,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: PillVariant;
  size?: PillSize;
}): JSX.Element {
  return (
    <button
      {...rest}
      className={`rounded-full ${PILL_SIZE[size]} text-[clamp(10px,2.5vmin,13px)] tracking-wider font-ui cursor-pointer border disabled:opacity-50 disabled:cursor-not-allowed ${PILL_VARIANT[variant]} ${className ?? ""}`}
      style={style}
    >
      {children}
    </button>
  );
}

// Centered parchment panel, used by all overlay banners.
export function ParchmentPanel({
  children,
  dark = false,
  outerClassName = "",
  innerClassName = "",
}: {
  children: React.ReactNode;
  dark?: boolean;
  outerClassName?: string;
  innerClassName?: string;
}): JSX.Element {
  return (
    <div
      className={`absolute inset-0 overflow-y-auto ${outerClassName}`}
      style={{
        background:
          "radial-gradient(ellipse at center, rgba(10,6,2,0.82) 0%, rgba(0,0,0,0.93) 100%)",
      }}
    >
      {/* min-h-full: centers the panel when it fits, lets it scroll (no top clip) when taller.
          Extra bottom padding on mobile gives room to scroll the last option into view. */}
      <div className="min-h-full flex items-center justify-center p-3 pb-28 sm:pb-3">
        <div
          className={`flex flex-col items-center rounded-xl border-4 border-tavern-ink font-tavern animate-[cm-rise_0.5s_cubic-bezier(0.22,1,0.36,1)_both] ${innerClassName}`}
          style={{
            background: dark
              ? "radial-gradient(120% 120% at 50% 0%, #2e2016 0%, #1a1208 100%)"
              : "radial-gradient(120% 120% at 50% 0%, #efe3c4 0%, #e2d0a4 55%, #c9b27c 100%)",
            boxShadow: dark
              ? "inset 0 0 30px rgba(0,0,0,0.5), 0 0 80px rgba(100,70,20,0.2), 0 20px 60px rgba(0,0,0,0.8)"
              : "inset 0 0 30px rgba(90,60,20,0.4), 0 0 80px rgba(180,120,40,0.25), 0 20px 60px rgba(0,0,0,0.7)",
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}

// Small inline tag shown next to a player's name while they are disconnected.
export function OfflineTag({ secsLeft }: { secsLeft: number | null }): JSX.Element {
  return (
    <span
      className="flex items-center gap-1 text-[12px] text-amber-400/90 whitespace-nowrap font-roboto"
      title="Opponent disconnected"
    >
      <span className="inline-block w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
      disconnected{secsLeft != null ? ` · ${secsLeft}s` : ""}
    </span>
  );
}
