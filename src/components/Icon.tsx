import type { CSSProperties } from "react";

// A small stroke icon set (24×24 grid), drawn in the style of common UI icon libraries.
const PATHS = {
  panelLeft: ["M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z", "M9 3v18"],
  chevronLeft: ["m15 18-6-6 6-6"],
  chevronRight: ["m9 18 6-6-6-6"],
  chevronDown: ["m6 9 6 6 6-6"],
  minus: ["M5 12h14"],
  plus: ["M12 5v14", "M5 12h14"],
  fit: ["M8 3H5a2 2 0 0 0-2 2v3", "M21 8V5a2 2 0 0 0-2-2h-3", "M3 16v3a2 2 0 0 0 2 2h3", "M16 21h3a2 2 0 0 0 2-2v-3"],
  notes: ["M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z", "M14 3v5h5", "M9 13h6", "M9 17h4"],
  message: ["M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.4A8 8 0 1 1 21 12z"],
  layers: ["m12 3 9 5-9 5-9-5z", "m3 13 9 5 9-5"],
  sparkles: ["M12 3l1.8 4.7 4.7 1.8-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z", "M19 15l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"],
  arrowUp: ["M12 19V5", "m5 12 7-7 7 7"],
  trash: ["M4 7h16", "M10 11v6", "M14 11v6", "m6 7 1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12", "M9 7V4h6v3"],
  x: ["M18 6 6 18", "m6 6 12 12"],
  check: ["M20 6 9 17l-5-5"],
  circle: ["M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z"],
  checkCircle: ["M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z", "m8 12 3 3 5-6"],
  reply: ["m15 10 5 5-5 5", "M4 4v7a4 4 0 0 0 4 4h12"],
  info: ["M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z", "M12 16v-4", "M12 8h.01"],
  book: ["M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z", "M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"],
  zap: ["M13 2 3 14h9l-1 8 10-12h-9z"],
  help: ["M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z", "M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3", "M12 17h.01"],
  target: ["M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z", "M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0z", "M13 12a1 1 0 1 1-2 0 1 1 0 0 1 2 0z"],
  eye: ["M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z", "M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z"],
} as const;

export type IconName = keyof typeof PATHS;

interface Props {
  name: IconName;
  size?: number;
  strokeWidth?: number;
  className?: string;
  style?: CSSProperties;
}

export function Icon({ name, size = 16, strokeWidth = 1.8, className, style }: Props) {
  return (
    <svg
      className={`icon${className ? ` ${className}` : ""}`}
      style={style}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {PATHS[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

/** The app's mark: a rounded gradient tile with an open book. */
export function Logo({ size = 26 }: { size?: number }) {
  return (
    <span className="logo" style={{ width: size, height: size }}>
      <Icon name="book" size={Math.round(size * 0.6)} strokeWidth={2.1} />
    </span>
  );
}
