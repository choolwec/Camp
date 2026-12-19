// Prints the value to put in src/content/camp.json as "leaderPinHash". Usage: node tools/leader-pin.mjs 4821
import { hashPin } from '../src/features/offline-share-logic.js';
const pin = process.argv[2];
if (!pin || pin.length < 4) { console.error('Usage: node tools/leader-pin.mjs <PIN of 4 or more digits>'); process.exit(1); }
console.log(await hashPin(pin));
