const fs = require('fs');
const path = require('path');

const OUT = path.join(__dirname, '..', 'public', 'static', 'placeholders');

const PALETTES = {
  mint: { accent: '#56766C', accent2: '#A3BFB3', soft: '#E5ECE7', wall: '#F2EEE7', wall2: '#E5DFD4', floor: '#C9B394', floor2: '#B79F7F', ink: '#2E3532', pop: '#C98466', wood: '#97704F', sky: '#DCE7E8' },
  coral: { accent: '#AD6E59', accent2: '#E1B6A4', soft: '#F3E6DF', wall: '#F5EEE8', wall2: '#EADDD3', floor: '#CDB59C', floor2: '#BBA083', ink: '#3B2C27', pop: '#56766C', wood: '#97704F', sky: '#F0E2D9' },
};

const LIGHT = `
  <defs>
    <linearGradient id="fall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".10"/></linearGradient>
    <radialGradient id="glow" cx=".78" cy=".2" r=".75"><stop offset="0" stop-color="#FFF6E5" stop-opacity=".38"/><stop offset="1" stop-color="#FFF6E5" stop-opacity="0"/></radialGradient>
    <radialGradient id="vig" cx=".5" cy=".46" r=".78"><stop offset=".62" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#1E1A16" stop-opacity=".16"/></radialGradient>
  </defs>
  <rect width="480" height="300" fill="url(#glow)"/>
  <rect width="480" height="300" fill="url(#fall)"/>
  <rect width="480" height="300" fill="url(#vig)"/>`;

const skyline = (p, x, y, w, h) => `
  <g clip-path="url(#win)">
    <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${p.sky}"/>
    <circle cx="${x + w * 0.78}" cy="${y + h * 0.28}" r="${h * 0.12}" fill="#FFF6D8"/>
    <path d="M${x} ${y + h} V${y + h * 0.72} h${w * 0.12} V${y + h * 0.6} h${w * 0.1} V${y + h * 0.78} h${w * 0.08} V${y + h * 0.52} h${w * 0.05} l${w * 0.04} ${-h * 0.32} l${w * 0.04} ${h * 0.32} h${w * 0.05} V${y + h * 0.7} h${w * 0.14} V${y + h * 0.58} h${w * 0.1} V${y + h * 0.8} h${w * 0.08} V${y + h}Z" fill="${p.accent}" opacity=".28"/>
    <path d="M${x + w * 0.4} ${y + h * 0.2} l${w * 0.03} ${h * 0.1} h${-w * 0.06}Z" fill="${p.accent}" opacity=".28"/>
  </g>`;

const plant = (p, x, y, s = 1) => `
  <g transform="translate(${x} ${y}) scale(${s})">
    <path d="M0 0 C-18 -30 -26 -52 -10 -70 C-6 -48 0 -30 0 0Z" fill="${p.accent}"/>
    <path d="M0 0 C14 -26 30 -40 30 -64 C14 -50 4 -30 0 0Z" fill="${p.accent2}"/>
    <path d="M0 0 C-4 -30 2 -60 10 -82 C14 -56 8 -28 0 0Z" fill="${p.accent}" opacity=".85"/>
    <path d="M-16 0 h32 l-5 28 h-22Z" fill="${p.pop}"/>
  </g>`;

const scenes = {
  bedroom: (p) => `
    <rect width="480" height="300" fill="${p.wall}"/>
    <rect y="214" width="480" height="86" fill="${p.floor}"/>
    <path d="M0 214 H480" stroke="${p.floor2}" stroke-width="4"/>
    <clipPath id="win"><rect x="300" y="44" width="128" height="104" rx="6"/></clipPath>
    ${skyline(p, 300, 44, 128, 104)}
    <rect x="300" y="44" width="128" height="104" rx="6" fill="none" stroke="#fff" stroke-width="8"/>
    <path d="M364 44 V148" stroke="#fff" stroke-width="6"/>
    <rect x="292" y="148" width="144" height="8" rx="3" fill="${p.wall2}"/>
    <rect x="60" y="104" width="196" height="88" rx="16" fill="${p.accent}"/>
    <rect x="44" y="176" width="228" height="56" rx="10" fill="#fff"/>
    <rect x="44" y="196" width="228" height="40" rx="10" fill="${p.accent2}"/>
    <path d="M44 206 H272" stroke="${p.accent}" stroke-width="3" opacity=".35"/>
    <rect x="72" y="150" width="70" height="36" rx="12" fill="#fff"/>
    <rect x="152" y="150" width="70" height="36" rx="12" fill="#fff"/>
    <rect x="52" y="236" width="10" height="18" fill="${p.wood}"/><rect x="254" y="236" width="10" height="18" fill="${p.wood}"/>
    <rect x="280" y="190" width="54" height="56" rx="6" fill="${p.wood}"/>
    <rect x="286" y="210" width="42" height="4" rx="2" fill="${p.wall}" opacity=".6"/>
    <path d="M296 190 l8 -34 h22 l8 34Z" fill="${p.pop}"/>
    <rect x="312" y="156" width="4" height="34" fill="${p.ink}" opacity=".5"/>
    <ellipse cx="160" cy="276" rx="150" ry="14" fill="${p.soft}"/>
    ${plant(p, 446, 246, 0.9)}`,

  living: (p) => `
    <rect width="480" height="300" fill="${p.wall}"/>
    <rect y="218" width="480" height="82" fill="${p.floor}"/>
    <path d="M0 218 H480" stroke="${p.floor2}" stroke-width="4"/>
    <rect x="96" y="46" width="108" height="76" rx="4" fill="#fff"/>
    <rect x="104" y="54" width="92" height="60" fill="${p.soft}"/>
    <circle cx="132" cy="84" r="16" fill="${p.accent2}"/><path d="M104 114 l34 -30 l26 22 l14 -10 l18 18Z" fill="${p.accent}"/>
    <rect x="226" y="62" width="60" height="44" rx="4" fill="#fff"/><rect x="232" y="68" width="48" height="32" fill="${p.pop}" opacity=".75"/>
    <rect x="60" y="150" width="270" height="70" rx="20" fill="${p.accent}"/>
    <rect x="44" y="176" width="302" height="56" rx="18" fill="${p.accent}"/>
    <rect x="70" y="180" width="124" height="34" rx="10" fill="${p.accent2}" opacity=".55"/>
    <rect x="200" y="180" width="124" height="34" rx="10" fill="${p.accent2}" opacity=".55"/>
    <rect x="84" y="152" width="40" height="34" rx="10" fill="${p.pop}"/>
    <rect x="270" y="152" width="40" height="34" rx="10" fill="#fff"/>
    <rect x="58" y="232" width="10" height="16" fill="${p.ink}" opacity=".6"/><rect x="322" y="232" width="10" height="16" fill="${p.ink}" opacity=".6"/>
    <ellipse cx="200" cy="274" rx="170" ry="16" fill="${p.soft}"/>
    <rect x="150" y="246" width="110" height="10" rx="5" fill="${p.wood}"/>
    <rect x="160" y="256" width="6" height="18" fill="${p.wood}"/><rect x="244" y="256" width="6" height="18" fill="${p.wood}"/>
    <circle cx="190" cy="240" r="8" fill="#fff"/>
    <path d="M396 250 V96" stroke="${p.ink}" stroke-width="4" opacity=".7"/>
    <path d="M372 96 h48 l-10 -34 h-28Z" fill="#FFF6D8" stroke="${p.wood}" stroke-width="3"/>
    <ellipse cx="396" cy="252" rx="22" ry="5" fill="${p.ink}" opacity=".5"/>
    ${plant(p, 450, 248, 1)}`,

  kitchen: (p) => `
    <rect width="480" height="300" fill="${p.wall}"/>
    <rect y="230" width="480" height="70" fill="${p.floor}"/>
    <g fill="#fff" stroke="${p.wall2}" stroke-width="3">
      <rect x="30" y="40" width="88" height="70" rx="6"/><rect x="122" y="40" width="88" height="70" rx="6"/>
      <rect x="330" y="40" width="88" height="70" rx="6"/>
    </g>
    <path d="M60 76 h28 M152 76 h28 M360 76 h28" stroke="${p.ink}" stroke-width="4" stroke-linecap="round" opacity=".5"/>
    <clipPath id="win"><rect x="226" y="44" width="92" height="74" rx="6"/></clipPath>
    ${skyline(p, 226, 44, 92, 74)}
    <rect x="226" y="44" width="92" height="74" rx="6" fill="none" stroke="#fff" stroke-width="6"/>
    <path d="M18 150 H430" stroke="${p.accent2}" stroke-width="40" opacity=".35"/>
    <g opacity=".5" stroke="#fff" stroke-width="2"><path d="M18 140 H430 M18 160 H430"/><path d="M60 130 V170 M110 130 V170 M160 130 V170 M210 130 V170 M260 130 V170 M310 130 V170 M360 130 V170 M410 130 V170"/></g>
    <rect x="18" y="168" width="412" height="12" rx="3" fill="${p.ink}" opacity=".8"/>
    <rect x="18" y="180" width="412" height="56" fill="${p.accent}"/>
    <g stroke="#fff" stroke-width="3" opacity=".6"><path d="M120 184 V232 M222 184 V232 M326 184 V232"/></g>
    <g fill="#fff"><circle cx="70" cy="208" r="3"/><circle cx="170" cy="208" r="3"/><circle cx="274" cy="208" r="3"/><circle cx="378" cy="208" r="3"/></g>
    <rect x="250" y="160" width="62" height="10" rx="4" fill="#C9D3D2"/>
    <path d="M282 160 V146 q0 -8 10 -8" stroke="#9AA9A8" stroke-width="4" fill="none"/>
    <rect x="80" y="156" width="70" height="12" rx="3" fill="${p.ink}" opacity=".85"/>
    <circle cx="98" cy="162" r="5" fill="${p.pop}"/><circle cx="130" cy="162" r="5" fill="${p.pop}"/>
    <path d="M60 128 h110 l-18 -14 h-74Z" fill="#C9D3D2"/>
    <rect x="440" y="70" width="36" height="166" rx="6" fill="#fff" stroke="${p.wall2}" stroke-width="3"/>
    <path d="M448 120 H468" stroke="${p.wall2}" stroke-width="3"/><path d="M466 90 V110 M466 130 V160" stroke="${p.ink}" stroke-width="3" opacity=".5"/>
    <path d="M200 0 V30" stroke="${p.ink}" stroke-width="2" opacity=".6"/><path d="M184 44 a16 14 0 0 1 32 0Z" fill="${p.pop}"/>
    <rect x="356" y="148" width="18" height="22" rx="3" fill="${p.pop}"/><path d="M362 148 c-4 -14 6 -18 6 -26" stroke="${p.accent}" stroke-width="3" fill="none"/>`,

  bath: (p) => `
    <rect width="480" height="300" fill="${p.soft}"/>
    <g stroke="#fff" stroke-width="2" opacity=".9">
      ${Array.from({ length: 12 }, (_, i) => `<path d="M${i * 40 + 20} 0 V230"/>`).join('')}
      ${Array.from({ length: 6 }, (_, i) => `<path d="M0 ${i * 40 + 30} H480"/>`).join('')}
    </g>
    <rect y="230" width="480" height="70" fill="${p.wall2}"/>
    <rect x="140" y="40" width="120" height="96" rx="48" fill="#fff"/>
    <rect x="150" y="50" width="100" height="76" rx="38" fill="${p.sky}"/>
    <path d="M168 70 l20 -14 M178 88 l34 -24" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".8"/>
    <rect x="120" y="164" width="160" height="70" rx="8" fill="${p.accent}"/>
    <rect x="110" y="152" width="180" height="16" rx="6" fill="#fff"/>
    <path d="M200 152 V138 h14" stroke="#9AA9A8" stroke-width="5" fill="none"/>
    <path d="M200 176 V224" stroke="#fff" stroke-width="3" opacity=".5"/>
    <circle cx="190" cy="200" r="3" fill="#fff"/><circle cx="210" cy="200" r="3" fill="#fff"/>
    <rect x="330" y="96" width="70" height="8" rx="4" fill="${p.wood}"/>
    <rect x="340" y="104" width="50" height="78" rx="6" fill="${p.pop}"/>
    <path d="M340 160 H390" stroke="#fff" stroke-width="4" opacity=".7"/>
    ${plant(p, 70, 230, 0.9)}
    <rect x="300" y="180" width="18" height="30" rx="5" fill="#fff"/><rect x="304" y="172" width="10" height="10" rx="2" fill="${p.accent}"/>`,

  building: (p) => `
    <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.sky}"/><stop offset="1" stop-color="#FFF8EE"/></linearGradient></defs>
    <rect width="480" height="300" fill="url(#sky)"/>
    <circle cx="400" cy="62" r="26" fill="#FFF1C2"/>
    <rect y="248" width="480" height="52" fill="#E3D6BF"/>
    <rect y="244" width="480" height="8" fill="#CDBEA4"/>
    <rect x="110" y="70" width="260" height="178" fill="#EADBC0"/>
    <rect x="102" y="62" width="276" height="14" rx="2" fill="#D9C6A5"/>
    <g fill="#D9C6A5">${Array.from({ length: 12 }, (_, i) => `<rect x="${106 + i * 23}" y="48" width="14" height="16" rx="2"/>`).join('')}</g>
    ${[86, 124, 162].map((y) => [130, 190, 250, 310].map((x) => `
      <rect x="${x}" y="${y}" width="40" height="34" rx="3" fill="${p.accent}" opacity=".85"/>
      <path d="M${x + 4} ${y + 4} h32 v26 h-32Z" fill="none" stroke="#fff" stroke-width="1.5" opacity=".5"/>
      <path d="M${x + 4} ${y + 12} h32 M${x + 4} ${y + 20} h32 M${x + 12} ${y + 4} v26 M${x + 20} ${y + 4} v26 M${x + 28} ${y + 4} v26" stroke="#fff" stroke-width="1" opacity=".35"/>`).join('')).join('')}
    <rect x="220" y="208" width="40" height="40" rx="20" fill="${p.ink}" opacity=".85"/>
    <rect x="208" y="202" width="64" height="7" rx="2" fill="${p.pop}"/>
    <g transform="translate(60 248)">
      <path d="M0 0 V-120" stroke="#8A6A45" stroke-width="7"/>
      <path d="M0 -120 C-30 -130 -50 -110 -58 -96 C-36 -108 -16 -112 0 -120Z M0 -120 C30 -132 52 -112 58 -96 C36 -110 16 -112 0 -120Z M0 -120 C-16 -146 -38 -150 -50 -146 C-30 -138 -14 -132 0 -120Z M0 -120 C16 -148 40 -150 50 -144 C30 -138 14 -132 0 -120Z" fill="${p.accent}"/>
    </g>
    <g transform="translate(420 248) scale(.85)">
      <path d="M0 0 V-120" stroke="#8A6A45" stroke-width="7"/>
      <path d="M0 -120 C-30 -130 -50 -110 -58 -96 C-36 -108 -16 -112 0 -120Z M0 -120 C30 -132 52 -112 58 -96 C36 -110 16 -112 0 -120Z M0 -120 C-16 -146 -38 -150 -50 -146 C-30 -138 -14 -132 0 -120Z M0 -120 C16 -148 40 -150 50 -144 C30 -138 14 -132 0 -120Z" fill="${p.accent}"/>
    </g>`,
};

fs.mkdirSync(OUT, { recursive: true });
let n = 0;
for (const [tone, p] of Object.entries(PALETTES)) {
  for (const [name, draw] of Object.entries(scenes)) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 300" preserveAspectRatio="xMidYMid slice" role="img">${(draw(p) + LIGHT).replace(/\n\s*/g, '')}</svg>\n`;
    fs.writeFileSync(path.join(OUT, `${name}-${tone}.svg`), svg);
    n++;
  }
}
console.log(`wrote ${n} placeholders to ${path.relative(process.cwd(), OUT)}`);
