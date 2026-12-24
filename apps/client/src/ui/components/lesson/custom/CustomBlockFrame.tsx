import { cn } from "@dojo/ui/lib/utils";
import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import {
  useBlockHeights,
  useSetBlockHeights,
} from "../../../../application/contexts/lesson/block-heights.context";
import { useDarkTheme } from "../../../../application/hooks/app/use-dark-theme.hook";
import { useOpenExternalLink } from "../../../../application/mutations/app/use-open-external-link.mutation";
import { useAskAboutSelection } from "../../../../application/hooks/chat/use-ask-about-selection.hook";
import type { CustomBlock } from "../../../../domain/entities/lesson.entity";
import { heightOf, reported } from "../../../../domain/states/block-heights.state";
import { type PassageSource, passageOf } from "../../../../domain/value-objects/message.vo";
import { type BlockBridge, type BlockMessage, createBlockBridge } from "./BlockBridge";
import { BrokenBlock } from "./BrokenBlock";

const SILENCE_MS = 5000;

const SILENT = "The block didn't report its size within 5 seconds.";

// A script the block waits on, such as a CDN that never answers, can hold its load back forever.
const LOAD_MS = 30_000;

const NEVER_LOADED = "The block didn't load within 30 seconds.";

const SAVE_STATE_AFTER_MS = 300;

export type CustomBlockFrameProps = {
  /** The block's page, `dojo-block://<dojoId>/<lesson>/<blockId>`. */
  src: string;
  title: string;
  /** Where what the block asks about, or the error it broke with, comes from in the composer. */
  source: PassageSource;
  /** Sent in `init`: the answer the block recorded, null for none. */
  answer?: CustomBlock["value"];
  /** Sent in `init`: the block's UI state, null for none. */
  state?: CustomBlock["state"];
  /** Sent in `init`: a block that can't record an answer any more. Changing it reloads the block. */
  readOnly?: boolean;
  /** Saves the answer the block records; without it, the block's answers are dropped. */
  onAnswer?: ((value: CustomBlock["value"]) => void) | undefined;
  /** Saves the block's UI state once it pauses; without it, its state is dropped. */
  onState?: ((value: CustomBlock["state"]) => void) | undefined;
  /** Hears whether the block shows its broken notice, which has a Reload of its own. */
  onBrokenChange?: ((broken: boolean) => void) | undefined;
};

/**
 * A `custom` block's page in a sandboxed frame, as tall as the block reports and never scrolling
 * inside. A skeleton of its last height holds its place while it loads, and a theme change loads it
 * afresh in the new theme, as a change to `readOnly` does. A block that breaks, stays silent 5
 * seconds after loading, or isn't shown 30 seconds after it mounts gives way to a notice that can
 * reload it or tell the tutor. Remount it to reload it.
 */
export function CustomBlockFrame({ source, onBrokenChange, ...props }: CustomBlockFrameProps) {
  const theme = useDarkTheme() ? "dark" : "light";
  const readOnly = props.readOnly ?? false;
  const [loads, setLoads] = useState(0);
  const [failure, setFailure] = useState<string | null>(null);
  const broken = failure !== null;
  const brokenChanged = useEffectEvent((value: boolean) => onBrokenChange?.(value));
  useEffect(() => brokenChanged(broken), [broken]);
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
    <Frame
      key={`${theme}:${readOnly}:${loads}`}
      {...props}
      theme={theme}
      readOnly={readOnly}
      onAsk={ask}
      onFailure={setFailure}
    />
  );
}

function Frame({
  src,
  title,
  answer = null,
  state = null,
  readOnly,
  onAnswer,
  onState,
  onFailure,
  onAsk,
  theme,
}: Omit<CustomBlockFrameProps, "source"> & {
  theme: "light" | "dark";
  readOnly: boolean;
  onAsk: (text: string) => void;
  /** The block broke, never loaded, or never reported its height. */
  onFailure: (message: string) => void;
}) {
  const iframe = useRef<HTMLIFrameElement>(null);
  const bridge = useRef<BlockBridge | null>(null);
  const [shown, setShown] = useState(false);
  const height = useBlockHeights((heights) => heightOf(heights, src));
  const setHeights = useSetBlockHeights();
  const fail = useEffectEvent((message: string) => onFailure(message));
  const ask = useEffectEvent((text: string) => onAsk(text));
  const saveAnswer = useEffectEvent((value: CustomBlock["value"]) => onAnswer?.(value));
  const scheduleState = useDebouncedState(onState);
  const openLink = useOpenExternalLink().mutate;
  // A block's script can post anything, so only what follows the learner's own input goes through.
  const open = useEffectEvent((url: string) => {
    if (navigator.userActivation.isActive) openLink(url);
  });
  // Pressed again on the frame, it bubbles to the lesson's window listeners as if pressed there.
  const press = useEffectEvent(
    ({ key, code, altKey, shiftKey, repeat }: BlockMessage<"shortcut">) => {
      if (!navigator.userActivation.isActive) return;
      const pressed = { key, code, altKey, shiftKey, repeat, metaKey: true, ctrlKey: false };
      iframe.current?.dispatchEvent(
        new KeyboardEvent("keydown", { ...pressed, bubbles: true, cancelable: true }),
      );
    },
  );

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
    opened.onMessage("answer", ({ value }) => saveAnswer(value));
    opened.onMessage("state", ({ value }) => scheduleState(value));
    opened.onMessage("open", ({ url }) => open(url));
    opened.onMessage("shortcut", (message) => press(message));
    return () => {
      opened.dispose();
      bridge.current = null;
    };
  }, [src, setHeights, scheduleState]);

  useEffect(() => {
    const frame = iframe.current;
    if (frame === null || shown) return;
    const unloaded = setTimeout(() => fail(NEVER_LOADED), LOAD_MS);
    let silence: ReturnType<typeof setTimeout> | undefined;
    const watch = () => {
      clearTimeout(silence);
      silence = setTimeout(() => fail(SILENT), SILENCE_MS);
    };
    frame.addEventListener("load", watch);
    return () => {
      frame.removeEventListener("load", watch);
      clearTimeout(unloaded);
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
        onLoad={() => bridge.current?.send({ dojo: "init", answer, state, readOnly, theme })}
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

// A block may set its state on every frame of a drag, so only the last one in a pause is saved.
// One still waiting goes at once when the frame unmounts, such as on a reload.
function useDebouncedState(save: ((value: CustomBlock["state"]) => void) | undefined) {
  const pending = useRef<{
    value: CustomBlock["state"];
    timer: ReturnType<typeof setTimeout>;
  } | null>(null);
  const saveRef = useRef(save);
  useLayoutEffect(() => {
    saveRef.current = save;
  });
  const flush = useCallback(() => {
    if (pending.current === null) return;
    clearTimeout(pending.current.timer);
    const { value } = pending.current;
    pending.current = null;
    saveRef.current?.(value);
  }, []);
  useEffect(() => flush, [flush]);
  return useCallback(
    (value: CustomBlock["state"]) => {
      if (pending.current !== null) clearTimeout(pending.current.timer);
      pending.current = { value, timer: setTimeout(flush, SAVE_STATE_AFTER_MS) };
    },
    [flush],
  );
}
