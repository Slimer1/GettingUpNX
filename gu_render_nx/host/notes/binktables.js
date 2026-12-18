// Writes source/gu_bink_tables.h from the Bink decoder inside the game. Run in the decomp folder: node gu_render_nx/host/notes/binktables.js
const fs = require("fs"), b = fs.readFileSync("ghidra/default_xbe_image.bin"), B = 0x10000, u = a => b.readUInt32LE(a - B);
const list = (a, n, f, c) => { let s = ""; for (let i = 0; i < n; i++) s += (i % c ? " " : "\n    ") + f(a, i) + ","; return s; };
const by = (a, i) => b[a - B + i], dw = (a, i) => "0x" + u(a + i * 4).toString(16).padStart(6, "0"), all = [...Array(16).keys()];
const codes = 0x6c40e0, bits = [...b.subarray(0x6c44b8 - B, 0x6c44c8 - B)], n = bits.reduce((s, x) => s + (1 << x), 0);
let o = "// Tables of the Bink video format, taken from the game's own decoder by host/notes/binktables.js. Do not edit.\n#pragma once\n#include <stdint.h>\n";
o += `\nstatic const uint8_t s_codeBits[16] = { ${bits.join(", ")} };\n// 1 << bits entries per tree: length of the code in the high half, value in the low half\nstatic const uint8_t s_codes[${n}] = {${list(codes, n, by, 32)}\n};\n`;
o += `\nstatic const uint8_t s_scan[64] = {${list(0x6c6700, 64, by, 16)}\n};\n\nstatic const uint8_t s_patterns[16][64] = {${all.map(i => "\n{" + list(0x6c6748 + i * 64, 64, by, 16) + "\n},").join("")}\n};\n`;
for (const [name, a] of [["s_intra", 0x6c46c0], ["s_inter", 0x6c56e0]])
    o += `\nstatic const uint32_t ${name}[16][64] = {${all.map(i => "\n{" + list(a + i * 256, 64, dw, 8) + "\n},").join("")}\n};\n`;
fs.writeFileSync("gu_render_nx/source/gu_bink_tables.h", o);
