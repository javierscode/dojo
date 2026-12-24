import { useEffect, useLayoutEffect, useRef, useState } from "react";

const RETRY_AFTER_MS = 3000;

export type AutosaveOptions<T> = {
  /** How long a save waits for the next change before it goes. */
  pauseMs: number;
  /** A value whose save failed before the block last left the page; it goes as soon as it's back. */
  leftOver?: { readonly value: T } | undefined;
};

/**
 * Saves a block's answer once changes pause; one still waiting goes at once on `flush` or when the
 * block leaves. A save that fails, as when a tutor's edit leaves the lesson file unreadable for a
 * moment, is tried again until it lands, unless a newer value takes its place or the block stops
 * taking answers. Retries end when the block leaves the page.
 */
export function useAutosave<T>(
  save: ((value: T) => Promise<unknown>) | undefined,
  { pauseMs, leftOver }: AutosaveOptions<T>,
) {
  const pending = useRef<{ value: T; timer: ReturnType<typeof setTimeout> } | null>(null);
  const sent = useRef(0);
  const mounted = useRef(true);
  const [failed, setFailed] = useState(false);
  const initial = useRef(leftOver);
  const saveRef = useRef(save);
  useLayoutEffect(() => {
    saveRef.current = save;
  });
  const schedule = (value: T, after = pauseMs) => {
    if (pending.current !== null) clearTimeout(pending.current.timer);
    pending.current = { value, timer: setTimeout(flush, after) };
  };
  const flush = () => {
    if (pending.current === null) return;
    clearTimeout(pending.current.timer);
    const { value } = pending.current;
    pending.current = null;
    const save = saveRef.current;
    if (save === undefined) return;
    const attempt = ++sent.current;
    save(value).then(
      () => {
        if (attempt === sent.current) setFailed(false);
      },
      () => {
        if (attempt !== sent.current || !mounted.current) return;
        setFailed(true);
        if (pending.current === null) schedule(value, RETRY_AFTER_MS);
      },
    );
  };
  useEffect(() => {
    mounted.current = true;
    if (initial.current !== undefined) {
      schedule(initial.current.value);
      flush();
    }
    return () => {
      mounted.current = false;
      flush();
    };
  }, []);
  return { schedule, flush, failed };
}
