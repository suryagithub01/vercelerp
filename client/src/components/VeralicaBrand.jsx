import React from 'react';

// Exact filled geometric chevron "A" (Λ) matching VERALICA Montserrat 700 stroke weight & cap-height
function ChevronA() {
  return (
    <svg
      viewBox="0 0 18 16"
      fill="currentColor"
      aria-hidden="true"
      className="inline-block h-[0.73em] w-auto align-baseline mr-[0.14em]"
      style={{ transform: 'translateY(0.01em)' }}
    >
      <polygon points="7.15,0 10.85,0 18,16 14.1,16 9,4.1 3.9,16 0,16" />
    </svg>
  );
}

export function VeralicaWordmark({ dark = false, size = 'md', className = '' }) {
  const textColor = dark ? 'text-white' : 'text-[#011F4B]';
  const sizeClass =
    size === 'inherit'
      ? 'text-[1em]'
      : size === 'xs'
      ? 'text-[0.8rem]'
      : size === 'sm'
      ? 'text-[1rem]'
      : size === 'lg'
      ? 'text-[1.45rem] sm:text-[1.6rem]'
      : 'text-[1.24rem] sm:text-[1.36rem]';

  return (
    <span
      aria-label="VERALICA"
      className={`font-display font-bold uppercase tracking-[0.14em] leading-none inline-flex items-baseline ${sizeClass} ${textColor} ${className}`}
    >
      <span>VER</span>
      <ChevronA />
      <span>LIC</span>
      <ChevronA />
    </span>
  );
}

export default function VeralicaLockup({ dark = false, size = 'md' }) {
  const subColor = dark ? 'text-white/75' : 'text-[#011F4B]/68';
  const erpColor = dark ? 'text-[#06C1A6]' : 'text-[#06C1A6]';
  const sizeClass =
    size === 'xs'
      ? 'text-[0.8rem]'
      : size === 'sm'
      ? 'text-[1rem]'
      : size === 'lg'
      ? 'text-[1.45rem] sm:text-[1.6rem]'
      : 'text-[1.24rem] sm:text-[1.36rem]';

  return (
    <div aria-label="VERALICA ERP — Part of VERALICA" className="inline-flex items-center gap-2.5 shrink-0">
      <img
        src="/veralica-logo.png"
        alt="VERALICA ERP"
        className="h-9 sm:h-10 w-auto shrink-0 object-contain"
      />
      <div className="flex flex-col items-center justify-center leading-none">
        <div className="inline-flex items-baseline gap-1.5 leading-none">
          <VeralicaWordmark dark={dark} size={size} />
          <span className={`font-display font-bold uppercase tracking-[0.12em] leading-none ${sizeClass} ${erpColor}`}>
            ERP
          </span>
        </div>
        <span
          className={`font-display font-medium uppercase tracking-[0.26em] leading-none text-[0.52rem] sm:text-[0.56rem] mt-1 text-center ${subColor}`}
        >
          PART OF VERALICA
        </span>
      </div>
    </div>
  );
}
