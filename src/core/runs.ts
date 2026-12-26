import { Session } from "./types";
export type RunScope = "local" | "server";
export const runScope = (session: Session): RunScope =>
  session.scope ?? "local";
export function participantName(value: unknown): string {
  if (typeof value !== "string") throw Error("Enter a name.");
  const name = value.trim();
  if (!name || name.length > 40 || /[\u0000-\u001f\u007f]/.test(name))
    throw Error("Enter a name between 1 and 40 characters.");
  return name;
}
