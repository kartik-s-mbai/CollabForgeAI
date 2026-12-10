interface BrandLogoProps {
  size?: number;
  className?: string;
}

export function BrandLogo({ size = 28, className = '' }: BrandLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="2.5"
        y="2.5"
        width="31"
        height="31"
        stroke="var(--cf-border)"
        strokeWidth="1"
      />
      <polygon
        points="18,6 28,16 18,26 8,16"
        stroke="var(--cf-gold)"
        strokeWidth="1.6"
        fill="none"
      />
      <polygon
        points="18,12 26,20 18,28 10,20"
        stroke="var(--cf-text)"
        strokeWidth="1.2"
        fill="none"
      />
      <line x1="18" y1="6" x2="18" y2="28" stroke="var(--cf-gold)" strokeWidth="1" />
    </svg>
  );
}
