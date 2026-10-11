/** quick ziwei sanity check (engine only, no API) */
import { calculateZiwei } from "../engine/ziwei-engine";

const z = calculateZiwei(1990, 6, 15, 14, "남");
console.log("available:", z.available);
console.log("direction:", z.directionLabel, "| life:", z.lifePalaceGanzhi, "| ju:", z.fiveElementJu.name);
const lp = z.palaces[z.lifePalaceIdx];
console.log("life palace:", lp?.nameJa, lp?.branchHan, lp?.stars.map((s) => s.han).join("·"));
console.log("majorLuck first:", z.majorLuck[0]?.palaceName, z.majorLuck[0]?.startAge);
console.log("OK");
