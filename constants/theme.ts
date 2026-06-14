export const COLORS = {
  bg: "#17110f",
  panel: "#211816",
  panelStrong: "#2a1f1b",
  border: "#5a4639",
  text: "#f5efe7",
  textMuted: "#b9aa99",
  brass: "#c9966b",
  danger: "#e08a8a",
  success: "#9ec89a",
} as const;

export const PACO_TODAY_THEMES = {
  dark: {
    background: "#050505",
    surface: "#0b0b0b",
    surfaceStrong: "#151515",
    textPrimary: "#f7f3ed",
    textSecondary: "rgba(255, 255, 255, 0.78)",
    textQuiet: "rgba(255, 255, 255, 0.52)",
    voice: "#f1e1cf",
    border: "rgba(255, 255, 255, 0.24)",
    borderStrong: "rgba(255, 255, 255, 0.72)",
    pill: "#0b0b0b",
    quietLine: "rgba(255, 255, 255, 0.48)",
    observationFill: "rgba(255, 255, 255, 0.03)",
    pressOverlay: "rgba(255, 255, 255, 0.10)",
    danger: "#e08a8a",
    activePill: "#111111",
  },
  light: {
    background: "#fbf3e7",
    surface: "#fff9f1",
    surfaceStrong: "#f1e3d4",
    textPrimary: "#2d2019",
    textSecondary: "rgba(45, 32, 25, 0.76)",
    textQuiet: "rgba(45, 32, 25, 0.54)",
    voice: "#4a3327",
    border: "rgba(45, 32, 25, 0.18)",
    borderStrong: "rgba(45, 32, 25, 0.58)",
    pill: "#fff9f1",
    quietLine: "rgba(45, 32, 25, 0.48)",
    observationFill: "rgba(45, 32, 25, 0.035)",
    pressOverlay: "rgba(45, 32, 25, 0.07)",
    danger: "#9b3f3f",
    activePill: "#f3e8da",
  },
} as const;

export const RADIUS = {
  card: 24,
  input: 16,
  pill: 999,
} as const;
