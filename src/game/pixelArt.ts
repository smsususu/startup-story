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

// Office chair drawn behind desk (depth-sorted cleanly with seated employee)
export function drawOfficeChair(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  companyType: CompanyTypeId,
) {
  const ox = Math.floor(x) + 11;
  const oy = Math.floor(y) - 6;
  const ink = '#1e1b18';
  const chairColors: Record<CompanyTypeId, { main: string; shade: string }> = {
    saas: { main: '#3b82f6', shade: '#1d4ed8' },
    food: { main: '#d97706', shade: '#92400e' },
    media: { main: '#e11d48', shade: '#9f1239' },
    ec: { main: '#10b981', shade: '#047857' },
  };
  const c = chairColors[companyType];
  // Chair shadow
  px(ctx, ox + 1, oy + 12, 12, 3, 'rgba(30, 27, 24, 0.22)');
  // Backrest
  px(ctx, ox + 1, oy, 12, 7, ink);
  px(ctx, ox + 2, oy + 1, 10, 4, c.main);
  px(ctx, ox + 2, oy + 5, 10, 1, c.shade);
  // Seat cushion & base
  px(ctx, ox, oy + 7, 14, 5, ink);
  px(ctx, ox + 1, oy + 8, 12, 3, c.shade);
  px(ctx, ox + 6, oy + 12, 2, 2, '#475569');
}

// Detailed 36x24 furniture pieces tailored per company type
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

  // Soft floor contact shadow under every desk
  px(ctx, ox + 1, oy + 22, 34, 3, 'rgba(30, 27, 24, 0.24)');

  if (companyType === 'saas') {
    // Modern oak & steel tech desk (36x22)
    px(ctx, ox, oy + 10, 36, 10, ink);
    px(ctx, ox + 1, oy + 11, 34, 6, '#e8cda5');
    px(ctx, ox + 1, oy + 17, 34, 2, '#b99364');
    // Desk legs
    px(ctx, ox + 2, oy + 19, 3, 5, '#475569');
    px(ctx, ox + 31, oy + 19, 3, 5, '#475569');
    // Keyboard & mouse on desk surface
    px(ctx, ox + 10, oy + 13, 12, 3, '#334155');
    px(ctx, ox + 11, oy + 14, 10, 1, '#cbd5e1');
    px(ctx, ox + 24, oy + 13, 3, 3, '#475569');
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
      px(ctx, ox + 21, oy + 7, 6, 1, '#4ade80');
    }
    // Coffee mug
    px(ctx, ox + 30, oy + 8, 4, 4, ink);
    px(ctx, ox + 31, oy + 9, 2, 2, '#f97316');
  } else if (companyType === 'food') {
    // Open kitchen prep / cooking counter (36x22)
    px(ctx, ox, oy + 9, 36, 12, ink);
    px(ctx, ox + 1, oy + 10, 34, 4, '#f8fafc'); // stainless counter top
    px(ctx, ox + 1, oy + 14, 34, 6, '#b45309'); // warm cedar front
    px(ctx, ox + 4, oy + 15, 28, 4, '#92400e');
    // Steaming pot & cutting board
    px(ctx, ox + 5, oy + 3, 11, 8, ink);
    px(ctx, ox + 6, oy + 4, 9, 6, '#94a3b8');
    px(ctx, ox + 7, oy + 5, 7, 2, '#f59e0b'); // broth / curry
    if (active) {
      const steam = Math.floor(tick / 10) % 3;
      px(ctx, ox + 8, oy - steam, 2, 2, 'rgba(255,255,255,0.9)');
      px(ctx, ox + 12, oy - 1 - ((steam + 1) % 3), 2, 2, 'rgba(255,255,255,0.78)');
    }
    // Cutting board & ingredients
    px(ctx, ox + 19, oy + 7, 13, 5, '#d97706');
    px(ctx, ox + 21, oy + 8, 3, 2, '#ef4444');
    px(ctx, ox + 26, oy + 8, 4, 2, '#22c55e');
  } else if (companyType === 'media') {
    // Video editing & streaming desk with ring light (36x22)
    px(ctx, ox, oy + 10, 36, 10, ink);
    px(ctx, ox + 1, oy + 11, 34, 6, '#475569');
    px(ctx, ox + 1, oy + 17, 34, 2, '#1e293b');
    px(ctx, ox + 2, oy + 19, 3, 5, '#0f172a');
    px(ctx, ox + 31, oy + 19, 3, 5, '#0f172a');
    // Wide editing monitor with timeline bars
    px(ctx, ox + 4, oy + 1, 18, 10, ink);
    px(ctx, ox + 5, oy + 2, 16, 8, active ? '#1e1b4b' : '#475569');
    if (active) {
      const playhead = Math.floor(tick / 8) % 12;
      px(ctx, ox + 6, oy + 3, 14, 3, '#e11d48');
      px(ctx, ox + 6, oy + 7, 7, 2, '#38bdf8');
      px(ctx, ox + 14, oy + 7, 5, 2, '#facc15');
      px(ctx, ox + 6 + playhead, oy + 2, 1, 8, '#ffffff');
    }
    // Studio mic + ring light
    px(ctx, ox + 25, oy + 1, 7, 7, active ? '#fef08a' : '#cbd5e1');
    px(ctx, ox + 27, oy + 3, 3, 3, '#1e293b');
    px(ctx, ox + 28, oy + 8, 2, 4, '#64748b');
  } else {
    // EC Craft workbench + shipping parcels (36x22)
    px(ctx, ox, oy + 10, 36, 10, ink);
    px(ctx, ox + 1, oy + 11, 34, 6, '#e2c499');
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
  businessCount = 1,
) {
  const ceilingH = 12;
  const wallH = 68;

  // Sky color inside windows shifts gently from bright morning -> afternoon -> cozy dusk
  const skyColor =
    monthProgress < 0.55
      ? '#7dd3fc'
      : monthProgress < 0.82
        ? '#fdba74'
        : '#312e81';

  // Unified warm wooden-plank floor across ALL business types, with distinctive wall/rug/prop palettes
  const palettes: Record<
    CompanyTypeId,
    {
      ceiling: string;
      wall: string;
      wallLower: string;
      wallTrim: string;
      rug: string;
      rugBorder: string;
      accent: string;
    }
  > = {
    saas: {
      ceiling: '#cbd5e1',
      wall: '#f1f5f9',
      wallLower: '#e2e8f0',
      wallTrim: '#94a3b8',
      rug: '#dbeafe',
      rugBorder: '#2563eb',
      accent: '#2563eb',
    },
    food: {
      ceiling: '#78350f',
      wall: '#fef3c7',
      wallLower: '#fde68a',
      wallTrim: '#b45309',
      rug: '#fed7aa',
      rugBorder: '#c2410c',
      accent: '#d97706',
    },
    media: {
      ceiling: '#292524',
      wall: '#44403c',
      wallLower: '#3b3530',
      wallTrim: '#78716c',
      rug: '#fce7f3',
      rugBorder: '#e11d48',
      accent: '#e11d48',
    },
    ec: {
      ceiling: '#a7f3d0',
      wall: '#f0fdf4',
      wallLower: '#dcfce7',
      wallTrim: '#059669',
      rug: '#d1fae5',
      rugBorder: '#047857',
      accent: '#059669',
    },
  };

  const pal = palettes[companyType];

  // 1. Warm Honey-Oak Wooden Plank Floor (horizontal planks with staggered joints & grain highlights)
  const plankH = 10;
  const woodTones = ['#dfb98b', '#d6ae7d', '#e5c296', '#cfa370'];
  for (let row = 0, y = wallH; y < height; row++, y += plankH) {
    const rowTone = woodTones[row % woodTones.length];
    px(ctx, 0, y, width, plankH, rowTone);
    // Subtle top highlight & bottom seam per plank
    px(ctx, 0, y, width, 1, 'rgba(255, 248, 232, 0.28)');
    px(ctx, 0, y + plankH - 1, width, 1, '#a97d4d');

    // Staggered vertical plank end-joints & delicate grain dashes
    const stagger = (row % 3) * 18;
    for (let x = stagger; x < width; x += 52) {
      if (x > 0) {
        px(ctx, x, y, 1, plankH, '#a97d4d');
      }
      // Subtle wood grain detail
      px(ctx, x + 8, y + 3, 14, 1, 'rgba(148, 102, 54, 0.22)');
      px(ctx, x + 26, y + 6, 12, 1, 'rgba(255, 244, 218, 0.22)');
    }
  }

  // Soft baseboard shadow cast by back wall onto wood floor
  px(ctx, 0, wallH + 2, width, 4, 'rgba(30, 27, 24, 0.14)');

  // 2. Woven Rug (compact starter work mat at Lv1; expansive bordered rug at Lv2/Lv3)
  if (officeLevel === 1) {
    const matTop = height >= 310 ? wallH + 46 : wallH + 18;
    const matH = height >= 310 ? 112 : 76;
    px(ctx, 22, matTop, width - 44, matH, 'rgba(255, 251, 235, 0.34)');
    ctx.strokeStyle = pal.rugBorder;
    ctx.lineWidth = 1;
    ctx.strokeRect(24, matTop + 2, width - 48, matH - 4);
  } else {
    const rugTop = wallH + 24;
    const rugH = Math.min(200, Math.max(96, height - wallH - 126));
    px(ctx, 16, rugTop, width - 32, rugH, pal.rug);
    ctx.strokeStyle = pal.rugBorder;
    ctx.lineWidth = 2;
    ctx.strokeRect(18, rugTop + 2, width - 36, rugH - 4);
    if (officeLevel >= 3) {
      // Executive inner gold trim line
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 1;
      ctx.strokeRect(22, rugTop + 6, width - 44, rugH - 12);
    }
  }

  // 3. Ceiling Beam & Back Wall (with lower wainscoting band for warmth & depth)
  px(ctx, 0, 0, width, ceilingH, pal.ceiling);
  px(ctx, 0, ceilingH - 2, width, 2, '#1e1b18');
  px(ctx, 0, ceilingH, width, wallH - ceilingH, pal.wall);
  px(ctx, 0, wallH - 18, width, 13, pal.wallLower);
  px(ctx, 0, wallH - 5, width, 5, pal.wallTrim);
  px(ctx, 0, wallH, width, 2, '#1e1b18');

  // Subtle hanging pendant lights along ceiling
  for (const lx of [56, 120, 184]) {
    px(ctx, lx, ceilingH, 2, 4, '#1e1b18');
    px(ctx, lx - 4, ceilingH + 4, 10, 3, '#1e1b18');
    px(ctx, lx - 3, ceilingH + 5, 8, 2, '#fde68a');
  }

  // 4. Sunny Windows (anchored cleanly in left/middle zone)
  const windowCount = officeLevel === 1 ? 2 : 3;
  const winW = officeLevel === 1 ? 38 : 34;
  const safeLeft = officeLevel >= 2 ? 32 : 20;
  const safeRight = width - 76;
  const availSpan = Math.max(winW, safeRight - safeLeft);
  const stepX = windowCount > 1 ? Math.floor((availSpan - winW) / (windowCount - 1)) : 0;

  for (let i = 0; i < windowCount; i++) {
    const wx = safeLeft + i * stepX;
    const wy = ceilingH + 12;
    px(ctx, wx - 2, wy - 2, winW + 4, 28, '#1e1b18');
    px(ctx, wx, wy, winW, 24, skyColor);
    // City skyline silhouettes inside window
    px(ctx, wx + 3, wy + 13, 7, 11, '#475569');
    px(ctx, wx + 13, wy + 9, 9, 15, '#334155');
    px(ctx, wx + 24, wy + 15, 7, 9, '#64748b');
    // Window mullion bars
    px(ctx, wx + Math.floor(winW / 2) - 1, wy, 2, 24, '#f8fafc');
    px(ctx, wx, wy + 12, winW, 2, '#f8fafc');
    // Soft sunbeam wash on wooden floor under each window during daytime
    if (monthProgress < 0.82) {
      px(ctx, wx, wallH + 4, winW, 18, 'rgba(254, 249, 195, 0.16)');
    }
  }

  // 5. Business-Specific Wall Decor & Corner Equipment
  if (companyType === 'saas') {
    // Kanban Whiteboard (right wall)
    const bx = width - 62;
    const by = ceilingH + 11;
    px(ctx, bx, by, 50, 28, '#1e1b18');
    px(ctx, bx + 2, by + 2, 46, 24, '#ffffff');
    px(ctx, bx + 5, by + 5, 8, 6, '#fde047');
    px(ctx, bx + 15, by + 5, 8, 6, '#93c5fd');
    px(ctx, bx + 25, by + 5, 8, 6, '#86efac');
    px(ctx, bx + 5, by + 14, 16, 6, '#fca5a5');
    px(ctx, bx + 24, by + 14, 14, 6, '#ddd6fe');
    // Blinking Server Rack (left corner, Lv2+)
    if (officeLevel >= 2) {
      px(ctx, 8, wallH - 34, 18, 34, '#1e1b18');
      px(ctx, 10, wallH - 32, 14, 30, '#1e293b');
      const blink = Math.floor(tick / 15) % 2 === 0;
      px(ctx, 12, wallH - 26, 3, 2, blink ? '#22c55e' : '#14532d');
      px(ctx, 17, wallH - 26, 3, 2, '#38bdf8');
      px(ctx, 12, wallH - 18, 3, 2, '#22c55e');
      px(ctx, 17, wallH - 18, 3, 2, blink ? '#f59e0b' : '#78350f');
    }
  } else if (companyType === 'food') {
    // Warm Noren valance across upper wall
    for (let nx = 8; nx < width - 16; nx += 28) {
      px(ctx, nx, ceilingH, 24, 12, '#9a3412');
      px(ctx, nx + 2, ceilingH + 2, 20, 8, '#c2410c');
      px(ctx, nx + 8, ceilingH + 4, 8, 4, '#fef3c7');
    }
    // Chalkboard Menu (right wall)
    const bx = width - 62;
    const by = ceilingH + 15;
    px(ctx, bx, by, 50, 24, '#78350f');
    px(ctx, bx + 2, by + 2, 46, 20, '#14532d');
    px(ctx, bx + 6, by + 5, 24, 2, '#fef3c7');
    px(ctx, bx + 6, by + 10, 34, 2, '#fde047');
    px(ctx, bx + 6, by + 15, 20, 2, '#f8fafc');
    // Spice & plate rack (left corner Lv2+)
    if (officeLevel >= 2) {
      px(ctx, 8, wallH - 28, 18, 28, '#78350f');
      px(ctx, 10, wallH - 26, 14, 24, '#fef3c7');
      px(ctx, 12, wallH - 23, 4, 4, '#ef4444');
      px(ctx, 18, wallH - 23, 4, 4, '#22c55e');
      px(ctx, 12, wallH - 15, 10, 3, '#d97706');
    }
  } else if (companyType === 'media') {
    // Glowing ON AIR Sign (right wall)
    const bx = width - 64;
    const by = ceilingH + 14;
    px(ctx, bx, by, 54, 18, '#0f172a');
    const pulse = Math.floor(tick / 20) % 2 === 0;
    px(ctx, bx + 2, by + 2, 50, 14, pulse ? '#e11d48' : '#9f1239');
    px(ctx, bx + 8, by + 6, 38, 5, '#fff1f2');
    // Acoustic wood-slat sound panels (left wall)
    px(ctx, 8, ceilingH + 14, 18, 22, '#292524');
    px(ctx, 10, ceilingH + 16, 4, 18, '#a16207');
    px(ctx, 16, ceilingH + 16, 4, 18, '#a16207');
    px(ctx, 22, ceilingH + 16, 2, 18, '#a16207');
  } else {
    // Product Display Shelf (right wall)
    const bx = width - 62;
    const by = ceilingH + 12;
    px(ctx, bx, by, 50, 26, '#78350f');
    px(ctx, bx + 2, by + 2, 46, 22, '#e2c499');
    px(ctx, bx + 6, by + 6, 9, 8, '#059669');
    px(ctx, bx + 19, by + 6, 9, 8, '#f59e0b');
    px(ctx, bx + 32, by + 6, 9, 8, '#3b82f6');
    // Stacked Shipping Boxes on wooden floor corner
    px(ctx, 8, wallH + 4, 18, 14, '#1e1b18');
    px(ctx, 9, wallH + 5, 16, 12, '#d97706');
    px(ctx, 9, wallH + 10, 16, 2, '#fef3c7');
  }

  // 6. Multi-Business Group Plaques / Growth Trophies on Wall (when operating 2-4 businesses)
  if (businessCount >= 2) {
    const plaqueColors = ['#2563eb', '#d97706', '#e11d48', '#059669'];
    const startX = width - 62;
    const py = wallH - 16;
    px(ctx, startX, py, 50, 10, '#1e1b18');
    px(ctx, startX + 1, py + 1, 48, 8, '#fef3c7');
    for (let i = 0; i < Math.min(4, businessCount); i++) {
      px(ctx, startX + 4 + i * 11, py + 2, 8, 6, plaqueColors[i % plaqueColors.length]);
      px(ctx, startX + 6 + i * 11, py + 3, 4, 2, '#fde047');
    }
  }

  // 7. Potted Plants & Lower Cozy Break/Lounge Zone (scales naturally on tall full-screen phones)
  const drawPlant = (x: number, y: number) => {
    px(ctx, x + 2, y + 16, 12, 3, 'rgba(30,27,24,0.2)');
    px(ctx, x + 3, y + 10, 10, 8, '#1e1b18');
    px(ctx, x + 4, y + 11, 8, 6, '#c2410c');
    px(ctx, x + 2, y + 3, 12, 8, '#15803d');
    px(ctx, x + 4, y + 1, 8, 6, '#22c55e');
    px(ctx, x + 6, y + 3, 3, 3, '#86efac');
  };

  drawPlant(width - 22, wallH + 4);
  if (officeLevel >= 2) {
    drawPlant(6, wallH + 20);
  }

  // Side water cooler along left wall for lived-in office detail
  if (height >= 260) {
    const wy = wallH + 6;
    px(ctx, 8, wy, 12, 22, '#1e1b18');
    px(ctx, 9, wy + 1, 10, 8, '#bae6fd'); // water jug
    px(ctx, 11, wy + 2, 4, 5, '#e0f2fe');
    px(ctx, 9, wy + 9, 10, 12, '#f8fafc'); // dispenser body
    px(ctx, 11, wy + 13, 2, 2, '#ef4444');
    px(ctx, 15, wy + 13, 2, 2, '#3b82f6');
  }

  // Lower lounge / break area positioned cleanly above bottom floating action controls
  if (height >= 240) {
    const loungeY = height >= 330 ? height - 96 : height - 62;
    drawPlant(8, loungeY + 8);

    // Coffee & snack counter (bottom-left)
    px(ctx, 28, loungeY + 8, 44, 16, '#1e1b18');
    px(ctx, 29, loungeY + 9, 42, 10, '#e8cda5');
    px(ctx, 29, loungeY + 19, 42, 4, '#a67c52');
    // Espresso machine & cups
    px(ctx, 34, loungeY + 3, 9, 7, '#1e1b18');
    px(ctx, 35, loungeY + 4, 7, 5, '#475569');
    px(ctx, 37, loungeY + 5, 3, 2, '#ef4444');
    // Magazine / pitch deck stack
    px(ctx, 49, loungeY + 7, 15, 5, '#f59e0b');
    px(ctx, 51, loungeY + 8, 11, 3, '#fef3c7');

    // Center-bottom cozy wooden collaboration table with stools on tall phones
    if (height >= 330 && officeLevel < 3) {
      const tx = 96;
      const ty = loungeY - 12;
      // Stools
      px(ctx, tx - 12, ty + 6, 9, 9, '#1e1b18');
      px(ctx, tx - 11, ty + 7, 7, 7, pal.accent);
      px(ctx, tx + 43, ty + 6, 9, 9, '#1e1b18');
      px(ctx, tx + 44, ty + 7, 7, 7, pal.accent);
      // Table shadow & tabletop
      px(ctx, tx + 2, ty + 19, 36, 3, 'rgba(30,27,24,0.2)');
      px(ctx, tx, ty + 2, 40, 17, '#1e1b18');
      px(ctx, tx + 1, ty + 3, 38, 12, '#f5deb3');
      px(ctx, tx + 1, ty + 15, 38, 3, '#c49a6c');
      // Open notebook & coffee cup on meeting table
      px(ctx, tx + 7, ty + 6, 11, 7, '#ffffff');
      px(ctx, tx + 9, ty + 8, 7, 1, '#94a3b8');
      px(ctx, tx + 9, ty + 10, 5, 1, '#94a3b8');
      px(ctx, tx + 25, ty + 7, 5, 5, '#1e1b18');
      px(ctx, tx + 26, ty + 8, 3, 3, '#f59e0b');
    }

    // Office Lv2+: Cozy lounge sofa & low table on bottom-right
    if (officeLevel >= 2 || businessCount >= 2) {
      const sx = width - 66;
      px(ctx, sx, loungeY + 6, 48, 18, '#1e1b18');
      px(ctx, sx + 2, loungeY + 7, 44, 6, pal.accent);
      px(ctx, sx + 2, loungeY + 13, 44, 9, '#f8fafc');
      px(ctx, sx + 3, loungeY + 14, 19, 7, pal.rug);
      px(ctx, sx + 24, loungeY + 14, 19, 7, pal.rug);
      // Side plant next to sofa
      drawPlant(width - 18, loungeY + 8);
    } else {
      // Lv1 compact bookshelf on bottom-right
      const bx = width - 48;
      px(ctx, bx, loungeY + 6, 36, 18, '#1e1b18');
      px(ctx, bx + 2, loungeY + 8, 32, 14, '#92400e');
      px(ctx, bx + 4, loungeY + 9, 5, 5, '#ef4444');
      px(ctx, bx + 10, loungeY + 9, 5, 5, '#3b82f6');
      px(ctx, bx + 16, loungeY + 9, 5, 5, '#f59e0b');
      px(ctx, bx + 22, loungeY + 9, 8, 5, '#22c55e');
      px(ctx, bx + 4, loungeY + 16, 10, 5, '#fef3c7');
      px(ctx, bx + 16, loungeY + 16, 14, 5, '#cbd5e1');
    }
  }
}

