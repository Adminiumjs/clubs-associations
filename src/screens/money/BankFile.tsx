/**
 * The bank file: made, taken to the bank by hand, and booked when the bank shows the money. The page shows one step at a time;
 * whatever was done stands above it as one line, and nothing on it sends money anywhere by itself.
 */
import type { ScreenProps } from "../../app/staffScreens.ts";
import { FilePage } from "./FilePage.tsx";
import { FilePlan } from "./FilePlan.tsx";
import { FileList } from "./FileList.tsx";

export default function BankFile({ port, rest }: ScreenProps) {
  if (rest === null || rest === "all") return <FileList port={port} />;
  const [, what, of] = /^(run|due)-(.+)$/.exec(rest) ?? [];
  if (of !== undefined) return <FilePlan key={rest} port={port} asked={what === "run" ? { run: of } : { due: of }} />;
  return <FilePage key={rest} port={port} id={rest} />;
}
