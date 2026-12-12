import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "@fontsource/source-serif-4/400.css";
import "@fontsource/source-serif-4/600.css";
import "@fontsource/source-serif-4/700.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/500.css";
import "katex/dist/katex.min.css";
import "./globals.css";
import { readSettings } from "@/lib/settings";

export const metadata = {
  title: { default: "mentiq — Your syllabus. Your resources. Your pace.", template: "%s · mentiq" },
  description: "A free, private, curriculum-aware local-first academic workspace running on your own computer.",
};

export const viewport = { width: "device-width", initialScale: 1, themeColor: "#203D36" };

export default function RootLayout({ children }) {
  let theme = "light";
  let fontScale = "md";
  let reducedMotion = false;
  try {
    const s = readSettings();
    theme = s.theme === "dark" ? "dark" : "light";
    fontScale = ["sm", "md", "lg"].includes(s.fontScale) ? s.fontScale : "md";
    reducedMotion = Boolean(s.reducedMotion);
  } catch {
    // build-time fallback
  }

  return (
    <html
      lang="en"
      data-theme={theme}
      data-font-scale={fontScale}
      data-reduced-motion={reducedMotion ? "true" : "false"}
    >
      <body className="min-h-screen antialiased selection:bg-[var(--accent-ochre-soft)] selection:text-[var(--text-primary)]">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-[var(--accent-forest)] focus:px-3 focus:py-2 focus:text-[var(--accent-forest-fg)]"
        >
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
