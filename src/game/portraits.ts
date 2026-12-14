import type { WitnessId } from './types.ts';

export function getWitnessPortraitSvg(id: WitnessId): string {
  switch (id) {
    case 'aria':
      return `<svg viewBox="0 0 220 260" xmlns="http://www.w3.org/2000/svg">
        <defs><radialGradient id="bg-aria" cx="50%" cy="38%" r="60%"><stop offset="0%" stop-color="#a78bfa" stop-opacity="0.28"/><stop offset="100%" stop-color="#0b101d" stop-opacity="0.96"/></radialGradient></defs>
        <rect width="220" height="260" rx="14" fill="url(#bg-aria)"/>
        <path d="M28 260 L46 176 L84 156 L136 156 L174 176 L192 260 Z" fill="#312e81" stroke="#a78bfa" stroke-width="2"/>
        <rect x="98" y="132" width="24" height="28" rx="8" fill="#d9b29a"/>
        <path d="M78 92 C78 60, 142 60, 142 92 L138 124 C135 140, 122 148, 110 148 C98 148, 85 140, 82 124 Z" fill="#e6c0a8"/>
        <path d="M70 118 C66 56, 152 52, 148 112 C142 84, 128 70, 106 72 C84 74, 76 92, 70 118 Z" fill="#1e1b4b"/>
        <ellipse cx="96" cy="106" rx="5.5" ry="3.8" fill="#1e1b4b"/><ellipse cx="124" cy="106" rx="5.5" ry="3.8" fill="#1e1b4b"/>
        <path d="M102 129 Q110 133 118 129" fill="none" stroke="#8c5a48" stroke-width="2" stroke-linecap="round"/>
      </svg>`;

    case 'vikram':
      return `<svg viewBox="0 0 220 260" xmlns="http://www.w3.org/2000/svg">
        <defs><radialGradient id="bg-vikram" cx="50%" cy="38%" r="60%"><stop offset="0%" stop-color="#10b981" stop-opacity="0.25"/><stop offset="100%" stop-color="#0b101d" stop-opacity="0.96"/></radialGradient></defs>
        <rect width="220" height="260" rx="14" fill="url(#bg-vikram)"/>
        <path d="M20 260 L36 174 L78 156 L142 156 L184 174 L200 260 Z" fill="#14332b" stroke="#10b981" stroke-width="2"/>
        <rect x="92" y="130" width="36" height="32" rx="6" fill="#a8795b"/>
        <path d="M74 90 C74 56, 146 56, 146 90 L144 126 C142 142, 128 150, 110 150 C92 150, 78 142, 76 126 Z" fill="#b8896a"/>
        <path d="M74 86 C74 54, 146 54, 146 86 L142 74 L110 68 L78 74 Z" fill="#1c1917"/>
        <path d="M84 122 Q110 132 136 122" fill="none" stroke="#1c1917" stroke-width="4" stroke-linecap="round"/>
        <circle cx="94" cy="107" r="3.5" fill="#0f172a"/><circle cx="126" cy="107" r="3.5" fill="#0f172a"/>
      </svg>`;

    case 'meera':
      return `<svg viewBox="0 0 220 260" xmlns="http://www.w3.org/2000/svg">
        <defs><radialGradient id="bg-meera" cx="50%" cy="38%" r="60%"><stop offset="0%" stop-color="#38bdf8" stop-opacity="0.26"/><stop offset="100%" stop-color="#0b101d" stop-opacity="0.96"/></radialGradient></defs>
        <rect width="220" height="260" rx="14" fill="url(#bg-meera)"/>
        <path d="M28 260 L44 176 L82 158 L138 158 L176 176 L192 260 Z" fill="#e2e8f0" stroke="#38bdf8" stroke-width="2"/>
        <path d="M84 158 L110 218 L136 158" fill="#0f172a"/>
        <rect x="97" y="132" width="26" height="30" rx="8" fill="#c69678"/>
        <path d="M76 92 C76 58, 144 58, 144 92 L140 124 C138 142, 124 150, 110 150 C96 150, 82 142, 80 124 Z" fill="#d4a486"/>
        <path d="M72 96 C70 54, 150 50, 148 96 C142 74, 128 66, 110 68 C90 66, 78 78, 72 96 Z" fill="#1e293b"/>
        <ellipse cx="95" cy="106" rx="5.5" ry="3.5" fill="#0f172a"/><ellipse cx="125" cy="106" rx="5.5" ry="3.5" fill="#0f172a"/>
        <path d="M101 131 Q110 134 119 131" fill="none" stroke="#7c4a38" stroke-width="2" stroke-linecap="round"/>
      </svg>`;

    case 'kabir':
      return `<svg viewBox="0 0 220 260" xmlns="http://www.w3.org/2000/svg">
        <defs><radialGradient id="bg-kabir" cx="50%" cy="38%" r="60%"><stop offset="0%" stop-color="#f59e0b" stop-opacity="0.25"/><stop offset="100%" stop-color="#0b101d" stop-opacity="0.96"/></radialGradient></defs>
        <rect width="220" height="260" rx="14" fill="url(#bg-kabir)"/>
        <path d="M26 260 L44 176 L82 158 L138 158 L176 176 L194 260 Z" fill="#1e293b" stroke="#f59e0b" stroke-width="2"/>
        <rect x="98" y="134" width="24" height="26" rx="6" fill="#b88463"/>
        <path d="M78 92 C78 58, 142 58, 142 92 L138 124 C134 140, 122 148, 110 148 C98 148, 86 140, 82 124 Z" fill="#c99573"/>
        <path d="M76 88 C78 54, 144 54, 144 88 C134 72, 118 70, 96 74 Z" fill="#111827"/>
        <circle cx="96" cy="106" r="3.5" fill="#0f172a"/><circle cx="124" cy="106" r="3.5" fill="#0f172a"/>
        <path d="M102 129 Q110 131 118 129" fill="none" stroke="#6b3e2e" stroke-width="2"/>
      </svg>`;

    case 'julian':
      return `<svg viewBox="0 0 220 260" xmlns="http://www.w3.org/2000/svg">
        <defs><radialGradient id="bg-julian" cx="50%" cy="38%" r="60%"><stop offset="0%" stop-color="#f43f5e" stop-opacity="0.28"/><stop offset="100%" stop-color="#0b101d" stop-opacity="0.96"/></radialGradient></defs>
        <rect width="220" height="260" rx="14" fill="url(#bg-julian)"/>
        <path d="M26 260 L44 174 L84 156 L136 156 L176 174 L194 260 Z" fill="#18181b" stroke="#f43f5e" stroke-width="2"/>
        <polygon points="104,174 116,174 113,220 107,220" fill="#e11d48"/>
        <rect x="98" y="132" width="24" height="28" rx="8" fill="#d9b6a3"/>
        <path d="M77 90 C77 58, 143 58, 143 90 L139 124 C136 140, 124 148, 110 148 C96 148, 84 140, 81 124 Z" fill="#e6c4b0"/>
        <path d="M76 90 C76 52, 144 52, 144 90 C138 72, 124 68, 110 68 C96 68, 82 72, 76 90 Z" fill="#09090b"/>
        <ellipse cx="95" cy="106" rx="5" ry="3" fill="#09090b"/><ellipse cx="125" cy="106" rx="5" ry="3" fill="#09090b"/>
        <path d="M100 131 Q112 128 121 133" fill="none" stroke="#881337" stroke-width="2"/>
      </svg>`;
  }
}
