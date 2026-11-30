// Colours and type from .kiro/steering/design-language.md.
export const colour = {
  paper: '#F5F2EA',
  ink: '#1A1916',
  grey1: '#6B6861',
  grey2: '#A9A59B',
  grey3: '#DDD9CF',
  loss: '#9A3B26',
} as const;

export const font = {
  sans: '"IBM Plex Sans", sans-serif',
  mono: '"IBM Plex Mono", monospace',
} as const;

// Type scale: 13, 15, 18, 24, 40, 72 (doubled for 1080p video where noted).
export const size = { s: 24, m: 40, l: 72 } as const;
