import React, { useEffect, useRef } from 'react';

interface Crack {
  x: number;
  y: number;
  born: number;
  rays: { angle: number; length: number; segments: { dx: number; dy: number }[] }[];
}

const CRACK_LIFETIME_MS = 1600;
const MAX_CRACKS = 14;

function buildCrack(x: number, y: number): Crack {
  const rayCount = 7 + Math.floor(Math.random() * 5);
  const rays: Crack['rays'] = [];
  for (let i = 0; i < rayCount; i += 1) {
    const angle = (i / rayCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.5;
    const length = 46 + Math.random() * 110;
    const segments = 3 + Math.floor(Math.random() * 3);
    const steps: { dx: number; dy: number }[] = [];
    let px = 0;
    let py = 0;
    for (let s = 0; s < segments; s += 1) {
      const stepLen = length / segments;
      const wobble = (Math.random() - 0.5) * 0.7;
      px += Math.cos(angle + wobble) * stepLen;
      py += Math.sin(angle + wobble) * stepLen;
      steps.push({ dx: px, dy: py });
    }
    rays.push({ angle, length, segments: steps });
  }
  return { x, y, born: performance.now(), rays };
}

/**
 * Full-screen decorative layer that draws a broken-glass crack ripple at the
 * pointer position. Purely visual (`pointer-events-none`) so every control
 * underneath stays fully interactive; cracks fade out smoothly.
 */
export const GlassCrackOverlay: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cracksRef = useRef<Crack[]>([]);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const onPointerDown = (event: PointerEvent) => {
      cracksRef.current.push(buildCrack(event.clientX, event.clientY));
      if (cracksRef.current.length > MAX_CRACKS) {
        cracksRef.current = cracksRef.current.slice(-MAX_CRACKS);
      }
    };
    window.addEventListener('pointerdown', onPointerDown, { passive: true });

    const draw = (now: number) => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      ctx.clearRect(0, 0, w, h);

      cracksRef.current = cracksRef.current.filter((crack) => now - crack.born < CRACK_LIFETIME_MS);

      for (const crack of cracksRef.current) {
        const age = (now - crack.born) / CRACK_LIFETIME_MS;
        // Fast fade-in, slow fade-out.
        const alpha = age < 0.15 ? age / 0.15 : 1 - (age - 0.15) / 0.85;
        const spread = 0.35 + age * 0.65;

        // Impact glow.
        const glow = ctx.createRadialGradient(crack.x, crack.y, 0, crack.x, crack.y, 120);
        glow.addColorStop(0, `rgba(153, 246, 228, ${0.55 * alpha})`);
        glow.addColorStop(0.4, `rgba(45, 212, 191, ${0.3 * alpha})`);
        glow.addColorStop(1, 'rgba(45, 212, 191, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(crack.x, crack.y, 120, 0, Math.PI * 2);
        ctx.fill();

        // Shard lines.
        for (const ray of crack.rays) {
          ctx.strokeStyle = `rgba(240, 253, 250, ${0.95 * alpha})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(crack.x, crack.y);
          let lx = crack.x;
          let ly = crack.y;
          for (const seg of ray.segments) {
            const tx = crack.x + seg.dx * spread;
            const ty = crack.y + seg.dy * spread;
            // Slight per-segment jitter for a fractured look.
            const jx = (Math.random() - 0.5) * 1.6;
            const jy = (Math.random() - 0.5) * 1.6;
            const mx = lx + (tx - lx) * 0.5 + jx;
            const my = ly + (ty - ly) * 0.5 + jy;
            ctx.quadraticCurveTo(mx, my, tx, ty);
            lx = tx;
            ly = ty;
          }
          ctx.stroke();

          // Secondary hairline branch on longer rays.
          if (ray.length > 90 && alpha > 0.4) {
            const mid = ray.segments[Math.floor(ray.segments.length / 2)];
            if (mid) {
              const bx = crack.x + mid.dx * spread;
              const by = crack.y + mid.dy * spread;
              const ba = ray.angle + (Math.random() > 0.5 ? 0.7 : -0.7);
              const bl = 22 + Math.random() * 30;
              ctx.strokeStyle = `rgba(153, 246, 228, ${0.75 * alpha})`;
              ctx.lineWidth = 1.1;
              ctx.beginPath();
              ctx.moveTo(bx, by);
              ctx.lineTo(bx + Math.cos(ba) * bl, by + Math.sin(ba) * bl);
              ctx.stroke();
            }
          }
        }
      }

      rafRef.current = requestAnimationFrame(draw);
    };
    rafRef.current = requestAnimationFrame(draw);

    return () => {
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointerdown', onPointerDown);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 h-full w-full"
    />
  );
};
