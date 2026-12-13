import { useId } from 'react';
import type { Crest as CrestData } from '../engine';

/** Escudo geométrico puro en SVG (forma + patrón + emblema + iniciales). */
const SHAPES: Record<CrestData['shape'], string> = {
  escudo: 'M50 4 L92 16 L92 52 C92 76 72 92 50 98 C28 92 8 76 8 52 L8 16 Z',
  circulo: 'M50 4 A46 46 0 1 1 49.99 4 Z',
  rombo: 'M50 3 L96 50 L50 97 L4 50 Z',
  hexagono: 'M50 3 L91 26 L91 74 L50 97 L9 74 L9 26 Z',
  estandarte: 'M10 4 L90 4 L90 70 L50 97 L10 70 Z',
};

function Pattern({ kind, color }: { kind: CrestData['pattern']; color: string }) {
  switch (kind) {
    case 'franjas':
      return (
        <g fill={color}>
          {[14, 38, 62].map((x) => (
            <rect key={x} x={x} y={0} width={12} height={100} />
          ))}
        </g>
      );
    case 'aros':
      return (
        <g fill={color}>
          {[18, 42, 66].map((y) => (
            <rect key={y} x={0} y={y} width={100} height={12} />
          ))}
        </g>
      );
    case 'banda':
      return <polygon points="0,20 20,0 100,80 80,100" fill={color} />;
    case 'mitades':
      return <rect x={50} y={0} width={50} height={100} fill={color} />;
    case 'chevron':
      return <polygon points="0,40 50,70 100,40 100,58 50,88 0,58" fill={color} />;
    case 'cuartos':
      return (
        <g fill={color}>
          <rect x={50} y={0} width={50} height={50} />
          <rect x={0} y={50} width={50} height={50} />
        </g>
      );
    case 'cruz':
      return (
        <g fill={color}>
          <rect x={42} y={0} width={16} height={100} />
          <rect x={0} y={38} width={100} height={16} />
        </g>
      );
    default:
      return null;
  }
}

function Emblem({ kind, color }: { kind: CrestData['emblem']; color: string }) {
  switch (kind) {
    case 'estrella':
      return <polygon points="50,14 54,25 66,25 56,32 60,43 50,36 40,43 44,32 34,25 46,25" fill={color} />;
    case 'pelota':
      return (
        <g>
          <circle cx={50} cy={28} r={11} fill={color} />
          <polygon points="50,22 55,26 53,32 47,32 45,26" fill={color === '#0A0E14' ? '#F5F5F5' : '#0A0E14'} />
        </g>
      );
    case 'corona':
      return <polygon points="36,36 36,20 43,28 50,16 57,28 64,20 64,36" fill={color} />;
    case 'torre':
      return <path d="M40 40 L40 22 L44 22 L44 18 L48 18 L48 22 L52 22 L52 18 L56 18 L56 22 L60 22 L60 40 Z" fill={color} />;
    default:
      return null;
  }
}

/** Luminancia relativa (WCAG) de un color #RRGGBB; 0 si no se puede leer. */
export function luminance(hex: string): number {
  const n = Number.parseInt(hex.replace('#', ''), 16);
  if (Number.isNaN(n)) return 0;
  const ch = (v: number) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * ch((n >> 16) & 255) + 0.7152 * ch((n >> 8) & 255) + 0.0722 * ch(n & 255);
}

export function Crest({ crest, size = 48 }: { crest: CrestData; size?: number }) {
  const clip = useId();
  const path = SHAPES[crest.shape];
  const hasEmblem = crest.emblem !== 'ninguno';
  // Escudos claros (blanco, amarillo, celeste, lima, naranja): iniciales y emblema oscuros con borde fino interior, para que se lean
  // sobre el fondo del escudo; el contorno claro exterior los separa de #0A0E14 / #121821.
  const light = luminance(crest.primary) > 0.3;
  const ink = light ? '#0A0E14' : '#F5F5F5';
  const halo = light ? '#F5F5F5' : '#0A0E14';
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={`Escudo ${crest.initials}`}>
      <defs>
        <clipPath id={clip}>
          <path d={path} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clip})`}>
        <rect width={100} height={100} fill={crest.primary} />
        <Pattern kind={crest.pattern} color={crest.secondary} />
      </g>
      <path d={path} fill="none" stroke="#F5F5F5" strokeOpacity={0.85} strokeWidth={4} />
      {light && <path d={path} fill="none" stroke="#0A0E14" strokeOpacity={0.55} strokeWidth={1.5} transform="translate(50 50) scale(0.94) translate(-50 -50)" />}
      {hasEmblem && <Emblem kind={crest.emblem} color={ink} />}
      <text
        x={50}
        y={hasEmblem ? 72 : 62}
        textAnchor="middle"
        fontFamily="'Saira Condensed', 'Barlow Condensed', system-ui, sans-serif"
        fontWeight={700}
        fontSize={crest.initials.length > 2 ? 24 : 30}
        fill={ink}
        stroke={halo}
        strokeWidth={1.2}
        paintOrder="stroke"
      >
        {crest.initials}
      </text>
    </svg>
  );
}
