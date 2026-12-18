// Register reviewed, same-site MODs here. See docs/extensions.md.
import { supabaseTown } from "./supabase-town/index.js";

const mods = [supabaseTown];
const query = new URLSearchParams(globalThis.location?.search);
const disabled = new Set(query.getAll("nomod"));
export const localExtensions = mods.filter(mod => !disabled.has(mod.id));
