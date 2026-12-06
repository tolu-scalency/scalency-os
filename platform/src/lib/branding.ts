// A workspace's own look: logo, colour, sidebar style and font. Blank means Scalency's.

export type FontKey = "geist" | "inter" | "poppins" | "montserrat" | "dm_sans" | "manrope" | "nunito" | "lato";
/** The floating menu: "colour" is the blue gradient with a moving glow (the default, following the
 * workspace colour), "light" is white, "dark" is near-black. */
export type SidebarStyle = "colour" | "light" | "dark";
export type Branding = { logo: string | null; color: string | null; sidebar: SidebarStyle; font: FontKey; hidden: string[] };

export const DEFAULT_COLOR = "#0a5fe3";

export const FONTS: { id: FontKey; label: string }[] = [
  { id: "inter", label: "Inter (Scalency)" },
  { id: "poppins", label: "Poppins" },
  { id: "montserrat", label: "Montserrat" },
  { id: "dm_sans", label: "DM Sans" },
  { id: "manrope", label: "Manrope" },
  { id: "nunito", label: "Nunito" },
  { id: "lato", label: "Lato" },
];

/** Ready-made colours; any other colour can be picked too. */
export const PRESETS: { color: string; label: string }[] = [
  { color: "#0a5fe3", label: "Scalency blue" },
  { color: "#0b2447", label: "Navy" },
  { color: "#0f766e", label: "Teal" },
  { color: "#15803d", label: "Green" },
  { color: "#6d28d9", label: "Purple" },
  { color: "#be185d", label: "Pink" },
  { color: "#dc2626", label: "Red" },
  { color: "#ea580c", label: "Orange" },
  { color: "#111827", label: "Black" },
];

const HEX = /^#[0-9a-f]{6}$/i;

export function cleanBranding(raw: unknown): Branding {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const logo = typeof o.logo === "string" && /^https:\/\/\S{1,500}$/.test(o.logo) ? o.logo : null;
  const color = typeof o.color === "string" && HEX.test(o.color) ? o.color.toLowerCase() : null;
  return {
    logo,
    color: color === DEFAULT_COLOR ? null : color,
    sidebar: o.sidebar === "dark" || o.sidebar === "light" ? o.sidebar : "colour",
    // Inter is the app's font. Older workspaces saved "geist" as the default; they get Inter too.
    font: FONTS.some((f) => f.id === o.font) ? (o.font as FontKey) : "inter",
    // Menu sections this workspace has chosen to hide (Home and Settings always show).
    hidden: Array.isArray(o.hidden) ? [...new Set(o.hidden.filter((k): k is string => typeof k === "string" && /^[a-z_-]{2,30}$/.test(k) && k !== "home"))].slice(0, 25) : [],
  };
}

/** Mixes a colour towards black (amount below 0) or white (above 0). */
function shade(hex: string, amount: number) {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => Math.round(amount < 0 ? c * (1 + amount) : c + (255 - c) * amount));
  return `#${ch.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

/** CSS variables for the app: the brand colour, its darker shade, the sidebar and the font. */
export function brandStyle(b: Branding): Record<string, string> {
  const c = b.color ?? DEFAULT_COLOR;
  const style: Record<string, string> = {};
  if (b.color) {
    // Every shade the app uses, set here: variables built from other variables are fixed where
    // they're first defined, so each one has to be given its own value.
    const two = shade(c, 0.3);
    const three = shade(c, 0.55);
    style["--color-brand"] = c;
    style["--color-brand-dark"] = shade(c, -0.2);
    style["--color-brand-2"] = two;
    style["--color-brand-3"] = three;
    style["--color-sky"] = two;
    style["--color-turquoise"] = three;
    style["--color-chip"] = shade(c, 0.9);
    style["--color-tint"] = shade(c, 0.95);
    style["--gradient"] = `linear-gradient(90deg, ${three} 0%, ${two} 50%, ${c} 100%)`;
  }
  if (b.color) {
    style["--sidebar-from"] = shade(c, -0.35);
    style["--sidebar-to"] = c;
    style["--sidebar-glow"] = `${shade(c, 0.5)}38`;
  }
  style["--font-sans"] = `var(--font-${b.font.replace("_", "-")}), -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
  return style;
}
