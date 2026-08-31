import type { PendingFriendRequest } from "../../../api/friends";

type PendingRequestsListProps = {
  pending: PendingFriendRequest[];
  onAccept: (requesterId: number) => void;
  onReject: (requesterId: number) => void;
  loading?: boolean;
};

export function PendingRequestsList({
  pending,
  onAccept,
  onReject,
  loading = false,
}: PendingRequestsListProps): JSX.Element {
  if (loading) {
    return <p className="text-tavern-gold-light">Loading pending...</p>;
  }

  if (pending.length === 0) {
    return <p className="text-tavern-gold-light mb-4">No pending request.</p>;
  }

  return (
    <ul className="flex flex-col gap-2 mb-4">
      {pending.map((req) => (
        <li
          key={req.requesterId}
          className="flex items-center justify-between bg-tavern-ink/40 rounded-lg px-4 py-3"
        >
          <div className="flex flex-col">
            <span>{req.username}</span>
            {req.status && (
              <span className="text-xs text-tavern-gold-light">{req.status}</span>
            )}
          </div>

          <button
            onClick={() => onAccept(req.requesterId)}
            className="px-3 py-1 rounded bg-tavern-success hover:bg-tavern-success-light text-tavern-cream"
          >
            Accept
          </button>

          <button
            onClick={() => onReject(req.requesterId)}
            className="px-3 py-1 rounded bg-tavern-danger hover:bg-tavern-danger-light text-tavern-cream"
          >
            Decline
          </button>
        </li>
      ))}
    </ul>
  );
}
