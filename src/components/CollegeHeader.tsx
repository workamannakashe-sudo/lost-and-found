import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

/** Scroll distance (px) over which the college masthead collapses into the sticky bar. */
const COLLAPSE_DISTANCE = 120;

/**
 * Updates `--sipna-p` directly on the masthead and sticky header DOM nodes inside
 * requestAnimationFrame — zero React re-renders during scrolling for silky 60–120fps.
 * Only triggers a state update when the boolean `isScrolled` crosses the threshold.
 */
export function useScrollHeaderProgress() {
  const mastheadRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    let rafId = 0;
    let lastProgress = -1;
    let lastScrolled = false;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const applyProgress = (p: number) => {
      const value = String(p);
      mastheadRef.current?.style.setProperty('--sipna-p', value);
      headerRef.current?.style.setProperty('--sipna-p', value);
    };

    const update = () => {
      rafId = 0;
      const y = window.scrollY || document.documentElement.scrollTop || 0;
      const raw = prefersReducedMotion
        ? y > 40
          ? 1
          : 0
        : Math.min(1, Math.max(0, y / COLLAPSE_DISTANCE));
      const next = Math.round(raw * 1000) / 1000;

      if (next !== lastProgress) {
        lastProgress = next;
        applyProgress(next);
      }

      const scrolledNow = next > 0.52;
      if (scrolledNow !== lastScrolled) {
        lastScrolled = scrolledNow;
        setIsScrolled(scrolledNow);
      }
    };

    const onScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(update);
      }
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });

    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, []);

  return {
    mastheadRef,
    headerRef,
    isScrolled,
  };
}

interface CollegeMastheadProps {
  mastheadRef?: React.Ref<HTMLDivElement>;
  isScrolled?: boolean;
  className?: string;
}

/**
 * Full SIPNA College header masthead matching the official campus design.
 * Displays the official circular logo, vertical navy divider, full college name,
 * and golden "An Autonomous Institute" badge. Smoothly animates upward on scroll.
 */
export function CollegeMasthead({
  mastheadRef,
  isScrolled = false,
  className = '',
}: CollegeMastheadProps) {
  return (
    <div
      ref={mastheadRef}
      className={`sipna-masthead relative z-30 ${className}`.trim()}
    >
      <div className="sipna-masthead-inner mx-auto flex max-w-6xl items-center justify-center gap-3 px-3 pt-3 pb-2 sm:gap-5 sm:px-6 sm:pt-4 sm:pb-2.5">
        {/* Official SIPNA College Logo */}
        <Link
          to="/"
          tabIndex={isScrolled ? -1 : 0}
          aria-label="SIPNA College of Engineering and Technology, Amravati"
          className="sipna-masthead-logo shrink-0 rounded-full focus-visible:outline-2"
        >
          <img
            src="/sipna-logo.png"
            alt="SIPNA College of Engineering and Technology logo"
            width={92}
            height={92}
            decoding="async"
            fetchPriority="high"
            className="h-[58px] w-[58px] rounded-full object-contain sm:h-[80px] sm:w-[80px] lg:h-[90px] lg:w-[90px]"
          />
        </Link>

        {/* Vertical navy divider */}
        <div
          className="sipna-masthead-divider h-11 w-[2.5px] shrink-0 rounded-full bg-[#15316f] sm:h-16 lg:h-[72px]"
          aria-hidden="true"
        />

        {/* College name and Autonomous badge */}
        <div className="sipna-masthead-text flex min-w-0 flex-col items-center text-center">
          <div className="sipna-masthead-title-block w-full">
            <p className="sipna-college-title">
              SIPNA COLLEGE OF ENGINEERING AND TECHNOLOGY, AMRAVATI
            </p>

            <div className="sipna-autonomous-row mt-1.5 flex w-full items-center justify-center sm:mt-2">
              <span className="sipna-gold-bar" aria-hidden="true" />
              <span className="sipna-autonomous-pill">An Autonomous Institute</span>
              <span className="sipna-gold-bar" aria-hidden="true" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

interface CompactCollegeBrandProps {
  isScrolled: boolean;
}

/**
 * Compact SIPNA logo with vertical navy divider shown beside the sticky
 * navigation bar after scrolling past the full masthead.
 */
export function CompactCollegeBrand({ isScrolled }: CompactCollegeBrandProps) {
  return (
    <Link
      to="/"
      tabIndex={isScrolled ? 0 : -1}
      aria-hidden={!isScrolled}
      aria-label="SIPNA College of Engineering and Technology, Amravati"
      className="sipna-compact-brand flex shrink-0 items-center gap-2.5 rounded-full focus-visible:outline-2 sm:gap-3"
    >
      <img
        src="/sipna-logo.png"
        alt="SIPNA College logo"
        width={44}
        height={44}
        decoding="async"
        className="sipna-compact-logo h-9 w-9 shrink-0 rounded-full object-contain sm:h-10 sm:w-10 lg:h-[42px] lg:w-[42px]"
      />
      <span
        className="sipna-compact-divider h-7 w-[2px] shrink-0 rounded-full bg-[#15316f]/85 sm:h-8"
        aria-hidden="true"
      />
    </Link>
  );
}
