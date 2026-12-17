import { useEffect, useRef } from 'react';
import type { TrackingFrame } from '../vision/types';

const CONNECTIONS: Array<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
];
const TIPS = new Set([4, 8, 12, 16, 20]);

/** Draws the 21 landmarks and skeleton for each detected hand on top of a camera preview. */
export function SkeletonCanvas({
  frame, mirrored, showLabels = false, className, width = 480, height = 360,
}: {
  frame: TrackingFrame | null;
  mirrored: boolean;
  showLabels?: boolean;
  className?: string;
  width?: number;
  height?: number;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);
    const hands = frame?.hands ?? [];
    if (hands.length === 0) return;
    const primary = frame?.primaryHandIndex ?? 0;

    hands.forEach((hand, hi) => {
      const color = hi === primary ? '#d6ff5c' : '#5fe8ff';
      const pts = hand.raw.map((p) => ({
        x: (mirrored ? 1 - p.x : p.x) * width,
        y: p.y * height,
      }));
      if (pts.length < 21) return;

      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(0,0,0,0.45)';
      ctx.lineWidth = 5;
      for (const [a, b] of CONNECTIONS) {
        ctx.beginPath();
        ctx.moveTo(pts[a].x, pts[a].y);
        ctx.lineTo(pts[b].x, pts[b].y);
        ctx.stroke();
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      for (const [a, b] of CONNECTIONS) {
        ctx.beginPath();
        ctx.moveTo(pts[a].x, pts[a].y);
        ctx.lineTo(pts[b].x, pts[b].y);
        ctx.stroke();
      }
      for (let i = 0; i < 21; i++) {
        ctx.beginPath();
        ctx.arc(pts[i].x, pts[i].y, TIPS.has(i) ? 4.5 : i === 0 ? 5 : 2.6, 0, Math.PI * 2);
        ctx.fillStyle = TIPS.has(i) ? '#ffffff' : color;
        ctx.fill();
        if (TIPS.has(i)) {
          ctx.strokeStyle = color;
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }

      // Palm centre in image coordinates (design space x is already mirrored for physical motion)
      const px = ((mirrored ? hand.x : -hand.x) * 0.5 + 0.5) * width;
      const py = (0.5 - hand.y * 0.5) * height;
      ctx.beginPath();
      ctx.arc(px, py, 7, 0, Math.PI * 2);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      if (showLabels) {
        ctx.font = '600 13px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillStyle = 'rgba(6,8,12,0.72)';
        const label = `${hand.handedness === 'Unknown' ? 'Hand' : hand.handedness} · ${hand.gesture.replace(/_/g, ' ')} · ${Math.round(hand.gestureConfidence * 100)}%`;
        const tw = ctx.measureText(label).width + 14;
        const lx = Math.max(6, Math.min(width - tw - 6, pts[0].x - 20));
        const ly = Math.max(6, pts[0].y + 14);
        ctx.fillRect(lx, ly, tw, 22);
        ctx.fillStyle = color;
        ctx.fillText(label, lx + 7, ly + 15);
      }
    });
  }, [frame, mirrored, showLabels, width, height]);

  return <canvas ref={ref} className={className} width={width} height={height} aria-hidden="true" />;
}
