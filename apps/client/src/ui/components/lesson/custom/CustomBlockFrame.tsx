import { cn } from "@dojo/ui/lib/utils";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import {
  useBlockHeights,
  useSetBlockHeights,
} from "../../../../application/contexts/lesson/block-heights.context";
import { useDarkTheme } from "../../../../application/hooks/app/use-dark-theme.hook";
import { heightOf, reported } from "../../../../domain/states/block-heights.state";
import { type BlockBridge, createBlockBridge } from "./BlockBridge";

export type CustomBlockFrameProps = {
  /** The block's page, `dojo-block://<dojoId>/<lesson>/<blockId>`. */
  src: string;
  title: string;
  /** Sent in `init`: a block that can't record an answer any more. */
  readOnly?: boolean;
  /** The block reported that it broke. */
  onFailure?: (message: string) => void;
};

/**
 * A `custom` block's page in a sandboxed frame, as tall as the block reports and never scrolling
 * inside. A skeleton of its last height holds its place while it loads, and a theme change loads it
 * afresh in the new theme. Remount it to reload it.
 */
export function CustomBlockFrame(props: CustomBlockFrameProps) {
  const theme = useDarkTheme() ? "dark" : "light";
  return <Frame key={theme} theme={theme} {...props} />;
}

function Frame({
  src,
  title,
  readOnly = false,
  onFailure,
  theme,
}: CustomBlockFrameProps & { theme: "light" | "dark" }) {
  const iframe = useRef<HTMLIFrameElement>(null);
  const bridge = useRef<BlockBridge | null>(null);
  const [shown, setShown] = useState(false);
  const height = useBlockHeights((heights) => heightOf(heights, src));
  const setHeights = useSetBlockHeights();
  const fail = useEffectEvent((message: string) => onFailure?.(message));

  useEffect(() => {
    if (iframe.current === null) return;
    const opened = createBlockBridge(iframe.current);
    bridge.current = opened;
    opened.onMessage("height", ({ value }) => {
      setHeights(reported(src, value));
      setShown(true);
    });
    opened.onMessage("error", ({ message }) => fail(message));
    return () => {
      opened.dispose();
      bridge.current = null;
    };
  }, [src, setHeights]);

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
