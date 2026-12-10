import React, { useMemo, useState } from 'react';
import { formatNumber } from '../utils/dataLoader';

export interface BarDatum {
  label: string;
  value: number;
  sublabel?: string;
}

export function VerticalBarChart({
  data,
  color = '#0F8B8D',
  unit = 'm³/yr',
  decimals = 0,
  height = 290,
}: {
  data: BarDatum[];
  color?: string;
  unit?: string;
  decimals?: number;
  height?: number;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const width = 680;
  const pad = { top: 20, right: 16, bottom: 84, left: 68 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const maxVal = useMemo(() => {
    const m = Math.max(...data.map((d) => d.value), 1);
    return m * 1.12;
  }, [data]);

  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const barStep = data.length > 0 ? plotW / data.length : plotW;
  const barW = Math.min(38, Math.max(12, barStep * 0.62));

  return (
    <div className="relative w-full">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto overflow-visible" role="img">
        {ticks.map((t) => {
          const y = pad.top + plotH * (1 - t);
          const val = maxVal * t;
          return (
            <g key={t}>
              <line x1={pad.left} x2={width - pad.right} y1={y} y2={y} stroke="#E2E8F0" strokeDasharray="3 3" />
              <text
                x={pad.left - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-[#64748B] text-[10px] font-mono tabular-nums"
              >
                {val >= 1000 ? `${(val / 1000).toFixed(val >= 10000 ? 0 : 1)}k` : formatNumber(val, decimals)}
              </text>
            </g>
          );
        })}

        {data.map((d, i) => {
          const cx = pad.left + barStep * i + barStep / 2;
          const barH = Math.max(2, (d.value / maxVal) * plotH);
          const y = pad.top + plotH - barH;
          const isHovered = hoveredIdx === i;
          const shortLabel = d.label.length > 18 ? `${d.label.slice(0, 16)}…` : d.label;

          return (
            <g
              key={d.label}
              onMouseEnter={() => setHoveredIdx(i)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="cursor-pointer"
            >
              <rect
                x={cx - barW / 2}
                y={y}
                width={barW}
                height={barH}
                rx={4}
                fill={color}
                opacity={hoveredIdx === null || isHovered ? 0.95 : 0.45}
              />
              <text
                x={cx}
                y={pad.top + plotH + 14}
                textAnchor="end"
                transform={`rotate(-32 ${cx} ${pad.top + plotH + 14})`}
                className="fill-[#475569] text-[10px]"
              >
                {shortLabel}
              </text>
            </g>
          );
        })}
      </svg>

      {hoveredIdx !== null && data[hoveredIdx] && (
        <div className="pointer-events-none absolute top-2 right-2 rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 shadow-sm text-xs">
          <div className="font-semibold text-[#17365D]">{data[hoveredIdx].label}</div>
          <div className="mt-0.5 font-mono tabular-nums text-[#0F172A]">
            {formatNumber(data[hoveredIdx].value, decimals)} {unit}
          </div>
          {data[hoveredIdx].sublabel && (
            <div className="text-[#64748B] mt-0.5">{data[hoveredIdx].sublabel}</div>
          )}
        </div>
      )}
    </div>
  );
}

export interface GroupedBarDatum {
  label: string;
  seriesA: number;
  seriesB: number;
  extra?: string;
}

export function GroupedBarChart({
  data,
  labelA,
  labelB,
  colorA = '#0F8B8D',
  colorB = '#17365D',
  unit = 'm³/yr',
  height = 290,
}: {
  data: GroupedBarDatum[];
  labelA: string;
  labelB: string;
  colorA?: string;
  colorB?: string;
  unit?: string;
  height?: number;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const width = 680;
  const pad = { top: 20, right: 16, bottom: 86, left: 68 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const maxVal = useMemo(() => {
    const m = Math.max(...data.flatMap((d) => [d.seriesA, d.seriesB]), 1);
    return m * 1.12;
  }, [data]);

  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const groupStep = data.length > 0 ? plotW / data.length : plotW;
  const subBarW = Math.min(22, Math.max(8, groupStep * 0.3));

  return (
    <div className="relative w-full">
      <div className="mb-2 flex flex-wrap items-center gap-4 text-xs text-[#475569]">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: colorA }} />
          {labelA}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: colorB }} />
          {labelB}
        </span>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto overflow-visible" role="img">
        {ticks.map((t) => {
          const y = pad.top + plotH * (1 - t);
          const val = maxVal * t;
          return (
            <g key={t}>
              <line x1={pad.left} x2={width - pad.right} y1={y} y2={y} stroke="#E2E8F0" strokeDasharray="3 3" />
              <text
                x={pad.left - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-[#64748B] text-[10px] font-mono tabular-nums"
              >
                {val >= 1000 ? `${(val / 1000).toFixed(0)}k` : formatNumber(val, 0)}
              </text>
            </g>
          );
        })}

        {data.map((d, i) => {
          const cx = pad.left + groupStep * i + groupStep / 2;
          const hA = Math.max(2, (d.seriesA / maxVal) * plotH);
          const hB = Math.max(2, (d.seriesB / maxVal) * plotH);
          const isHovered = hoveredIdx === i;
          const shortLabel = d.label.replace(' University', '').replace(' Campus', '').replace(' Institute of Technology', ' Inst.');

          return (
            <g
              key={d.label}
              onMouseEnter={() => setHoveredIdx(i)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="cursor-pointer"
            >
              <rect
                x={cx - subBarW - 2}
                y={pad.top + plotH - hA}
                width={subBarW}
                height={hA}
                rx={3}
                fill={colorA}
                opacity={hoveredIdx === null || isHovered ? 0.95 : 0.45}
              />
              <rect
                x={cx + 2}
                y={pad.top + plotH - hB}
                width={subBarW}
                height={hB}
                rx={3}
                fill={colorB}
                opacity={hoveredIdx === null || isHovered ? 0.95 : 0.45}
              />
              <text
                x={cx}
                y={pad.top + plotH + 14}
                textAnchor="end"
                transform={`rotate(-28 ${cx} ${pad.top + plotH + 14})`}
                className="fill-[#475569] text-[10px]"
              >
                {shortLabel}
              </text>
            </g>
          );
        })}
      </svg>

      {hoveredIdx !== null && data[hoveredIdx] && (
        <div className="pointer-events-none absolute top-8 right-2 rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 shadow-sm text-xs">
          <div className="font-semibold text-[#17365D]">{data[hoveredIdx].label}</div>
          <div className="mt-1 flex items-center justify-between gap-4 font-mono tabular-nums">
            <span className="text-[#0F8B8D]">{labelA}:</span>
            <span>{formatNumber(data[hoveredIdx].seriesA, 0)} {unit}</span>
          </div>
          <div className="flex items-center justify-between gap-4 font-mono tabular-nums">
            <span className="text-[#17365D]">{labelB}:</span>
            <span>{formatNumber(data[hoveredIdx].seriesB, 0)} {unit}</span>
          </div>
          {data[hoveredIdx].extra && <div className="text-[#64748B] mt-1">{data[hoveredIdx].extra}</div>}
        </div>
      )}
    </div>
  );
}

export function HorizontalBarList({
  items,
  color = '#0F8B8D',
  unit = 'm³/yr',
  decimals = 0,
  onSelect,
}: {
  items: Array<{ id?: string; label: string; sublabel?: string; value: number }>;
  color?: string;
  unit?: string;
  decimals?: number;
  onSelect?: (id: string) => void;
}) {
  const maxVal = Math.max(...items.map((x) => x.value), 1);

  return (
    <div className="space-y-2.5">
      {items.map((item) => {
        const pct = Math.max(2, (item.value / maxVal) * 100);
        const clickable = Boolean(item.id && onSelect);
        return (
          <div
            key={`${item.id ?? item.label}`}
            onClick={() => clickable && item.id && onSelect?.(item.id)}
            className={`group rounded-lg px-2 py-1.5 transition-colors ${
              clickable ? 'cursor-pointer hover:bg-[#F1F5F9]' : ''
            }`}
          >
            <div className="flex items-baseline justify-between gap-3 text-xs">
              <div className="min-w-0">
                <span className="font-medium text-[#0F172A] truncate block">{item.label}</span>
                {item.sublabel && <span className="text-[11px] text-[#64748B] truncate block">{item.sublabel}</span>}
              </div>
              <span className="shrink-0 font-mono tabular-nums font-medium text-[#17365D]">
                {formatNumber(item.value, decimals)} {unit}
              </span>
            </div>
            <div className="mt-1.5 h-2 w-full rounded-full bg-[#E2E8F0]/70 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{ width: `${pct}%`, backgroundColor: color }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export interface BoxSummary {
  label: string;
  min: number;
  q25: number;
  median: number;
  q75: number;
  max: number;
  count: number;
}

export function CampusBoxPlotChart({ data }: { data: BoxSummary[] }) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const width = 680;
  const height = 285;
  const pad = { top: 20, right: 16, bottom: 84, left: 60 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const { minY, maxY } = useMemo(() => {
    const mins = data.map((d) => d.min);
    const maxs = data.map((d) => d.max);
    const lo = Math.max(0, Math.floor((Math.min(...mins, 400) - 100) / 100) * 100);
    const hi = Math.ceil((Math.max(...maxs, 2000) + 100) / 100) * 100;
    return { minY: lo, maxY: hi };
  }, [data]);

  const toY = (val: number) => pad.top + plotH - ((val - minY) / Math.max(1, maxY - minY)) * plotH;
  const step = data.length > 0 ? plotW / data.length : plotW;
  const boxW = Math.min(28, Math.max(14, step * 0.44));
  const ticks = [0, 0.25, 0.5, 0.75, 1];

  return (
    <div className="relative w-full">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto overflow-visible" role="img">
        {ticks.map((t) => {
          const val = minY + (maxY - minY) * t;
          const y = toY(val);
          return (
            <g key={t}>
              <line x1={pad.left} x2={width - pad.right} y1={y} y2={y} stroke="#E2E8F0" strokeDasharray="3 3" />
              <text x={pad.left - 8} y={y + 4} textAnchor="end" className="fill-[#64748B] text-[10px] font-mono tabular-nums">
                {formatNumber(val, 0)}
              </text>
            </g>
          );
        })}

        {data.map((d, i) => {
          const cx = pad.left + step * i + step / 2;
          const yMin = toY(d.min);
          const yQ25 = toY(d.q25);
          const yMed = toY(d.median);
          const yQ75 = toY(d.q75);
          const yMax = toY(d.max);
          const isHovered = hoveredIdx === i;
          const shortLabel = d.label.replace(' University', '').replace(' Campus', '').replace(' Institute of Technology', ' Inst.');

          return (
            <g
              key={d.label}
              onMouseEnter={() => setHoveredIdx(i)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="cursor-pointer"
            >
              <line x1={cx} x2={cx} y1={yMax} y2={yMin} stroke="#17365D" strokeWidth={1.5} opacity={isHovered ? 1 : 0.7} />
              <line x1={cx - boxW * 0.35} x2={cx + boxW * 0.35} y1={yMax} y2={yMax} stroke="#17365D" strokeWidth={1.5} />
              <line x1={cx - boxW * 0.35} x2={cx + boxW * 0.35} y1={yMin} y2={yMin} stroke="#17365D" strokeWidth={1.5} />
              <rect
                x={cx - boxW / 2}
                y={yQ75}
                width={boxW}
                height={Math.max(2, yQ25 - yQ75)}
                rx={3}
                fill="#0F8B8D"
                fillOpacity={isHovered ? 0.85 : 0.6}
                stroke="#17365D"
                strokeWidth={1.25}
              />
              <line x1={cx - boxW / 2} x2={cx + boxW / 2} y1={yMed} y2={yMed} stroke="#FFFFFF" strokeWidth={2} />
              <text
                x={cx}
                y={pad.top + plotH + 14}
                textAnchor="end"
                transform={`rotate(-28 ${cx} ${pad.top + plotH + 14})`}
                className="fill-[#475569] text-[10px]"
              >
                {shortLabel}
              </text>
            </g>
          );
        })}
      </svg>

      {hoveredIdx !== null && data[hoveredIdx] && (
        <div className="pointer-events-none absolute top-2 right-2 rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 shadow-sm text-xs">
          <div className="font-semibold text-[#17365D]">{data[hoveredIdx].label}</div>
          <div className="mt-1 grid grid-cols-2 gap-x-4 gap-y-0.5 font-mono tabular-nums text-[11px]">
            <span className="text-[#64748B]">Max:</span><span>{formatNumber(data[hoveredIdx].max, 0)} mm</span>
            <span className="text-[#64748B]">Q75:</span><span>{formatNumber(data[hoveredIdx].q75, 0)} mm</span>
            <span className="text-[#0F8B8D] font-semibold">Median:</span><span className="font-semibold">{formatNumber(data[hoveredIdx].median, 0)} mm</span>
            <span className="text-[#64748B]">Q25:</span><span>{formatNumber(data[hoveredIdx].q25, 0)} mm</span>
            <span className="text-[#64748B]">Min:</span><span>{formatNumber(data[hoveredIdx].min, 0)} mm</span>
          </div>
        </div>
      )}
    </div>
  );
}

export interface ScatterPoint {
  id: string;
  name: string;
  campus: string;
  type: string;
  x: number;
  y: number;
  coverage: number;
  roofCondition: string;
}

const CONDITION_COLORS: Record<string, string> = {
  Good: '#3A9D5D',
  Fair: '#0F8B8D',
  'Needs Maintenance': '#C56B43',
};

export function ScatterPlotChart({
  points,
  onSelectBuilding,
}: {
  points: ScatterPoint[];
  onSelectBuilding?: (id: string) => void;
}) {
  const [hovered, setHovered] = useState<ScatterPoint | null>(null);
  const width = 680;
  const height = 285;
  const pad = { top: 18, right: 20, bottom: 44, left: 68 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const { maxX, maxY } = useMemo(() => {
    const mx = Math.max(...points.map((p) => p.x), 500) * 1.05;
    const my = Math.max(...points.map((p) => p.y), 500) * 1.08;
    return { maxX: mx, maxY: my };
  }, [points]);

  const toX = (v: number) => pad.left + (v / maxX) * plotW;
  const toY = (v: number) => pad.top + plotH - (v / maxY) * plotH;
  const ticks = [0, 0.25, 0.5, 0.75, 1];

  return (
    <div className="relative w-full">
      <div className="mb-2 flex flex-wrap items-center gap-4 text-xs text-[#475569]">
        {Object.entries(CONDITION_COLORS).map(([cond, clr]) => (
          <span key={cond} className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: clr }} />
            {cond}
          </span>
        ))}
        <span className="text-[#64748B] ml-auto">Click any point to inspect building</span>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto overflow-visible" role="img">
        {ticks.map((t) => {
          const yVal = maxY * t;
          const y = toY(yVal);
          const xVal = maxX * t;
          const x = toX(xVal);
          return (
            <g key={t}>
              <line x1={pad.left} x2={width - pad.right} y1={y} y2={y} stroke="#E2E8F0" strokeDasharray="3 3" />
              <text x={pad.left - 8} y={y + 4} textAnchor="end" className="fill-[#64748B] text-[10px] font-mono tabular-nums">
                {yVal >= 1000 ? `${(yVal / 1000).toFixed(1)}k` : formatNumber(yVal, 0)}
              </text>
              <text x={x} y={pad.top + plotH + 16} textAnchor="middle" className="fill-[#64748B] text-[10px] font-mono tabular-nums">
                {formatNumber(xVal, 0)}
              </text>
            </g>
          );
        })}

        <text
          x={pad.left + plotW / 2}
          y={height - 4}
          textAnchor="middle"
          className="fill-[#475569] text-[11px] font-medium"
        >
          Roof Area (m²)
        </text>

        {points.map((pt) => {
          const isSelected = hovered?.id === pt.id;
          const color = CONDITION_COLORS[pt.roofCondition] ?? '#17365D';
          return (
            <circle
              key={pt.id}
              cx={toX(pt.x)}
              cy={toY(pt.y)}
              r={isSelected ? 5.5 : 3.1}
              fill={color}
              fillOpacity={isSelected ? 1 : 0.65}
              stroke={isSelected ? '#17365D' : 'none'}
              strokeWidth={1.5}
              className="cursor-pointer"
              onMouseEnter={() => setHovered(pt)}
              onMouseLeave={() => setHovered(null)}
              onClick={() => onSelectBuilding?.(pt.id)}
            />
          );
        })}
      </svg>

      {hovered && (
        <div className="pointer-events-none absolute top-8 right-2 rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 shadow-sm text-xs max-w-[230px]">
          <div className="font-semibold text-[#17365D] truncate">{hovered.name}</div>
          <div className="text-[11px] text-[#64748B] truncate">{hovered.campus} · {hovered.type}</div>
          <div className="mt-1 font-mono tabular-nums text-[11px] text-[#0F172A]">
            Roof: {formatNumber(hovered.x, 0)} m² · Harvest: {formatNumber(hovered.y, 0)} m³/yr
          </div>
          <div className="font-mono tabular-nums text-[11px] text-[#475569]">
            Coverage: {hovered.coverage.toFixed(1)}% · {hovered.roofCondition}
          </div>
        </div>
      )}
    </div>
  );
}
