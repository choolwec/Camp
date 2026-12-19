// Writes team-cards.html: printable cards with each team code. Usage: node tools/team-cards.mjs  then print the page.
import { readFileSync, writeFileSync } from 'node:fs';
import { generateCodes, formatCode } from '../src/lib/teamcode.js';
const camp = JSON.parse(readFileSync(new URL('../src/content/camp.json', import.meta.url)));
const codes = generateCodes(camp.teamCodeSeed, camp.teams.map((t) => t.id), camp.codesPerTeam || 9);
const cards = codes.map((c) => { const t = camp.teams.find((x) => x.id === c.teamId); return `<div class="c" style="border-color:${t.colour}"><div class="s">${t.symbol}</div><div class="n">${t.name}</div><div class="k">${formatCode(c.code)}</div><div class="h">Type this code in the camp app to join your team</div></div>`; });
writeFileSync(new URL('../team-cards.html', import.meta.url), `<!doctype html><meta charset="utf-8"><title>Team code cards</title><style>body{font-family:Georgia,serif;margin:12mm}.g{display:grid;grid-template-columns:repeat(3,1fr);gap:6mm}.c{border:3px solid;border-radius:10px;padding:8mm;text-align:center;break-inside:avoid}.s{font-size:28px}.n{font-size:20px;font-weight:bold}.k{font:bold 28px monospace;letter-spacing:3px;margin:8px 0}.h{font-size:11px;color:#555}</style><h1>Higher Ground: team code cards</h1><div class="g">${cards.join('')}</div>`);
console.log(`team-cards.html: ${codes.length} cards`);
