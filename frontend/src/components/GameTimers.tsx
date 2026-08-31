import React from 'react';

const formatTime = (ms: number) => {
  const totalSeconds = Math.ceil(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
};

export const TimerChip: React.FC<{ time: number; active: boolean }> = ({
  time,
  active,
}) => {
  const low = time <= 10_000;

  return (
    <span
      className={`font-mono tabular-nums text-lg sm:text-xl px-3 py-1 rounded-md border transition-colors ${
        low
          ? 'text-tavern-danger-light border-tavern-danger/50 bg-tavern-danger/20'
          : active
            ? 'text-tavern-cream border-tavern-cream/50 bg-tavern-cream/15'
            : 'text-tavern-gold-light/70 border-tavern-gold-light/15 bg-tavern-gold-light/5'
      }`}
    >
      {formatTime(time)}
    </span>
  );
};
