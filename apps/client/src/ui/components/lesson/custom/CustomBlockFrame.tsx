import { cn } from "@dojo/ui/lib/utils";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import {
  useBlockHeights,
  useSetBlockHeights,
} from "../../../../application/contexts/lesson/block-heights.context";
import { useDarkTheme } from "../../../../application/hooks/app/use-dark-theme.hook";
import { useAskAboutSelection } from "../../../../application/hooks/chat/use-ask-about-selection.hook";
import { heightOf, reported } from "../../../../domain/states/block-heights.state";
import { type PassageSource, passageOf } from "../../../../domain/value-objects/message.vo";
import { type BlockBridge, createBlockBridge } from "./BlockBridge";
import { BrokenBlock } from "./BrokenBlock";

const SILENCE_MS = 5000;

const SILENT = "The block didn't report its size within 5 seconds.";

export type CustomBlockFrameProps = {
  /** The block's page, `dojo-block://<dojoId>/<lesson>/<blockId>`. */
  src: string;
  title: string;
  /** Where what the block asks about, or the error it broke with, comes from in the composer. */
  source: PassageSource;
  /** Sent in `init`: a block that can't record an answer any more. */
  readOnly?: boolean;
};

/**
 * A `custom` block's page in a sandboxed frame, as tall as the block reports and never scrolling
 * inside. A skeleton of its last height holds its place while it loads, and a theme change loads it
 * afresh in the new theme. A block that breaks, or stays silent 5 seconds after loading, gives way
 * to a notice that can reload it or tell the tutor. Remount it to reload it.
 */
export function CustomBlockFrame({ source, ...props }: CustomBlockFrameProps) {
  const theme = useDarkTheme() ? "dark" : "light";
  const [loads, setLoads] = useState(0);
  const [failure, setFailure] = useState<string | null>(null);
  const askAboutSelection = useAskAboutSelection();
  const ask = (text: string) => {
    const passage = passageOf(text, source);
    if (passage !== null) askAboutSelection(passage);
  };
  if (failure !== null)
    return (
      <BrokenBlock
        error={failure}
        onReload={() => {
          setFailure(null);
          setLoads((count) => count + 1);
        }}
        onTellTutor={() => ask(failure)}
      />
    );
  return (
    <Frame key={`${theme}:${loads}`} theme={theme} {...props} onAsk={ask} onFailure={setFailure} />
  );
}

function Frame({
  src,
  title,
  readOnly = false,
  onFailure,
  onAsk,
  theme,
}: Omit<CustomBlockFrameProps, "source"> & {
  theme: "light" | "dark";
  onAsk: (text: string) => void;
  /** The block broke, or never reported its height. */
  onFailure: (message: string) => void;
}) {
  const iframe = useRef<HTMLIFrameElement>(null);
  const bridge = useRef<BlockBridge | null>(null);
  const [shown, setShown] = useState(false);
  const height = useBlockHeights((heights) => heightOf(heights, src));
  const setHeights = useSetBlockHeights();
  const fail = useEffectEvent((message: string) => onFailure(message));
  const ask = useEffectEvent((text: string) => onAsk(text));

  useEffect(() => {
    if (iframe.current === null) return;
    const opened = createBlockBridge(iframe.current);
    bridge.current = opened;
    opened.onMessage("height", ({ value }) => {
      setHeights(reported(src, value));
      setShown(true);
    });
    opened.onMessage("error", ({ message }) => fail(message));
    opened.onMessage("ask", ({ text }) => ask(text));
    return () => {
      opened.dispose();
      bridge.current = null;
    };
  }, [src, setHeights]);

  useEffect(() => {
    const frame = iframe.current;
    if (frame === null || shown) return;
    let silence: ReturnType<typeof setTimeout> | undefined;
    const watch = () => {
      clearTimeout(silence);
      silence = setTimeout(() => fail(SILENT), SILENCE_MS);
    };
    frame.addEventListener("load", watch);
    return () => {
      frame.removeEventListener("load", watch);
      clearTimeout(silence);
    };
  }, [shown]);

  return (
    <div className="relative">
      {shown ? null : (
        <div
          data-slot="block-skeleton"
          aria-hidden="true"
          style={{ height: `${height}px` }}
          className="flex flex-col gap-3"
        >
          <div className="h-8 w-2/3 animate-pulse rounded-md bg-muted" />
          <div className="h-8 w-1/2 animate-pulse rounded-md bg-muted" />
          <div className="mt-auto h-8 w-1/3 animate-pulse rounded-md bg-muted" />
        </div>
      )}
      <iframe
        ref={iframe}
        src={src}
        title={title}
        sandbox="allow-scripts"
        onLoad={() =>
          bridge.current?.send({ dojo: "init", answer: null, state: null, readOnly, theme })
        }
        style={{ height: `${height}px` }}
        className={cn(
          "block w-full border-0 bg-transparent",
          // Laid out at its last height while it loads, so the block measures the width it gets.
          !shown && "invisible absolute inset-x-0 top-0",
        )}
      />
    </div>
  );
}
