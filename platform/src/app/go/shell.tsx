import type { ReactNode } from "react";

/** The look of every public page: the workspace's name and colour, a white card on a soft background. */
export function PublicShell({ business, colour, children, wide = false, footer = true }: { business: string; colour?: string | null; children: ReactNode; wide?: boolean; footer?: boolean }) {
  const c = colour && /^#[0-9a-fA-F]{6}$/.test(colour) ? colour : "#0a5fe3";
  return (
    <main className="min-h-screen bg-[#f4f7fb] px-4 py-8 sm:py-14" style={{ ["--pub" as string]: c }}>
      <div className={`mx-auto flex flex-col gap-5 ${wide ? "max-w-3xl" : "max-w-xl"}`}>
        <div className="flex items-center gap-2 text-[14px] font-semibold text-[#0b2447]">
          <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: c }} />
          {business}
        </div>
        {children}
        {footer && <p className="text-center text-[12px] text-[#8a96a8]">Powered by Scalency</p>}
      </div>
    </main>
  );
}

export function PublicCard({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-3xl bg-white p-6 shadow-[0_30px_80px_-44px_rgba(11,36,71,0.45)] ring-1 ring-black/[0.04] sm:p-8 ${className}`}>{children}</div>;
}

export function PublicButton({ children, type = "submit", name, value }: { children: ReactNode; type?: "submit" | "button"; name?: string; value?: string }) {
  return (
    <button type={type} name={name} value={value} className="inline-flex min-h-12 w-full items-center justify-center rounded-xl px-5 text-[15px] font-semibold text-white shadow-sm transition hover:brightness-110" style={{ background: "var(--pub)" }}>
      {children}
    </button>
  );
}

export function NotFoundCard({ title, text }: { title: string; text?: string }) {
  return (
    <main className="grid min-h-screen place-items-center bg-[#f4f7fb] p-6">
      <div className="max-w-md rounded-3xl bg-white p-10 text-center shadow-[0_30px_80px_-40px_rgba(11,36,71,0.45)]">
        <h1 className="text-[20px] font-semibold tracking-[-0.02em] text-[#0b2447]">{title}</h1>
        {text && <p className="mt-2 text-[14px] text-[#52627a]">{text}</p>}
      </div>
    </main>
  );
}

export { pubInput } from "./shell-styles";

export const brandColour = (b: unknown) => {
  const c = (b as { color?: string } | null)?.color;
  return typeof c === "string" ? c : null;
};
