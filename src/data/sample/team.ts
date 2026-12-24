/** Who works in the made-up club: people Adminium makes with the sample, each with one role of the app. */
import { AUDITOR, BOARD, CHILD_PROTECTION, HEAD, SECRETARY, SET_UP, TRAINER, TREASURER } from "../../manifest/role-keys.ts";

const person = (key: string, name: string, role: string) => ({ key, name, email: `${name.toLowerCase().replaceAll(" ", ".")}@example.com`, role });
export const TEAM = [
  person("petra", "Petra Winkler", BOARD),
  person("murat", "Murat Aydin", TREASURER),
  person("lena", "Lena Hoffmann", SECRETARY),
  person("ines", "Ines Albers", HEAD),
  person("tobias", "Tobias Renk", TRAINER),
  person("goran", "Goran Ilic", CHILD_PROTECTION),
  person("ruth", "Ruth Seidel", AUDITOR),
  person("nils", "Nils Roth", SET_UP),
];
export type StaffKey = "petra" | "murat" | "lena" | "ines" | "tobias" | "goran" | "ruth" | "nils";
