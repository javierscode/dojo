import type { Verdict } from "@dojo/api-schema";
import { CircleCheckIcon, CircleMinusIcon, CircleXIcon, ContrastIcon } from "lucide-react";

/** How each verdict reads and looks, and how a blank block does. */
export const VERDICT_TONE = {
  correct: {
    label: "Correct",
    Icon: CircleCheckIcon,
    tone: "[--tone:var(--success)] [--ink:var(--success-ink)]",
  },
  partial: {
    label: "Partial",
    Icon: ContrastIcon,
    tone: "[--tone:var(--warning)] [--ink:var(--warning-ink)]",
  },
  incorrect: {
    label: "Incorrect",
    Icon: CircleXIcon,
    tone: "[--tone:var(--destructive)] [--ink:var(--destructive-ink)]",
  },
  blank: {
    label: "Blank",
    Icon: CircleMinusIcon,
    tone: "[--tone:var(--muted-foreground)] [--ink:var(--muted-foreground)]",
  },
} as const satisfies Record<Verdict | "blank", unknown>;
