import React, { useId } from 'react';
import { View } from 'react-native';
import Svg, { Path, Defs, LinearGradient, Stop } from 'react-native-svg';
import { useColors } from '@/hooks/useColors';

interface Props {
  data: number[];
  width?: number;
  height?: number;
  color?: string;
  showFill?: boolean;
}

function normalize(values: number[], height: number, padding = 4): number[] {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  return values.map((v) => padding + ((max - v) / range) * (height - padding * 2));
}

function buildPath(xs: number[], ys: number[]): string {
  if (xs.length < 2) return '';
  const points = xs.map((x, i) => [x, ys[i]] as [number, number]);
  let d = `M ${points[0][0]} ${points[0][1]}`;
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1];
    const [x1, y1] = points[i];
    const cpx = (x0 + x1) / 2;
    d += ` C ${cpx} ${y0} ${cpx} ${y1} ${x1} ${y1}`;
  }
  return d;
}

function buildFill(xs: number[], ys: number[], height: number): string {
  const line = buildPath(xs, ys);
  if (!line) return '';
  const last = xs[xs.length - 1];
  const first = xs[0];
  return `${line} L ${last} ${height} L ${first} ${height} Z`;
}

export function TrendSparkline({ data, width = 80, height = 32, color, showFill = true }: Props) {
  const colors = useColors();
  const lineColor = color ?? colors.chartLine;
  const uid = useId();
  const gradId = `grad-${uid.replace(/:/g, '')}`;

  if (!data || data.length < 2) return <View style={{ width, height }} />;

  const ys = normalize(data, height);
  const step = width / (data.length - 1);
  const xs = data.map((_, i) => i * step);

  const linePath = buildPath(xs, ys);
  const fillPath = buildFill(xs, ys, height);

  return (
    <Svg width={width} height={height}>
      {showFill && (
        <Defs>
          <LinearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor={lineColor} stopOpacity="0.3" />
            <Stop offset="100%" stopColor={lineColor} stopOpacity="0" />
          </LinearGradient>
        </Defs>
      )}
      {showFill && (
        <Path d={fillPath} fill={`url(#${gradId})`} />
      )}
      <Path d={linePath} stroke={lineColor} strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
