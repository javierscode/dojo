// The Mac's time zone, in English whatever the locale, as "20 December".
const DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long" });

/** The day an ISO instant falls on, as "20 December". */
export function formatDay(iso: string): string {
  return DAY.format(new Date(iso));
}
