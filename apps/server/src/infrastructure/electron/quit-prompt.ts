/** What the quit confirmation says, or null when no tutor works and Dojo quits at once. */
export function quitPrompt(
  working: number,
): { readonly message: string; readonly buttons: ReadonlyArray<string> } | null {
  if (working === 0) return null;
  const tutors = working === 1 ? "1 tutor is" : `${working} tutors are`;
  return { message: `${tutors} still working. Quit anyway?`, buttons: ["Quit", "Cancel"] };
}
