import React from 'react';
import { LucideIcon } from 'lucide-react';

interface StatCardProps {
  title: string;
  value: string;
  subtitle?: string;
  icon: LucideIcon;
  color?: 'emerald' | 'blue' | 'purple' | 'amber' | 'primary' | 'rose';
}

export const StatCard: React.FC<StatCardProps> = ({
  title,
  value,
  subtitle,
  icon: Icon,
  color = 'primary',
}) => {
  const iconTone = {
    primary: 'text-slate-500 bg-slate-100/80 dark:text-slate-400 dark:bg-slate-800/80',
    blue: 'text-blue-600 bg-blue-50/80 dark:text-blue-400 dark:bg-blue-950/50',
    emerald: 'text-emerald-600 bg-emerald-50/80 dark:text-emerald-400 dark:bg-emerald-950/50',
    purple: 'text-slate-600 bg-slate-100/80 dark:text-slate-300 dark:bg-slate-800/80',
    amber: 'text-amber-600 bg-amber-50/80 dark:text-amber-400 dark:bg-amber-950/50',
    rose: 'text-rose-600 bg-rose-50/80 dark:text-rose-400 dark:bg-rose-950/50',
  };

  return (
    <div className="p-3.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex items-start justify-between gap-3 transition-colors hover:border-slate-300 dark:hover:border-slate-700">
      <div className="min-w-0 flex-1 space-y-1">
        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium truncate">
          {title}
        </div>
        <div className="text-lg font-semibold text-slate-900 dark:text-white tracking-tight tabular-nums truncate">
          {value}
        </div>
        {subtitle && (
          <div className="text-[11px] text-slate-400 dark:text-slate-500 font-normal truncate">
            {subtitle}
          </div>
        )}
      </div>

      <div className={`p-2 rounded-md shrink-0 ${iconTone[color] || iconTone.primary}`}>
        <Icon className="w-4 h-4" />
      </div>
    </div>
  );
};
