import React from 'react';
import { Realm } from '../../types';

interface RealmDistributionPieChartProps {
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

const PieChartSlice: React.FC<{
  color: string;
  percentage: number;
  startAngle: number;
  radius: number;
  center: number;
}> = ({ color, percentage, startAngle, radius, center }) => {
  if (percentage >= 0.9999) {
    return <circle cx={center} cy={center} r={radius} fill={color} />;
  }

  const endAngle = startAngle + percentage * 360;
  const largeArcFlag = percentage > 0.5 ? 1 : 0;

  const startX = center + radius * Math.cos(((startAngle - 90) * Math.PI) / 180);
  const startY = center + radius * Math.sin(((startAngle - 90) * Math.PI) / 180);
  const endX = center + radius * Math.cos(((endAngle - 90) * Math.PI) / 180);
  const endY = center + radius * Math.sin(((endAngle - 90) * Math.PI) / 180);

  const pathData = [
    `M ${center},${center}`,
    `L ${startX},${startY}`,
    `A ${radius},${radius} 0 ${largeArcFlag} 1 ${endX},${endY}`,
    'Z',
  ].join(' ');

  return <path d={pathData} fill={color} />;
};

const RealmDistributionPieChart: React.FC<RealmDistributionPieChartProps> = ({ stats }) => {
  const size = 240;
  const center = size / 2;
  const radius = 92;

  const totalStatPoints = FOUR_REALMS.reduce(
    (sum, realm) => sum + Math.max(0, Number(stats?.[realm] ?? 0)),
    0
  );

  if (totalStatPoints === 0) {
    return (
      <div className="flex items-center justify-center h-44 text-xs font-mono text-text-muted">
        No stat points recorded yet.
      </div>
    );
  }

  let cumulativeAngle = 0;
  const slices = FOUR_REALMS.map(realm => {
    const value = Math.max(0, Number(stats?.[realm] ?? 0));
    const percentage = value / totalStatPoints;
    const slice = {
      realm,
      value,
      percentage,
      startAngle: cumulativeAngle,
      color: realmColors[realm],
    };
    cumulativeAngle += percentage * 360;
    return slice;
  }).filter(s => s.percentage > 0);

  return (
    <div className="flex flex-col sm:flex-row items-center justify-center gap-6 py-2">
      <svg viewBox={`0 0 ${size} ${size}`} className="w-44 h-44 shrink-0">
        {slices.map(slice => (
          <PieChartSlice
            key={slice.realm}
            color={slice.color}
            percentage={slice.percentage}
            startAngle={slice.startAngle}
            radius={radius}
            center={center}
          />
        ))}
      </svg>

      <div className="space-y-2 w-full max-w-[220px]">
        {slices.map(slice => (
          <div
            key={slice.realm}
            className="flex items-center justify-between text-xs font-mono tabular-nums"
          >
            <div className="flex items-center gap-2">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: slice.color }}
              />
              <span className="text-text-secondary font-sans font-semibold text-sm">
                {slice.realm}
              </span>
            </div>
            <span className="text-text-primary">
              {(slice.percentage * 100).toFixed(1)}% ({slice.value})
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

export default RealmDistributionPieChart;
