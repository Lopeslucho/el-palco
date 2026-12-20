import { useId, type ReactNode } from 'react';
import type { FacilityKind } from '../engine/types';

/**
 * Estadio en SVG geométrico puro (vista aérea), en 6 etapas de crecimiento.
 * Sin imágenes ni librerías: se escala con viewBox y preserveAspectRatio.
 */
export type StadiumLevel = 1 | 2 | 3 | 4 | 5 | 6;

export const STADIUM_LEVEL_LABELS: Record<StadiumLevel, string> = {
  1: 'Cancha amateur con alambrado',
  2: 'Tribuna simple de un lado',
  3: 'Dos tribunas',
  4: 'Dos tribunas con torres de luz',
  5: 'Estadio cerrado de cuatro tribunas',
  6: 'Arena moderna de dos bandejas con techo',
};

/** Umbrales de capacidad (lugares) para pasar del nivel 1→2, 2→3, 3→4, 4→5 y 5→6. Son solo visuales. */
const CAPACITY_STEPS = [800, 3000, 8000, 16000, 30000] as const;
/** Comodidad a partir de la cual el estadio "se moderniza" un escalón. */
const COMFORT_UPGRADE = 0.8;

/**
 * Nivel visual del estadio, de 1 a 6. Regla:
 * 1. Base por capacidad absoluta: < 800 → 1, < 3.000 → 2, < 8.000 → 3, < 16.000 → 4, < 30.000 → 5, ≥ 30.000 → 6.
 * 2. Sube uno si la comodidad es ≥ 0,8 Y la capacidad llega al menos a la capacidad estándar de su división
 *    (palcos y butacas modernizan un estadio que ya está a la altura; uno chico y cómodo sigue viéndose chico).
 * 3. Tope 6. Entradas no numéricas cuentan como 0 (y sin estándar válido no hay ascenso por comodidad).
 */
export function stadiumLevelFor(capacity: number, standardCapacity: number, comfort: number): StadiumLevel {
  const cap = Number.isFinite(capacity) ? capacity : 0;
  const std = Number.isFinite(standardCapacity) ? standardCapacity : Number.POSITIVE_INFINITY;
  let level = 1;
  for (const step of CAPACITY_STEPS) if (cap >= step) level += 1;
  if (Number.isFinite(comfort) && comfort >= COMFORT_UPGRADE && cap >= std) level += 1;
  return Math.min(6, level) as StadiumLevel;
}

/* ------------------------------------------------------------------ */
/* Geometría (unidades del viewBox 320 × 120)                          */
/* ------------------------------------------------------------------ */
const VB_W = 320;
const VB_H = 120;
const CX = 160;
const CY = 60;
/** Césped y líneas de cal. */
const GRASS = { x: 110, y: 28, w: 100, h: 64 };
const LINES = { x: 115, y: 33, w: 90, h: 54 };

/** Paleta "Estadio de noche": cemento azul pizarra, entorno azul noche y focos de luz fría. */
const C = {
  line: '#F3F6FA',
  muted: '#95A3B5',
  stand: '#253246',
  standLight: '#324159',
  edge: '#5D6B7E',
  dark: '#0A0E14',
  wall: '#2E3B50',
  tree: '#10292A',
  treeHi: '#173A37',
  lot: '#121A25',
  lotLine: '#26324A',
  corner: '#1D2738',
  ring: '#111925',
  plaza: '#0F1622',
  path: '#2A3340',
  flood: '#E6F0FF',
  groundGrass: '#0C1619',
  groundCity: '#0B111A',
};

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

type Box = { x: number; y: number; w: number; h: number };

function rrPath({ x, y, w, h }: Box, r: number): string {
  return `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;
}

function lerpBox(a: Box, b: Box, t: number): Box {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, w: a.w + (b.w - a.w) * t, h: a.h + (b.h - a.h) * t };
}

function range(from: number, to: number, step: number): number[] {
  const out: number[] = [];
  for (let v = from; v <= to + 1e-9; v += step) out.push(v);
  return out;
}

/* ------------------------------------------------------------------ */
/* Piezas                                                              */
/* ------------------------------------------------------------------ */
function Pitch({ worn }: { worn: boolean }) {
  const stripes = range(0, 9, 1);
  const a = worn ? '#2A5E3E' : '#1A6644';
  const b = worn ? '#2F6542' : '#1F7550';
  return (
    <g>
      {stripes.map((i) => (
        <rect key={i} x={GRASS.x + i * 10} y={GRASS.y} width={10} height={GRASS.h} fill={i % 2 === 0 ? a : b} />
      ))}
      {worn && (
        <g fill="#7D6E52" fillOpacity={0.35}>
          <ellipse cx={121} cy={CY} rx={5} ry={7} />
          <ellipse cx={199} cy={CY} rx={5} ry={7} />
          <ellipse cx={CX} cy={CY} rx={6} ry={4} />
        </g>
      )}
      <g fill="none" stroke={C.line} strokeOpacity={0.75} strokeWidth={0.8}>
        <rect x={LINES.x} y={LINES.y} width={LINES.w} height={LINES.h} />
        <line x1={CX} y1={LINES.y} x2={CX} y2={LINES.y + LINES.h} />
        <circle cx={CX} cy={CY} r={7} />
        <rect x={LINES.x} y={44} width={14} height={32} />
        <rect x={LINES.x + LINES.w - 14} y={44} width={14} height={32} />
        <rect x={LINES.x} y={53} width={5} height={14} />
        <rect x={LINES.x + LINES.w - 5} y={53} width={5} height={14} />
      </g>
      <g fill={C.line} fillOpacity={0.9}>
        <circle cx={CX} cy={CY} r={0.9} />
        <rect x={LINES.x - 2} y={57} width={2} height={6} />
        <rect x={LINES.x + LINES.w} y={57} width={2} height={6} />
      </g>
    </g>
  );
}

function Tree({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g>
      <circle cx={x} cy={y} r={r} fill={C.tree} />
      <circle cx={x - r * 0.25} cy={y - r * 0.25} r={r * 0.55} fill={C.treeHi} />
    </g>
  );
}

function Clubhouse({ x, y, tint }: { x: number; y: number; tint: string }) {
  return (
    <g>
      <rect x={x} y={y} width={24} height={16} rx={1} fill={C.standLight} />
      <rect x={x} y={y} width={24} height={16} rx={1} fill={tint} fillOpacity={0.35} />
      <line x1={x} y1={y + 8} x2={x + 24} y2={y + 8} stroke={C.dark} strokeOpacity={0.5} strokeWidth={0.8} />
    </g>
  );
}

/** Alambrado perimetral: malla punteada con postes. */
function Fence() {
  const box = { x: 104, y: 22, w: 112, h: 76 };
  const xs = range(box.x, box.x + box.w, 14);
  const ys = range(box.y, box.y + box.h, 19);
  const posts = [
    ...xs.flatMap((x) => [
      [x, box.y],
      [x, box.y + box.h],
    ]),
    ...ys.flatMap((y) => [
      [box.x, y],
      [box.x + box.w, y],
    ]),
  ];
  return (
    <g>
      <rect x={box.x} y={box.y} width={box.w} height={box.h} fill="none" stroke={C.muted} strokeOpacity={0.7} strokeWidth={0.8} strokeDasharray="1.5 1.5" />
      <g fill={C.muted}>
        {posts.map(([x = 0, y = 0], i) => (
          <rect key={i} x={x - 0.8} y={y - 0.8} width={1.6} height={1.6} />
        ))}
      </g>
    </g>
  );
}

/** Muro bajo alrededor del césped (desde que hay tribunas). */
function PerimeterWall() {
  return <rect x={106} y={24} width={108} height={72} fill="none" stroke={C.standLight} strokeWidth={1.2} />;
}

/** Tribuna rectangular con filas de asientos paralelas al campo y escaleras perpendiculares. */
function Stand({ box, side, tint, base = C.stand }: { box: Box; side: 'top' | 'bottom' | 'left' | 'right'; tint: string; base?: string }) {
  const horizontal = side === 'top' || side === 'bottom';
  const rows = horizontal ? range(box.y + 3, box.y + box.h - 2, 3) : range(box.x + 3, box.x + box.w - 2, 3);
  const aisles = horizontal ? range(box.x + 22, box.x + box.w - 10, 22) : range(box.y + 18, box.y + box.h - 10, 18);
  const front =
    side === 'top'
      ? { x1: box.x, y1: box.y + box.h, x2: box.x + box.w, y2: box.y + box.h }
      : side === 'bottom'
        ? { x1: box.x, y1: box.y, x2: box.x + box.w, y2: box.y }
        : side === 'left'
          ? { x1: box.x + box.w, y1: box.y, x2: box.x + box.w, y2: box.y + box.h }
          : { x1: box.x, y1: box.y, x2: box.x, y2: box.y + box.h };
  return (
    <g>
      <rect x={box.x} y={box.y} width={box.w} height={box.h} fill={base} />
      <rect x={box.x} y={box.y} width={box.w} height={box.h} fill={tint} fillOpacity={0.22} />
      <g stroke={C.dark} strokeOpacity={0.45} strokeWidth={0.7}>
        {rows.map((v) =>
          horizontal ? <line key={v} x1={box.x + 1} y1={v} x2={box.x + box.w - 1} y2={v} /> : <line key={v} x1={v} y1={box.y + 1} x2={v} y2={box.y + box.h - 1} />,
        )}
      </g>
      <g stroke={C.ring} strokeWidth={1.4}>
        {aisles.map((v) =>
          horizontal ? <line key={v} x1={v} y1={box.y} x2={v} y2={box.y + box.h} /> : <line key={v} x1={box.x} y1={v} x2={box.x + box.w} y2={v} />,
        )}
      </g>
      <line {...front} stroke={C.edge} strokeWidth={1} />
    </g>
  );
}

/** Torre de luz vista desde arriba: mástil, batería de focos y halo sobre el césped. */
function LightTower({ x, y, glow }: { x: number; y: number; glow: string }) {
  return (
    <g>
      <circle cx={x} cy={y} r={20} fill={`url(#${glow})`} />
      <rect x={x - 1.6} y={y - 1.6} width={3.2} height={3.2} fill={C.muted} />
      <rect x={x - 1} y={y - 1} width={2} height={2} fill={C.flood} />
    </g>
  );
}

function Parking({ box, cars }: { box: Box; cars: boolean }) {
  const depth = box.w * 0.32;
  const stalls = range(box.y + 2, box.y + box.h - 6, 6);
  const palette = ['#3B475B', '#95A3B5', '#56637A', '#60A5FA', '#2E3949', '#C9D3E0'];
  return (
    <g>
      <rect x={box.x} y={box.y} width={box.w} height={box.h} rx={2} fill={C.lot} />
      <g stroke={C.lotLine} strokeWidth={0.6}>
        {stalls.map((y) => (
          <g key={y}>
            <line x1={box.x} y1={y} x2={box.x + depth} y2={y} />
            <line x1={box.x + box.w - depth} y1={y} x2={box.x + box.w} y2={y} />
          </g>
        ))}
      </g>
      {cars &&
        stalls.slice(0, -1).map((y, i) => (
          <g key={y} fillOpacity={0.55}>
            {i % 3 !== 1 && <rect x={box.x + 1.5} y={y + 1.2} width={depth - 3} height={3.6} rx={1} fill={palette[i % palette.length]} />}
            {i % 4 !== 2 && <rect x={box.x + box.w - depth + 1.5} y={y + 1.2} width={depth - 3} height={3.6} rx={1} fill={palette[(i + 2) % palette.length]} />}
          </g>
        ))}
    </g>
  );
}

/* ------------------------------------------------------------------ */
/* Etapas                                                              */
/* ------------------------------------------------------------------ */
const TOP_STAND: Box = { x: 116, y: 6, w: 88, h: 14 };
const BOTTOM_STAND: Box = { x: 116, y: 100, w: 88, h: 14 };

function Surroundings({ level, tint }: { level: StadiumLevel; tint: string }) {
  if (level === 1) {
    return (
      <g>
        <line x1={90} y1={CY} x2={104} y2={CY} stroke={C.path} strokeWidth={2} />
        <Clubhouse x={66} y={CY - 8} tint={tint} />
        <Tree x={24} y={24} r={7} />
        <Tree x={44} y={96} r={8} />
        <Tree x={16} y={70} r={6} />
        <Tree x={282} y={30} r={8} />
        <Tree x={300} y={84} r={7} />
        <Tree x={262} y={104} r={6} />
        <Tree x={246} y={18} r={5} />
      </g>
    );
  }
  if (level === 2) {
    return (
      <g>
        <Parking box={{ x: 30, y: 76, w: 44, h: 38 }} cars={false} />
        <Clubhouse x={66} y={30} tint={tint} />
        <Tree x={24} y={30} r={7} />
        <Tree x={282} y={30} r={8} />
        <Tree x={300} y={84} r={7} />
        <Tree x={256} y={100} r={6} />
      </g>
    );
  }
  if (level === 3) {
    return (
      <g>
        <Parking box={{ x: 26, y: 58, w: 50, h: 54 }} cars />
        <Parking box={{ x: 244, y: 8, w: 50, h: 54 }} cars />
        <Tree x={40} y={26} r={7} />
        <Tree x={286} y={92} r={8} />
      </g>
    );
  }
  if (level === 6) {
    return (
      <g>
        <rect x={68} y={0} width={184} height={VB_H} fill={C.plaza} />
        <Parking box={{ x: 10, y: 8, w: 50, h: 104 }} cars />
        <Parking box={{ x: 260, y: 8, w: 50, h: 104 }} cars />
      </g>
    );
  }
  return (
    <g>
      <Parking box={{ x: 18, y: 14, w: 54, h: 92 }} cars />
      <Parking box={{ x: 248, y: 14, w: 54, h: 92 }} cars />
    </g>
  );
}

/** Nivel 5: cuatro tribunas con las esquinas cerradas. */
function ClosedBowl({ tint }: { tint: string }) {
  const corners: Box[] = [
    { x: 86, y: 4, w: 20, h: 20 },
    { x: 214, y: 4, w: 20, h: 20 },
    { x: 86, y: 96, w: 20, h: 20 },
    { x: 214, y: 96, w: 20, h: 20 },
  ];
  return (
    <g>
      {corners.map((b) => (
        <rect key={`${b.x}-${b.y}`} x={b.x} y={b.y} width={b.w} height={b.h} fill={C.corner} />
      ))}
      <Stand box={{ x: 106, y: 4, w: 108, h: 20 }} side="top" tint={tint} />
      <Stand box={{ x: 106, y: 96, w: 108, h: 20 }} side="bottom" tint={tint} />
      <Stand box={{ x: 86, y: 24, w: 20, h: 72 }} side="left" tint={tint} />
      <Stand box={{ x: 214, y: 24, w: 20, h: 72 }} side="right" tint={tint} />
      <rect x={86} y={4} width={148} height={112} fill="none" stroke={C.wall} strokeWidth={1.2} />
    </g>
  );
}

/** Nivel 6: arena de dos bandejas (inferior y superior) con techo translúcido sobre la bandeja alta. */
function Arena({ tint, roofClip }: { tint: string; roofClip: string }) {
  const inner: Box = { x: 106, y: 24, w: 108, h: 72 };
  const mid: Box = { x: 94, y: 13, w: 132, h: 94 };
  const outer: Box = { x: 82, y: 2, w: 156, h: 116 };
  const roofInner: Box = { x: 98, y: 16, w: 124, h: 88 };
  const radius = (t: number) => 8 + 18 * t;
  const roofRing = `${rrPath(outer, radius(1))}${rrPath(roofInner, 13)}`;
  const ribs = range(0, 348, 12).map((deg) => {
    const rad = (deg * Math.PI) / 180;
    return { deg, x: CX + Math.cos(rad) * 200, y: CY + Math.sin(rad) * 200 };
  });
  return (
    <g>
      <defs>
        <clipPath id={roofClip}>
          <path d={roofRing} clipRule="evenodd" />
        </clipPath>
      </defs>
      {/* Bandeja superior */}
      <path d={rrPath(outer, radius(1))} fill={C.stand} />
      <path d={rrPath(outer, radius(1))} fill={tint} fillOpacity={0.18} />
      <g fill="none" stroke={C.dark} strokeOpacity={0.4} strokeWidth={0.6}>
        {[0.25, 0.5, 0.75].map((t) => (
          <path key={t} d={rrPath(lerpBox(mid, outer, t), radius(0.5 + 0.5 * t))} />
        ))}
      </g>
      {/* Pasillo entre bandejas y bandeja inferior */}
      <path d={rrPath(mid, radius(0.5))} fill={C.standLight} stroke={C.ring} strokeWidth={1.6} />
      <path d={rrPath(mid, radius(0.5))} fill={tint} fillOpacity={0.25} />
      <g fill="none" stroke={C.dark} strokeOpacity={0.4} strokeWidth={0.6}>
        {[0.3, 0.6].map((t) => (
          <path key={t} d={rrPath(lerpBox(inner, mid, t), radius(0.5 * t))} />
        ))}
      </g>
      {/* Anillo de servicio alrededor del césped */}
      <path d={rrPath(inner, radius(0))} fill={C.ring} />
      <Pitch worn={false} />
      {/* Techo */}
      <path d={roofRing} fillRule="evenodd" fill={tint} fillOpacity={0.16} />
      <path d={roofRing} fillRule="evenodd" fill={C.line} fillOpacity={0.05} />
      <g clipPath={`url(#${roofClip})`} stroke={C.line} strokeOpacity={0.16} strokeWidth={0.7}>
        {ribs.map((r) => (
          <line key={r.deg} x1={CX} y1={CY} x2={r.x} y2={r.y} />
        ))}
      </g>
      <path d={rrPath(roofInner, 13)} fill="none" stroke={C.flood} strokeOpacity={0.7} strokeWidth={1} />
      <path d={rrPath(outer, radius(1))} fill="none" stroke={C.edge} strokeWidth={1} />
    </g>
  );
}

/* ------------------------------------------------------------------ */
/* Instalaciones construidas (fichas arriba a la izquierda)             */
/* ------------------------------------------------------------------ */
/** Niveles máximos de cada instalación (solo para dibujar los puntitos). */
const FACILITY_MAX: Record<FacilityKind, number> = { training: 5, medical: 5, museum: 3, parking: 3 };
const FACILITY_ORDER: readonly FacilityKind[] = ['training', 'medical', 'museum', 'parking'];
const FACILITY_LABEL: Record<FacilityKind, string> = { training: 'centro de entrenamiento', medical: 'área médica', museum: 'museo', parking: 'estacionamiento' };

/** Ficha de 16 × 16 con un símbolo geométrico de la instalación y un punto por nivel construido. */
function FacilityChip({ kind, level, x, y }: { kind: FacilityKind; level: number; x: number; y: number }) {
  const max = FACILITY_MAX[kind];
  const cx = x + 8;
  let glyph: ReactNode;
  if (kind === 'training') {
    glyph = (
      <g fill="none" stroke="#34D399" strokeWidth={0.9}>
        <rect x={x + 3} y={y + 3} width={10} height={7} />
        <line x1={cx} y1={y + 3} x2={cx} y2={y + 10} />
      </g>
    );
  } else if (kind === 'medical') {
    glyph = <path d={`M${cx - 1.2} ${y + 2.6}h2.4v2.6h2.6v2.4h-2.6v2.6h-2.4v-2.6h-2.6v-2.4h2.6z`} fill="#F87171" />;
  } else if (kind === 'museum') {
    glyph = (
      <g fill={C.line}>
        <path d={`M${x + 2.5} ${y + 5.2}L${cx} ${y + 2.4}L${x + 13.5} ${y + 5.2}z`} />
        {[4.6, 7.4, 10.2].map((dx) => (
          <rect key={dx} x={x + dx} y={y + 6} width={1.4} height={4} />
        ))}
        <rect x={x + 2.5} y={y + 10.4} width={11} height={1} />
      </g>
    );
  } else {
    glyph = (
      <text x={cx} y={y + 10.6} textAnchor="middle" fontSize={10} fontWeight={700} fill="#60A5FA" fontFamily="sans-serif">
        P
      </text>
    );
  }
  return (
    <g data-facility={kind} data-level={level}>
      <title>{`${FACILITY_LABEL[kind]}: nivel ${level} de ${max}`}</title>
      <rect x={x} y={y} width={16} height={16} rx={3} fill={C.ring} stroke={C.edge} strokeWidth={0.6} fillOpacity={0.92} />
      {glyph}
      {Array.from({ length: max }, (_, i) => (
        <circle key={i} cx={x + 8 + (i - (max - 1) / 2) * 2.4} cy={y + 13.4} r={0.8} fill={i < level ? '#C8F031' : C.edge} />
      ))}
    </g>
  );
}

/* ------------------------------------------------------------------ */
/* Componente                                                          */
/* ------------------------------------------------------------------ */
export function StadiumVisual({
  level,
  primary,
  className,
  fit = 'meet',
  framed = true,
  pad = 0,
  facilities,
}: {
  level: StadiumLevel;
  primary: string;
  className?: string;
  /** 'slice' llena el contenedor recortando los bordes (escenario de Club); 'meet' muestra el dibujo entero. */
  fit?: 'meet' | 'slice';
  /** Marco redondeado con borde propio; sin marco, el contenedor pone las esquinas. */
  framed?: boolean;
  /** Terreno extra arriba y abajo (unidades del viewBox) para escenarios más altos que el dibujo. */
  pad?: number;
  /** Instalaciones construidas (nivel de cada una): se dibujan como fichas arriba a la izquierda; las de nivel 0 no aparecen. */
  facilities?: Partial<Record<FacilityKind, number>>;
}) {
  const uid = `st${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const clip = `${uid}-clip`;
  const glow = `${uid}-glow`;
  const lit = `${uid}-lit`;
  const roofClip = `${uid}-roof`;
  const tint = HEX.test(primary) ? primary : '#60A5FA';
  const ground = level <= 3 ? C.groundGrass : C.groundCity;
  /** Cuanto más grande el estadio, más potentes los focos sobre el césped. */
  const litOpacity = [0.05, 0.08, 0.1, 0.16, 0.18, 0.14][level - 1] ?? 0.1;

  let structure: ReactNode = null;
  if (level === 1) {
    structure = (
      <>
        <Pitch worn />
        <Fence />
      </>
    );
  } else if (level <= 4) {
    structure = (
      <>
        <Pitch worn={false} />
        <PerimeterWall />
        <Stand box={BOTTOM_STAND} side="bottom" tint={tint} />
        {level >= 3 && <Stand box={TOP_STAND} side="top" tint={tint} />}
        {level === 4 && [
          [100, 14],
          [220, 14],
          [100, 106],
          [220, 106],
        ].map(([x = 0, y = 0]) => <LightTower key={`${x}-${y}`} x={x} y={y} glow={glow} />)}
      </>
    );
  } else if (level === 5) {
    structure = (
      <>
        <Pitch worn={false} />
        <PerimeterWall />
        <ClosedBowl tint={tint} />
        {[
          [92, 10],
          [228, 10],
          [92, 110],
          [228, 110],
        ].map(([x = 0, y = 0]) => (
          <LightTower key={`${x}-${y}`} x={x} y={y} glow={glow} />
        ))}
      </>
    );
  } else {
    structure = <Arena tint={tint} roofClip={roofClip} />;
  }

  return (
    <svg
      viewBox={`0 ${-pad} ${VB_W} ${VB_H + 2 * pad}`}
      preserveAspectRatio={fit === 'slice' ? 'xMidYMid slice' : 'xMidYMid meet'}
      role="img"
      aria-label={`Estadio nivel ${level} de 6: ${STADIUM_LEVEL_LABELS[level]}`}
      className={`block w-full ${className ?? 'h-[120px]'}`}
    >
      <defs>
        <clipPath id={clip}>
          <rect y={-pad} width={VB_W} height={VB_H + 2 * pad} rx={framed ? 10 : 0} />
        </clipPath>
        <radialGradient id={glow}>
          <stop offset="0%" stopColor={C.flood} stopOpacity={0.45} />
          <stop offset="100%" stopColor={C.flood} stopOpacity={0} />
        </radialGradient>
        <radialGradient id={lit}>
          <stop offset="0%" stopColor={C.flood} stopOpacity={litOpacity} />
          <stop offset="70%" stopColor={C.flood} stopOpacity={litOpacity * 0.35} />
          <stop offset="100%" stopColor={C.flood} stopOpacity={0} />
        </radialGradient>
      </defs>
      <g clipPath={`url(#${clip})`}>
        <rect x={-VB_W} y={-VB_H} width={VB_W * 3} height={VB_H * 3} fill={ground} />
        <Surroundings level={level} tint={tint} />
        {structure}
        {/* Luz de los focos sobre el césped: la cancha es lo más brillante de la escena nocturna. */}
        <ellipse cx={CX} cy={CY} rx={92} ry={58} fill={`url(#${lit})`} />
        {FACILITY_ORDER.filter((k) => (facilities?.[k] ?? 0) > 0).map((k, i) => (
          <FacilityChip key={k} kind={k} level={facilities?.[k] ?? 0} x={14 + i * 19} y={22} />
        ))}
      </g>
      {framed && <rect x={0.5} y={0.5} width={VB_W - 1} height={VB_H - 1} rx={10} fill="none" stroke={C.wall} />}
    </svg>
  );
}
