/** One run: `new-2028` works it out, `new-2027-hours` the hours not done, and an id opens the one that was saved. */
import type { ScreenProps } from "../../app/staffScreens.ts";
import { CheckRun } from "./CheckRun.tsx";
import Runs from "./Runs.tsx";
import { SavedRun } from "./SavedRun.tsx";

export default function RunScreen({ port, rest }: ScreenProps) {
  if (rest === null) return <Runs port={port} rest={null} />;
  const found = /^new-(\d{4}(?:-(?:H[12]|Q[1-4]|\d{2}))?)(-hours)?$/.exec(rest);
  if (found !== null) return <CheckRun key={rest} port={port} term={found[1]!} hours={found[2] !== undefined} asked={rest} />;
  return <SavedRun key={rest} port={port} id={rest} />;
}
