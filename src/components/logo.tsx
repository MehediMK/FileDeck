type LogoProps = {
  className?: string;
};

/** Original mark: three stacked cards with a cut corner, drawn with currentColor. */
export function Logo({ className }: LogoProps) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 32 32"
      className={className}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <rect x="2.5" y="2.5" width="27" height="27" rx="8" fill="currentColor" opacity="0.12" />
      <path
        d="M10 22.5V12.8c0-.7.6-1.3 1.3-1.3h5.3l4.4 4.4v6.6c0 .7-.6 1.3-1.3 1.3h-8.4c-.7 0-1.3-.6-1.3-1.3Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path d="M16.5 11.5v4.2h4.4" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <circle cx="22.5" cy="9.5" r="2.5" fill="currentColor" />
    </svg>
  );
}
