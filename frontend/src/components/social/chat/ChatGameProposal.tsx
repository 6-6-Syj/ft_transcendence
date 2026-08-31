import { TIME_PRESETS } from "../../../hooks/useChat";

type ChatGameProposalProps = {
  presetIndex: number;
  setPresetIndex: (index: number) => void;
  customMinutes: number;
  setCustomMinutes: (minutes: number) => void;
  customIncrement: number;
  setCustomIncrement: (increment: number) => void;
  isInvitingSelectedFriend: boolean;
  gameActionPending: boolean;
  isTimeControlValid: boolean;
  hasPendingIncomingInvite: boolean;
  isBlocked: boolean;
  onGameButtonClick: () => void;
};

const MIN_CUSTOM_MINUTES = 1;
const MAX_CUSTOM_MINUTES = 60;
const MIN_CUSTOM_INCREMENT = 0;
const MAX_CUSTOM_INCREMENT = 60;

export function ChatGameProposal({
  presetIndex,
  setPresetIndex,
  customMinutes,
  setCustomMinutes,
  customIncrement,
  setCustomIncrement,
  isInvitingSelectedFriend,
  gameActionPending,
  isTimeControlValid,
  hasPendingIncomingInvite,
  isBlocked,
  onGameButtonClick,
}: ChatGameProposalProps) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-1.5">
        {TIME_PRESETS.map((preset, index) => (
          <button
            key={preset.label}
            type="button"
            onClick={() => setPresetIndex(index)}
            className={
              "rounded-md px-2.5 py-1 text-xs font-medium border " +
              (presetIndex === index
                ? "bg-tavern-gold text-tavern-black border-tavern-gold"
                : "bg-tavern-ink/40 text-tavern-gold-light border-tavern-divider/40 hover:bg-tavern-ink/70")
            }
          >
            {preset.label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setPresetIndex(-1)}
          className={
            "rounded-md px-2.5 py-1 text-xs font-medium border " +
            (presetIndex === -1
              ? "bg-tavern-gold text-tavern-black border-tavern-gold"
              : "bg-tavern-ink/40 text-tavern-gold-light border-tavern-divider/40 hover:bg-tavern-ink/70")
          }
        >
          Custom
        </button>
      </div>

      {presetIndex === -1 && (
        <div className="flex items-center gap-2 text-xs text-tavern-gold-light">
          <label className="flex items-center gap-1">
            <input
              type="number"
              min={MIN_CUSTOM_MINUTES}
              max={MAX_CUSTOM_MINUTES}
              step={1}
              value={customMinutes}
              onChange={(e) => setCustomMinutes(Number(e.target.value))}
              className="w-14 rounded-md bg-tavern-ink/40 border border-tavern-divider/40 px-2 py-1 text-tavern-cream"
            />
            min
          </label>
          <span>+</span>
          <label className="flex items-center gap-1">
            <input
              type="number"
              min={MIN_CUSTOM_INCREMENT}
              max={MAX_CUSTOM_INCREMENT}
              step={1}
              value={customIncrement}
              onChange={(e) => setCustomIncrement(Number(e.target.value))}
              className="w-14 rounded-md bg-tavern-ink/40 border border-tavern-divider/40 px-2 py-1 text-tavern-cream"
            />
            s / move
          </label>
        </div>
      )}

      <button
        type="button"
        disabled={
          isBlocked ||
          gameActionPending ||
          (!isInvitingSelectedFriend && (!isTimeControlValid || hasPendingIncomingInvite))
        }
        onClick={onGameButtonClick}
        className={
          "w-max rounded-md px-3 py-1.5 text-sm font-medium disabled:cursor-not-allowed " +
          (isInvitingSelectedFriend
            ? "bg-tavern-danger text-tavern-cream hover:bg-tavern-danger-light disabled:bg-tavern-danger/40"
            : "bg-tavern-gold text-tavern-black hover:brightness-110 disabled:bg-tavern-gold/40")
        }
      >
        {isBlocked
          ? "Blocked"
          : gameActionPending
            ? "Inviting..."
            : isInvitingSelectedFriend
              ? "Cancel invitation"
              : "Propose a match"}
      </button>
    </div>
  );
}
