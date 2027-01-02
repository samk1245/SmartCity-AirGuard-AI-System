import React from 'react';

interface AQIBadgeProps {
  category: string;
  aqi?: number;
  size?: 'sm' | 'md' | 'lg';
  showNumber?: boolean;
}

export const getCategoryStyles = (category: string) => {
  switch (category?.toLowerCase()) {
    case 'good':
      return {
        bg: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40',
        dot: 'bg-emerald-500',
        label: 'Good (0-50)'
      };
    case 'satisfactory':
      return {
        bg: 'bg-lime-500/15 text-lime-700 dark:text-lime-300 border-lime-500/40',
        dot: 'bg-lime-500',
        label: 'Satisfactory (51-100)'
      };
    case 'moderate':
      return {
        bg: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/40',
        dot: 'bg-amber-500',
        label: 'Moderate (101-200)'
      };
    case 'poor':
      return {
        bg: 'bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/40',
        dot: 'bg-orange-500',
        label: 'Poor (201-300)'
      };
    case 'very poor':
      return {
        bg: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/40',
        dot: 'bg-rose-500',
        label: 'Very Poor (301-400)'
      };
    case 'severe':
      return {
        bg: 'bg-red-500/15 text-red-700 dark:text-red-300 border-red-600/50',
        dot: 'bg-red-600',
        label: 'Severe (401-500+)'
      };
    default:
      return {
        bg: 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/35',
        dot: 'bg-slate-400',
        label: 'Unknown'
      };
  }
};

export const AQIBadge: React.FC<AQIBadgeProps> = ({
  category,
  aqi,
  size = 'md',
  showNumber = true
}) => {
  const styles = getCategoryStyles(category);

  const sizeClasses = {
    sm: 'text-xs px-2 py-0.5 gap-1.5',
    md: 'text-sm px-2.5 py-1 gap-2',
    lg: 'text-base px-3.5 py-1.5 gap-2.5 font-semibold'
  }[size];

  return (
    <span
      className={`inline-flex items-center whitespace-nowrap shrink-0 rounded-full border font-medium backdrop-blur-md ${styles.bg} ${sizeClasses}`}
    >
      <span className={`w-2 h-2 rounded-full ${styles.dot}`} />
      <span>{category}</span>
      {showNumber && aqi !== undefined && (
        <span className="font-bold border-l pl-2 border-current/30">
          {Math.round(aqi)}
        </span>
      )}
    </span>
  );
};
