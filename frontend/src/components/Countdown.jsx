import { useState, useEffect } from 'react';
import { AlertTriangle, Clock } from 'lucide-react';
import { cn, formatRelativeTime } from '../lib/utils';

export function Countdown({ secondsLeft, isOverdue, isEscalated, className = '' }) {
  const [timeLeft, setTimeLeft] = useState(secondsLeft);

  useEffect(() => {
    setTimeLeft(secondsLeft);
    if (secondsLeft === null || secondsLeft === undefined) return;

    const interval = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev === null || prev <= 0) return 0;
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [secondsLeft]);

  if (timeLeft === null || timeLeft === undefined) {
    return (
      <span className={cn('px-2 py-1 rounded-md text-xs font-medium', className)}>
        No deadline
      </span>
    );
  }

  const isCritical = timeLeft <= 0 || (isOverdue !== undefined ? isOverdue : timeLeft <= 0);
  const isWarning = !isCritical && isEscalated;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-mono font-medium',
        isCritical
          ? 'bg-danger-light text-danger border border-danger/30 animate-pulse'
          : isWarning
          ? 'bg-warning-light text-warning border border-warning/30'
          : 'bg-primary-light text-primary-dark border border-primary/20',
        className
      )}
    >
      {isCritical ? <AlertTriangle className="w-3 h-3 flex-shrink-0" /> : <Clock className="w-3 h-3 flex-shrink-0" />}
      {formatRelativeTime(timeLeft > 0 ? new Date(Date.now() + timeLeft * 1000).toISOString() : new Date().toISOString())}
    </span>
  );
}