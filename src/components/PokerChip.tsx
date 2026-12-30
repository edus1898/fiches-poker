import React from 'react';

interface PokerChipProps {
  label: string;
  color: string;
  stripeColor: string;
  textColor: string;
  size?: number;
  className?: string;
}

export const PokerChip: React.FC<PokerChipProps> = ({
  label,
  color,
  stripeColor,
  textColor,
  size = 44,
  className = '',
}) => {
  const fontSize = label.length >= 4 ? 22 : label.length === 3 ? 26 : 30;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className={`shrink-0 drop-shadow-[0_3px_6px_rgba(0,0,0,0.45)] ${className}`}
      aria-label={`Fiche ${label}`}
    >
      <circle cx="50" cy="50" r="47" fill={color} stroke="rgba(0,0,0,0.28)" strokeWidth="2" />
      <g fill={stripeColor}>
        {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
          <rect key={deg} x="44" y="3" width="12" height="12" rx="2" transform={`rotate(${deg} 50 50)`} />
        ))}
      </g>
      <circle
        cx="50"
        cy="50"
        r="31"
        fill={color}
        stroke={stripeColor}
        strokeWidth="2.5"
        strokeDasharray="5 3"
      />
      <circle cx="50" cy="50" r="26" fill={color} stroke="rgba(0,0,0,0.18)" strokeWidth="1" />
      <text
        x="50"
        y="51"
        textAnchor="middle"
        dominantBaseline="central"
        fill={textColor}
        fontSize={fontSize}
        fontWeight="800"
        fontFamily="system-ui, -apple-system, sans-serif"
      >
        {label}
      </text>
    </svg>
  );
};
