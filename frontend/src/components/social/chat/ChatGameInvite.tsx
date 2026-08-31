import type { GameInvitation } from "../social.types";

type ChatGameInviteProps = {
  invitation: GameInvitation | null;
  gameActionPending: boolean;
  onAccept: () => void;
  onDecline: () => void;
};

export function ChatGameInvite({ invitation, gameActionPending, onAccept, onDecline }: ChatGameInviteProps) {
  if (!invitation) return null;

  const timeControl =
    typeof invitation.initialTimeSecs === "number"
      ? `${Math.floor(invitation.initialTimeSecs / 60)}+${Math.round((invitation.incrementMs ?? 0) / 1000)}`
      : null;

  return (
    <div className="mt-4 rounded-lg border border-tavern-success/40 bg-tavern-success/10 p-3">
      <p className="text-sm text-tavern-success-light">
        <span className="font-semibold">{invitation.fromUsername}</span> invites you to a game
        {timeControl ? ` (${timeControl})` : ""}.
      </p>
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          disabled={gameActionPending}
          onClick={onAccept}
          className="rounded-md bg-tavern-success px-3 py-1.5 text-sm font-medium text-tavern-cream hover:brightness-110 disabled:cursor-not-allowed disabled:bg-tavern-success/40"
        >
          {gameActionPending ? "Connecting..." : "Accept"}
        </button>
        <button
          type="button"
          disabled={gameActionPending}
          onClick={onDecline}
          className="rounded-md bg-tavern-danger px-3 py-1.5 text-sm font-medium text-tavern-cream hover:bg-tavern-danger-light disabled:cursor-not-allowed disabled:bg-tavern-danger/40"
        >
          Decline
        </button>
      </div>
    </div>
  );
}