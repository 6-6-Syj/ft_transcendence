const CHOICES = [
  { code: "Q", label: "♛ Queen"  },
  { code: "R", label: "♜ Rook"   },
  { code: "B", label: "♝ Bishop" },
  { code: "N", label: "♞ Knight" },
];

type Props = { isWhite: boolean; onChoose: (piece: string) => void };

export function PromotionOverlay({ isWhite, onChoose }: Props) {
  return (
    <div className="absolute inset-0 z-10 flex items-center justify-center gap-3 bg-tavern-black/75 backdrop-blur-sm">
      {CHOICES.map(({ code, label }) => (
        <button key={code} onClick={() => onChoose(isWhite ? code : code.toLowerCase())} className="py-[18px] px-6 text-xl cursor-pointer bg-tavern-ink/60 text-tavern-cream border border-tavern-gold-light/30 rounded-[10px]">
          {label}
        </button>
      ))}
    </div>
  );
}
