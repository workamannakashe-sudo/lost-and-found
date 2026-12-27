import { cn } from '../lib/utils';

interface BrandMarkProps {
  variant?: 'light' | 'blue';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

/**
 * Clean Lost & Found wordmark with the signature stacked "O" link motif
 * inspired by the reference mobile design.
 */
export function BrandMark({
  variant = 'light',
  size = 'md',
  className,
}: BrandMarkProps) {
  const isLight = variant === 'light';
  const strokeColor = isLight ? '#ffffff' : '#5a87b4';
  const textColor = isLight ? 'text-white' : 'text-[#5a87b4]';

  const sizing =
    size === 'lg'
      ? { text: 'text-[28px] leading-[1.05]', oSize: 'h-[20px] w-[20px]', gap: 'gap-x-[1px]' }
      : size === 'sm'
      ? { text: 'text-[15px] leading-[1.05]', oSize: 'h-[11px] w-[11px]', gap: 'gap-x-[1px]' }
      : { text: 'text-[18px] leading-[1.04]', oSize: 'h-[13px] w-[13px]', gap: 'gap-x-[1px]' };

  return (
    <span
      className={cn(
        'inline-flex flex-col font-medium tracking-tight select-none',
        textColor,
        sizing.text,
        className
      )}
    >
      <span className={cn('inline-flex items-center', sizing.gap)}>
        <span>L</span>
        <svg
          viewBox="0 0 24 24"
          className={cn('inline-block shrink-0', sizing.oSize)}
          fill="none"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="9" stroke={strokeColor} strokeWidth="2.6" />
        </svg>
        <span className="ml-[1px]">st &amp;</span>
      </span>
      <span className={cn('inline-flex items-center', sizing.gap)}>
        <span>F</span>
        <svg
          viewBox="0 0 24 24"
          className={cn('inline-block shrink-0', sizing.oSize)}
          fill="none"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="9" stroke={strokeColor} strokeWidth="2.6" />
        </svg>
        <span className="ml-[1px]">und</span>
      </span>
    </span>
  );
}
