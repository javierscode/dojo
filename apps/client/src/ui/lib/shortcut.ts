/**
 * Whether the key pressed types `letter` on the learner's layout, as the shortcut's name promises.
 * ⌥ turns the key into another character, such as "∫" for B, so under ⌥ its position decides.
 */
export function isShortcut(event: KeyboardEvent, letter: string): boolean {
  return (
    event.key.toLowerCase() === letter ||
    (event.altKey && event.code === `Key${letter.toUpperCase()}`)
  );
}
