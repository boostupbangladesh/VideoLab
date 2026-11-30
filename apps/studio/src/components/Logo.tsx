/** VideoLab brand mark (shared with the main app). Uses currentColor so it
 *  tints to the surrounding text color — set the parent to the brand green. */
export function Logo({ className = "", size }: { className?: string; size?: number }) {
  return (
    <svg
      viewBox="0 0 490 490"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      width={size}
      height={size}
    >
      <rect
        x="68"
        y="98"
        width="354"
        height="294"
        rx="52"
        stroke="currentColor"
        strokeWidth="30"
      />
      <path
        d="M206 184.5C206 172.2 219.4 164.6 229.9 170.9L322.4 226.4C332.6 232.5 332.6 247.5 322.4 253.6L229.9 309.1C219.4 315.4 206 307.8 206 295.5V184.5Z"
        fill="currentColor"
      />
      <circle cx="376" cy="144" r="18" fill="currentColor" />
    </svg>
  );
}
