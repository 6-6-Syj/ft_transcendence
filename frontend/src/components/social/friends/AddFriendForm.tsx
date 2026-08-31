import React from "react";
import { type SearchedUser } from "../../../api/friends";

type AddFriendFormProps = {
  searchQuery: string;
  onSearchQueryChange: (val: string) => void;
  onSearchUsersByUsername: (e: React.FormEvent) => void;
  searchResults: SearchedUser[];
  onAddFriend: (userId: number) => void;
  disabled: boolean;
  searching: boolean;
};

export function AddFriendForm({
  searchQuery,
  onSearchQueryChange,
  onSearchUsersByUsername,
  searchResults,
  onAddFriend,
  disabled,
  searching,
}: AddFriendFormProps): JSX.Element {
  return (
    <div className="bg-tavern-black/30 p-4">

      {/* query to search by username */}
      <form onSubmit={onSearchUsersByUsername} className="flex gap-2">
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchQueryChange(e.target.value)}
          placeholder="Search by username..."
          disabled={disabled}
          className="flex-1 rounded-lg bg-tavern-ink/40 px-3 py-2 text-sm text-tavern-cream outline-none focus:ring-2 focus:ring-tavern-gold"
        />
        <button
          type="submit"
          disabled={disabled || searching || !searchQuery.trim()}
          className="rounded-lg bg-tavern-gold px-4 py-2 text-sm font-medium text-tavern-black hover:brightness-110 disabled:cursor-not-allowed disabled:bg-tavern-gold/40"
        >
          {searching ? "Searching..." : "Search"}
        </button>
      </form>

      {/* results */}
      {searchResults.length > 0 && (
        <div className="mt-3 flex flex-col gap-2 border-t border-tavern-divider/40 pt-3">
          <p className="text-xs font-semibold text-tavern-gold-light">Results :</p>
          {searchResults.map((user) => (
            <div
              key={user.id}
              className="flex items-center justify-between rounded bg-tavern-ink/40 px-3 py-2 text-sm"
            >
              <div className="flex items-center gap-2">

                <div className="relative flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-tavern-gold/20 text-[10px] font-bold text-tavern-gold-light">
                  {user.username.charAt(0).toUpperCase()}
                  <img
                    src={`/users/${user.id}/avatar`}
                    alt=""
                    className="absolute inset-0 h-full w-full rounded-full object-cover bg-tavern-gold/20"
                    onError={(e) => { e.currentTarget.style.display = 'none' }}
                  />
                </div>

                <span className="font-medium text-tavern-cream">{user.username}</span>
              </div>

              <button
                type="button"
                onClick={() => onAddFriend(user.id)}
                disabled={disabled}
                className="rounded bg-tavern-gold px-3 py-1 text-xs text-tavern-black hover:brightness-110 disabled:opacity-50"
              >
                Add
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}