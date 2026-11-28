import { CompanyTypeId, PixelAppearance } from './types';

// Offscreen 32x32 pixel sprite generator with crisp pixel-art shading & outlines

const spriteCache = new Map<string, HTMLCanvasElement>();

function px(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.floor(x), Math.floor(y), Math.floor(w), Math.floor(h));
}

function darken(hex: string, factor = 0.72): string {
  const clean = hex.replace('#', '');
  const r = Math.round(parseInt(clean.slice(0, 2), 16) * factor);
  const g = Math.round(parseInt(clean.slice(2, 4), 16) * factor);
  const b = Math.round(parseInt(clean.slice(4, 6), 16) * factor);
  return `rgb(${r},${g},${b})`;
}

export type CharPose = 'idle' | 'walk' | 'work' | 'rest';

const DEFAULT_APPEARANCE: PixelAppearance = {
  skin: '#f6d0b1',
  hair: '#2b2118',
  hairStyle: 0,
  shirt: '#2563eb',
  accent: '#f59e0b',
  glasses: false,
  hat: false,
};

export function getCharacterSprite(
  rawAppearance: PixelAppearance | undefined,
  pose: CharPose,
  frame: 0 | 1,
  isFounder: boolean,
  facingLeft: boolean,
  tired: boolean,
): HTMLCanvasElement {
  const appearance: PixelAppearance = {
    skin: rawAppearance?.skin || DEFAULT_APPEARANCE.skin,
    hair: rawAppearance?.hair || DEFAULT_APPEARANCE.hair,
    hairStyle: rawAppearance?.hairStyle ?? DEFAULT_APPEARANCE.hairStyle,
    shirt: rawAppearance?.shirt || DEFAULT_APPEARANCE.shirt,
    accent: rawAppearance?.accent || DEFAULT_APPEARANCE.accent,
    glasses: Boolean(rawAppearance?.glasses),
    hat: Boolean(rawAppearance?.hat),
  };
  const key = `${appearance.skin}_${appearance.hair}_${appearance.hairStyle}_${appearance.shirt}_${appearance.accent}_${appearance.glasses ? 1 : 0}_${appearance.hat ? 1 : 0}_${pose}_${frame}_${isFounder ? 1 : 0}_${facingLeft ? 1 : 0}_${tired ? 1 : 0}`;
  const cached = spriteCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  if (facingLeft) {
    ctx.translate(32, 0);
    ctx.scale(-1, 1);
  }

  const outline = '#1e1b18';
  const skinDark = darken(appearance.skin, 0.85);
  const hairDark = darken(appearance.hair, 0.7);
  const shirtDark = darken(appearance.shirt, 0.75);
  const pants = '#2c3444';
  const pantsDark = '#1c222e';
  const bob = pose === 'walk' && frame === 1 ? -1 : pose === 'work' && frame === 1 ? 1 : 0;

  // Ground drop shadow
  px(ctx, 9, 29, 14, 2, 'rgba(20, 18, 16, 0.28)');

  // Legs / Shoes
  if (pose === 'work') {
    // Seated legs tucked
    px(ctx, 11, 24, 4, 5, pants);
    px(ctx, 17, 24, 4, 5, pantsDark);
    px(ctx, 10, 28, 5, 2, outline);
    px(ctx, 17, 28, 5, 2, outline);
  } else if (pose === 'walk') {
    const leftY = frame === 0 ? 24 : 23;
    const rightY = frame === 0 ? 23 : 24;
    px(ctx, 11, leftY, 4, 6, pants);
    px(ctx, 17, rightY, 4, 6, pantsDark);
    px(ctx, 10, leftY + 5, 5, 2, outline);
    px(ctx, 17, rightY + 5, 5, 2, outline);
  } else {
    px(ctx, 11, 24, 4, 5, pants);
    px(ctx, 17, 24, 4, 5, pantsDark);
    px(ctx, 10, 28, 5, 2, outline);
    px(ctx, 17, 28, 5, 2, outline);
  }

  // Torso outline + shirt (32x32 detail)
  const torsoY = 16 + bob;
  px(ctx, 9, torsoY - 1, 14, 9, outline);
  px(ctx, 10, torsoY, 12, 7, appearance.shirt);
  px(ctx, 10, torsoY + 5, 12, 2, shirtDark);
  // Collar / tie / accent stripe
  px(ctx, 14, torsoY, 4, 2, '#fdfbf7');
  px(ctx, 15, torsoY + 2, 2, 4, appearance.accent);

  // Arms
  if (pose === 'work') {
    // Arms typing / crafting forward
    const armOffset = frame === 0 ? 0 : -1;
    px(ctx, 7, torsoY + 1, 3, 5, outline);
    px(ctx, 8, torsoY + 2, 2, 3, appearance.shirt);
    px(ctx, 8, torsoY + 5 + armOffset, 2, 2, appearance.skin);

    px(ctx, 22, torsoY + 1, 3, 5, outline);
    px(ctx, 22, torsoY + 2, 2, 3, shirtDark);
    px(ctx, 22, torsoY + 4 - armOffset, 2, 2, appearance.skin);
  } else {
    const swing = pose === 'walk' ? (frame === 0 ? 1 : -1) : 0;
    px(ctx, 7, torsoY + 1 + swing, 3, 6, outline);
    px(ctx, 8, torsoY + 2 + swing, 2, 4, appearance.shirt);
    px(ctx, 8, torsoY + 6 + swing, 2, 1, appearance.skin);

    px(ctx, 22, torsoY + 1 - swing, 3, 6, outline);
    px(ctx, 22, torsoY + 2 - swing, 2, 4, shirtDark);
    px(ctx, 22, torsoY + 6 - swing, 2, 1, appearance.skin);
  }

  // Head (large chibi 16-bit proportion: 14x11)
  const headY = 5 + bob;
  px(ctx, 8, headY - 1, 16, 12, outline);
  px(ctx, 9, headY, 14, 10, appearance.skin);
  // Subtle cheek/chin shading
  px(ctx, 9, headY + 8, 14, 2, skinDark);
  px(ctx, 10, headY + 7, 2, 1, '#f4978e');
  px(ctx, 20, headY + 7, 2, 1, '#f4978e');

  // Eyes & Expression
  if (pose === 'rest') {
    // Closed peaceful eyes
    px(ctx, 11, headY + 6, 3, 1, outline);
    px(ctx, 18, headY + 6, 3, 1, outline);
  } else {
    px(ctx, 12, headY + 5, 2, 2, outline);
    px(ctx, 18, headY + 5, 2, 2, outline);
    // Eye highlights
    px(ctx, 12, headY + 5, 1, 1, '#ffffff');
    px(ctx, 18, headY + 5, 1, 1, '#ffffff');
    if (tired) {
      // Under-eye bags
      px(ctx, 11, headY + 7, 3, 1, '#94a3b8');
      px(ctx, 18, headY + 7, 3, 1, '#94a3b8');
    }
  }

  // Glasses
  if (appearance.glasses) {
    px(ctx, 10, headY + 4, 5, 4, 'rgba(255,255,255,0.25)');
    px(ctx, 17, headY + 4, 5, 4, 'rgba(255,255,255,0.25)');
    px(ctx, 10, headY + 4, 5, 1, '#334155');
    px(ctx, 17, headY + 4, 5, 1, '#334155');
    px(ctx, 15, headY + 5, 2, 1, '#334155');
  }

  // Hair styles (6 variants)
  const hs = appearance.hairStyle % 6;
  px(ctx, 8, headY - 2, 16, 4, outline);
  px(ctx, 9, headY - 1, 14, 4, appearance.hair);
  px(ctx, 11, headY - 1, 8, 1, darken(appearance.hair, 1.3));
  if (hs === 0) {
    // Short neat crop
    px(ctx, 9, headY + 2, 3, 2, appearance.hair);
    px(ctx, 20, headY + 2, 3, 2, hairDark);
  } else if (hs === 1) {
    // Spiky startup hair
    px(ctx, 10, headY - 3, 3, 2, appearance.hair);
    px(ctx, 15, headY - 4, 3, 3, appearance.hair);
    px(ctx, 20, headY - 3, 2, 2, hairDark);
    px(ctx, 9, headY + 2, 2, 3, appearance.hair);
    px(ctx, 21, headY + 2, 2, 3, hairDark);
  } else if (hs === 2) {
    // Bob cut
    px(ctx, 8, headY + 1, 2, 9, appearance.hair);
    px(ctx, 22, headY + 1, 2, 9, hairDark);
    px(ctx, 10, headY + 2, 12, 2, appearance.hair);
  } else if (hs === 3) {
    // Long / side-swept
    px(ctx, 7, headY + 1, 3, 11, appearance.hair);
    px(ctx, 22, headY + 1, 3, 11, hairDark);
    px(ctx, 12, headY + 2, 6, 2, appearance.hair);
  } else if (hs === 4) {
    // Pompadour / energetic
    px(ctx, 10, headY - 3, 12, 3, appearance.hair);
    px(ctx, 9, headY + 1, 2, 3, hairDark);
    px(ctx, 21, headY + 1, 2, 3, hairDark);
  } else {
    // Side part
    px(ctx, 9, headY + 1, 5, 3, appearance.hair);
    px(ctx, 17, headY + 1, 6, 2, hairDark);
  }

  // Founder golden star crown OR optional hat
  if (isFounder) {
    px(ctx, 11, headY - 5, 10, 3, outline);
    px(ctx, 12, headY - 4, 8, 2, '#f59e0b');
    px(ctx, 12, headY - 5, 2, 1, '#fde047');
    px(ctx, 15, headY - 6, 2, 2, '#fde047');
    px(ctx, 18, headY - 5, 2, 1, '#fde047');
  } else if (appearance.hat) {
    px(ctx, 8, headY - 4, 16, 4, outline);
    px(ctx, 9, headY - 3, 14, 3, appearance.accent);
    px(ctx, 7, headY - 1, 18, 2, darken(appearance.accent, 0.8));
  }

  // Tired sweat drop
  if (tired && pose !== 'rest') {
    px(ctx, 25, headY + 2 + frame, 2, 3, '#38bdf8');
    px(ctx, 25, headY + 1 + frame, 1, 1, '#e0f2fe');
  }

  spriteCache.set(key, canvas);
  return canvas;
}

// Detailed 32x32+ furniture pieces tailored per company type
export function drawDeskStation(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  companyType: CompanyTypeId,
  active: boolean,
  tick: number,
) {
  const ox = Math.floor(x);
  const oy = Math.floor(y);
  const ink = '#1e1b18';

  if (companyType === 'saas') {
    // Standing / modern wooden tech desk (36x22)
    px(ctx, ox, oy + 10, 36, 10, ink);
    px(ctx, ox + 1, oy + 11, 34, 6, '#e2c499');
    px(ctx, ox + 1, oy + 17, 34, 2, '#b99364');
    // Desk legs
    px(ctx, ox + 2, oy + 19, 3, 5, '#475569');
    px(ctx, ox + 31, oy + 19, 3, 5, '#475569');
    // Dual monitors
    px(ctx, ox + 4, oy, 13, 10, ink);
    px(ctx, ox + 5, oy + 1, 11, 8, active ? '#1d4ed8' : '#334155');
    if (active) {
      const lineShift = Math.floor(tick / 12) % 3;
      px(ctx, ox + 6, oy + 2 + lineShift, 6, 1, '#93c5fd');
      px(ctx, ox + 6, oy + 5, 8, 1, '#34d399');
      px(ctx, ox + 6, oy + 7, 5, 1, '#fbbf24');
    }
    px(ctx, ox + 9, oy + 10, 3, 2, '#64748b');

    // Secondary vertical monitor
    px(ctx, ox + 19, oy + 1, 10, 9, ink);
    px(ctx, ox + 20, oy + 2, 8, 7, active ? '#0f172a' : '#475569');
    if (active) {
      px(ctx, ox + 21, oy + 3, 5, 1, '#38bdf8');
      px(ctx, ox + 21, oy + 5, 4, 1, '#f472b6');
    }
    // Coffee mug
    px(ctx, ox + 30, oy + 8, 4, 4, ink);
    px(ctx, ox + 31, oy + 9, 2, 2, '#f97316');
  } else if (companyType === 'food') {
    // Open kitchen prep / cooking counter (36x22)
    px(ctx, ox, oy + 9, 36, 12, ink);
    px(ctx, ox + 1, oy + 10, 34, 4, '#f8fafc'); // stainless counter top
    px(ctx, ox + 1, oy + 14, 34, 6, '#b45309'); // warm wooden front
    px(ctx, ox + 4, oy + 15, 28, 4, '#92400e');
    // Steaming pot & cutting board
    px(ctx, ox + 5, oy + 3, 11, 8, ink);
    px(ctx, ox + 6, oy + 4, 9, 6, '#94a3b8');
    px(ctx, ox + 7, oy + 5, 7, 2, '#f59e0b'); // broth / curry
    if (active) {
      const steam = Math.floor(tick / 10) % 3;
      px(ctx, ox + 8, oy - steam, 2, 2, 'rgba(255,255,255,0.85)');
      px(ctx, ox + 12, oy - 1 - ((steam + 1) % 3), 2, 2, 'rgba(255,255,255,0.75)');
    }
    // Cutting board & ingredients
    px(ctx, ox + 19, oy + 7, 13, 5, '#d97706');
    px(ctx, ox + 21, oy + 8, 3, 2, '#ef4444');
    px(ctx, ox + 26, oy + 8, 4, 2, '#22c55e');
  } else if (companyType === 'media') {
    // Video editing & streaming desk with ring light (36x22)
    px(ctx, ox, oy + 10, 36, 10, ink);
    px(ctx, ox + 1, oy + 11, 34, 6, '#334155');
    px(ctx, ox + 1, oy + 17, 34, 2, '#1e293b');
    px(ctx, ox + 2, oy + 19, 3, 5, '#0f172a');
    px(ctx, ox + 31, oy + 19, 3, 5, '#0f172a');
    // Wide editing monitor with timeline bars
    px(ctx, ox + 4, oy + 1, 18, 10, ink);
    px(ctx, ox + 5, oy + 2, 16, 8, active ? '#1e1b4b' : '#475569');
    if (active) {
      px(ctx, ox + 6, oy + 3, 14, 3, '#e11d48');
      px(ctx, ox + 6, oy + 7, 7, 2, '#38bdf8');
      px(ctx, ox + 14, oy + 7, 5, 2, '#facc15');
    }
    // Studio mic + ring light
    px(ctx, ox + 25, oy + 1, 7, 7, active ? '#fef08a' : '#cbd5e1');
    px(ctx, ox + 27, oy + 3, 3, 3, '#1e293b');
    px(ctx, ox + 28, oy + 8, 2, 4, '#64748b');
  } else {
    // EC Craft workbench + shipping parcels (36x22)
    px(ctx, ox, oy + 10, 36, 10, ink);
    px(ctx, ox + 1, oy + 11, 34, 6, '#d6b48c');
    px(ctx, ox + 1, oy + 17, 34, 2, '#a67c52');
    px(ctx, ox + 2, oy + 19, 3, 5, '#57534e');
    px(ctx, ox + 31, oy + 19, 3, 5, '#57534e');
    // Prototype box + tape + laptop
    px(ctx, ox + 4, oy + 2, 12, 9, ink);
    px(ctx, ox + 5, oy + 3, 10, 7, '#d97706');
    px(ctx, ox + 5, oy + 6, 10, 1, '#fef3c7'); // packing tape
    // Product laptop
    px(ctx, ox + 19, oy + 3, 13, 8, ink);
    px(ctx, ox + 20, oy + 4, 11, 6, active ? '#059669' : '#475569');
    if (active) {
      px(ctx, ox + 22, oy + 5, 7, 2, '#a7f3d0');
      px(ctx, ox + 22, oy + 8, 5, 1, '#fde047');
    }
  }
}

export function drawOfficeBackdrop(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  companyType: CompanyTypeId,
  officeLevel: 1 | 2 | 3,
  monthProgress: number, // 0..1
  tick: number,
) {
  const ceilingH = 14;
  const wallH = 74;

  // Sky color inside windows shifts gently from bright morning -> afternoon -> cozy dusk
  const skyColor =
    monthProgress < 0.55
      ? '#7dd3fc'
      : monthProgress < 0.82
        ? '#fdba74'
        : '#312e81';

  // Palette per company type
  const palettes: Record<
    CompanyTypeId,
    {
      ceiling: string;
      wall: string;
      wallTrim: string;
      floorA: string;
      floorB: string;
      rug: string;
      accent: string;
    }
  > = {
    saas: {
      ceiling: '#cbd5e1',
      wall: '#e2e8f0',
      wallTrim: '#94a3b8',
      floorA: '#efe3cf',
      floorB: '#e6d6bc',
      rug: '#dbeafe',
      accent: '#2563eb',
    },
    food: {
      ceiling: '#78350f',
      wall: '#fef3c7',
      wallTrim: '#b45309',
      floorA: '#f5e1c8',
      floorB: '#ebd0ae',
      rug: '#fde68a',
      accent: '#d97706',
    },
    media: {
      ceiling: '#0f172a',
      wall: '#334155',
      wallTrim: '#1e293b',
      floorA: '#475569',
      floorB: '#3e4c5e',
      rug: '#4c1d95',
      accent: '#e11d48',
    },
    ec: {
      ceiling: '#d1fae5',
      wall: '#ecfdf5',
      wallTrim: '#047857',
      floorA: '#e8e2d5',
      floorB: '#dcd4c4',
      rug: '#d1fae5',
      accent: '#059669',
    },
  };

  const pal = palettes[companyType];

  // Floor checkerboard / plank grid (16px tiles) filling entire height
  for (let y = wallH; y < height; y += 16) {
    for (let x = 0; x < width; x += 16) {
      const alt = ((Math.floor(x / 16) + Math.floor(y / 16)) % 2) === 0;
      px(ctx, x, y, 16, 16, alt ? pal.floorA : pal.floorB);
    }
  }

  // Center rug for level 2+
  if (officeLevel >= 2) {
    const rugH = Math.min(124, Math.max(76, height - wallH - 58));
    px(ctx, 20, wallH + 14, width - 40, rugH, pal.rug);
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 2;
    ctx.strokeRect(22, wallH + 16, width - 44, rugH - 4);
  }

  // Ceiling beam + Back wall
  px(ctx, 0, 0, width, ceilingH, pal.ceiling);
  px(ctx, 0, ceilingH - 2, width, 2, '#1e1b18');
  px(ctx, 0, ceilingH, width, wallH - ceilingH, pal.wall);
  px(ctx, 0, wallH - 5, width, 5, pal.wallTrim);
  px(ctx, 0, wallH, width, 2, '#1e1b18');

  // Subtle hanging pendant lights along ceiling
  for (const lx of [56, 120, 184]) {
    px(ctx, lx, ceilingH, 2, 5, '#1e1b18');
    px(ctx, lx - 4, ceilingH + 5, 10, 3, '#1e1b18');
    px(ctx, lx - 3, ceilingH + 6, 8, 2, '#fde68a');
  }

  // Windows strictly inside safe left/middle zone [28 .. width - 78] so they NEVER overlap wall props
  const windowCount = officeLevel === 1 ? 2 : 3;
  const winW = officeLevel === 1 ? 38 : 34;
  const safeLeft = officeLevel >= 2 ? 32 : 20;
  const safeRight = width - 76;
  const availSpan = Math.max(winW, safeRight - safeLeft);
  const stepX = windowCount > 1 ? Math.floor((availSpan - winW) / (windowCount - 1)) : 0;

  for (let i = 0; i < windowCount; i++) {
    const wx = safeLeft + i * stepX;
    const wy = ceilingH + 14;
    px(ctx, wx - 2, wy - 2, winW + 4, 30, '#1e1b18');
    px(ctx, wx, wy, winW, 26, skyColor);
    // City skyline silhouettes inside window
    px(ctx, wx + 3, wy + 15, 7, 11, '#475569');
    px(ctx, wx + 13, wy + 10, 9, 16, '#334155');
    px(ctx, wx + 24, wy + 17, 7, 9, '#64748b');
    // Window mullion bars
    px(ctx, wx + Math.floor(winW / 2) - 1, wy, 2, 26, '#f8fafc');
    px(ctx, wx, wy + 13, winW, 2, '#f8fafc');
  }

  // Company-specific wall decor props (anchored cleanly on right edge [width - 66 .. width - 14])
  if (companyType === 'saas') {
    const bx = width - 62;
    const by = ceilingH + 13;
    px(ctx, bx, by, 50, 30, '#1e1b18');
    px(ctx, bx + 2, by + 2, 46, 26, '#ffffff');
    px(ctx, bx + 5, by + 5, 8, 6, '#fde047');
    px(ctx, bx + 15, by + 5, 8, 6, '#93c5fd');
    px(ctx, bx + 25, by + 5, 8, 6, '#86efac');
    px(ctx, bx + 5, by + 14, 16, 6, '#fca5a5');
    px(ctx, bx + 24, by + 14, 14, 6, '#ddd6fe');
    // Server rack (left corner)
    if (officeLevel >= 2) {
      px(ctx, 8, wallH - 36, 18, 36, '#1e1b18');
      px(ctx, 10, wallH - 34, 14, 32, '#1e293b');
      const blink = Math.floor(tick / 15) % 2 === 0;
      px(ctx, 12, wallH - 28, 3, 2, blink ? '#22c55e' : '#14532d');
      px(ctx, 17, wallH - 28, 3, 2, '#38bdf8');
      px(ctx, 12, wallH - 20, 3, 2, '#22c55e');
      px(ctx, 17, wallH - 20, 3, 2, blink ? '#f59e0b' : '#78350f');
    }
  } else if (companyType === 'food') {
    for (let nx = 8; nx < width - 16; nx += 28) {
      px(ctx, nx, ceilingH, 24, 14, '#9a3412');
      px(ctx, nx + 2, ceilingH + 2, 20, 10, '#c2410c');
      px(ctx, nx + 8, ceilingH + 5, 8, 4, '#fef3c7');
    }
    const bx = width - 62;
    const by = ceilingH + 17;
    px(ctx, bx, by, 50, 26, '#78350f');
    px(ctx, bx + 2, by + 2, 46, 22, '#14532d');
    px(ctx, bx + 6, by + 6, 24, 2, '#fef3c7');
    px(ctx, bx + 6, by + 11, 34, 2, '#fde047');
    px(ctx, bx + 6, by + 16, 20, 2, '#f8fafc');
  } else if (companyType === 'media') {
    const bx = width - 64;
    const by = ceilingH + 16;
    px(ctx, bx, by, 54, 20, '#0f172a');
    const pulse = Math.floor(tick / 20) % 2 === 0;
    px(ctx, bx + 2, by + 2, 50, 16, pulse ? '#e11d48' : '#9f1239');
    px(ctx, bx + 8, by + 7, 38, 6, '#fff1f2');
    // Acoustic foam tile
    px(ctx, 8, ceilingH + 16, 18, 18, '#1e293b');
    px(ctx, 10, ceilingH + 18, 6, 6, '#475569');
    px(ctx, 18, ceilingH + 26, 6, 6, '#475569');
  } else {
    const bx = width - 62;
    const by = ceilingH + 14;
    px(ctx, bx, by, 50, 28, '#78350f');
    px(ctx, bx + 2, by + 2, 46, 24, '#d6b48c');
    px(ctx, bx + 6, by + 6, 9, 9, '#059669');
    px(ctx, bx + 19, by + 6, 9, 9, '#f59e0b');
    px(ctx, bx + 32, by + 6, 9, 9, '#3b82f6');
    // Stacked boxes on floor corner
    px(ctx, 8, wallH + 4, 18, 14, '#1e1b18');
    px(ctx, 9, wallH + 5, 16, 12, '#d97706');
    px(ctx, 9, wallH + 10, 16, 2, '#fef3c7');
  }

  // Potted office plants & cozy lounge table in lower area when viewport is tall
  const drawPlant = (x: number, y: number) => {
    px(ctx, x + 3, y + 10, 10, 8, '#1e1b18');
    px(ctx, x + 4, y + 11, 8, 6, '#c2410c');
    px(ctx, x + 2, y + 3, 12, 8, '#15803d');
    px(ctx, x + 4, y + 1, 8, 6, '#22c55e');
    px(ctx, x + 6, y + 3, 3, 3, '#86efac');
  };
  drawPlant(width - 24, wallH + 4);
  if (height >= 230) {
    // Cozy coffee/break counter or bookshelf near bottom-left so tall mobile view feels lush
    const ly = height - 46;
    drawPlant(8, ly + 10);
    px(ctx, 30, ly + 10, 42, 16, '#1e1b18');
    px(ctx, 31, ly + 11, 40, 10, '#d6b48c');
    px(ctx, 31, ly + 21, 40, 4, '#a67c52');
    // Coffee pot / magazine stack on break table
    px(ctx, 36, ly + 5, 8, 7, '#1e1b18');
    px(ctx, 37, ly + 6, 6, 5, '#475569');
    px(ctx, 50, ly + 8, 14, 5, '#f59e0b');
    px(ctx, 52, ly + 9, 10, 3, '#fef3c7');
  }
}
