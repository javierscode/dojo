import { join } from "node:path";

export const resolveUserDataPath = (input: {
  env: Record<string, string | undefined>;
  isPackaged: boolean;
  appData: string;
}): string | undefined => {
  const override = input.env["DOJO_USER_DATA"];
  if (override !== undefined && override !== "") return override;
  if (!input.isPackaged) return join(input.appData, "Dojo Dev");
  return undefined;
};
