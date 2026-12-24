import { useEffect, useState } from "react";

export type MermaidDiagramProps = { source: string };

/** A Mermaid diagram; its source shows until Mermaid loads, and stays if the diagram can't draw. */
export function MermaidDiagram({ source }: MermaidDiagramProps) {
  const dark = useDarkTheme();
  const [drawn, setDrawn] = useState<{ key: string; svg: string } | null>(null);
  const key = `${dark ? "dark" : "light"}\n${source}`;
  useEffect(() => {
    let current = true;
    draw(source, dark).then(
      (svg) => {
        if (current) setDrawn({ key, svg });
      },
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [source, dark, key]);
  return (
    <figure data-slot="mermaid-diagram" data-source={source} className="my-6 overflow-auto">
      {drawn === null ? (
        <pre className="overflow-auto rounded-md bg-muted p-3 font-mono text-[13px]">
          <code>{source}</code>
        </pre>
      ) : (
        // Mermaid's strict security level sanitises the SVG it draws. The last drawing stays
        // while the next theme's draws, so the page doesn't jump.
        <div className="[&_svg]:mx-auto" dangerouslySetInnerHTML={{ __html: drawn.svg }} />
      )}
    </figure>
  );
}

// The root route toggles `dark` on <html> as the system appearance changes, and a drawn diagram
// keeps the colours of the theme it was drawn in.
function useDarkTheme(): boolean {
  const [dark, setDark] = useState(isDark);
  useEffect(() => {
    const observer = new MutationObserver(() => setDark(isDark()));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);
  return dark;
}

function isDark(): boolean {
  return document.documentElement.classList.contains("dark");
}

let diagrams = 0;

// Mermaid is large, so it loads with the first diagram.
async function draw(source: string, dark: boolean): Promise<string> {
  const { default: mermaid } = await import("mermaid");
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: "strict",
    theme: dark ? "dark" : "default",
  });
  diagrams += 1;
  const { svg } = await mermaid.render(`mermaid-diagram-${diagrams}`, source);
  return svg;
}
