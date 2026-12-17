import React from 'react';
import { Realm } from '../../types';

interface StatsRadarChartProps {
  stats: Partial<Record<Realm, number>> & Record<string, number>;
}

const FOUR_REALMS = [
  Realm.Strength,
  Realm.Agility,
  Realm.Constitution,
  Realm.Mind,
] as const;

const realmColors: Record<(typeof FOUR_REALMS)[number], string> = {
  [Realm.Strength]: '#ef4444',     // Red
  [Realm.Agility]: '#38bdf8',      // Sky Blue
  [Realm.Constitution]: '#22c55e', // Emerald Green
  [Realm.Mind]: '#eab308',         // Amber Gold
};

const shortLabels: Record<(typeof FOUR_REALMS)[number], string> = {
  [Realm.Strength]: 'STR',
  [Realm.Agility]: 'AGI',
  [Realm.Constitution]: 'CON',
  [Realm.Mind]: 'MND',
};

const StatsRadarChart: React.FC<StatsRadarChartProps> = ({ stats }) => {
  const size = 320;
  const center = size / 2;
  const radius = 92;
  const numSides = FOUR_REALMS.length;
  const angleSlice = (Math.PI * 2) / numSides;

  const values = FOUR_REALMS.map(r => Number(stats?.[r] ?? 0));
  const maxStatValue = Math.max(...values, 20);

  const getPoint = (value: number, index: number) => {
    const angle = angleSlice * index - Math.PI / 2;
    const clamped = Math.max(0, value);
    const currentRadius = (clamped / maxStatValue) * radius;
    return {
      x: center + currentRadius * Math.cos(angle),
      y: center + currentRadius * Math.sin(angle),
    };
  };

  const dataPoints = FOUR_REALMS.map((realm, i) => ({
    realm,
    val: values[i],
    ...getPoint(values[i], i),
  }));

  const polygonPoints = dataPoints.map(p => `${p.x},${p.y}`).join(' ');

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      className="w-full max-w-[360px] mx-auto h-auto select-none"
    >
      <g>
        {/* Concentric 4-sided web grid */}
        {[0.25, 0.5, 0.75, 1].map(level => (
          <polygon
            key={level}
            points={Array.from({ length: numSides })
              .map((_, i) => {
                const p = getPoint(maxStatValue * level, i);
                return `${p.x},${p.y}`;
              })
              .join(' ')}
            fill="none"
            stroke="rgba(148, 163, 184, 0.18)"
            strokeWidth="1"
          />
        ))}

        {/* Axis spokes */}
        {Array.from({ length: numSides }).map((_, i) => {
          const outer = getPoint(maxStatValue, i);
          return (
            <line
              key={i}
              x1={center}
              y1={center}
              x2={outer.x}
              y2={outer.y}
              stroke="rgba(148, 163, 184, 0.22)"
              strokeWidth="1"
            />
          );
        })}

        {/* Axis labels + exact stat points */}
        {FOUR_REALMS.map((realm, i) => {
          const labelPos = getPoint(maxStatValue * 1.24, i);
          const color = realmColors[realm];
          return (
            <text
              key={realm}
              x={labelPos.x}
              y={labelPos.y}
              textAnchor="middle"
              dominantBaseline="middle"
              fill={color}
              fontSize="11"
              fontWeight="700"
              fontFamily="JetBrains Mono, monospace"
            >
              {shortLabels[realm]} ({values[i]})
            </text>
          );
        })}

        {/* Web area & outline */}
        <polygon
          points={polygonPoints}
          fill="rgba(56, 189, 248, 0.2)"
          stroke="#38bdf8"
          strokeWidth="2"
        />

        {/* Vertex dots */}
        {dataPoints.map(pt => (
          <circle
            key={pt.realm}
            cx={pt.x}
            cy={pt.y}
            r="4.5"
            fill={realmColors[pt.realm]}
            stroke="#020617"
            strokeWidth="1.5"
          />
        ))}
      </g>
    </svg>
  );
};

export default StatsRadarChart;
