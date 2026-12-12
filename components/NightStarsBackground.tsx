'use client';

import React, { useEffect, useRef } from 'react';

interface Star {
  x: number;
  y: number;
  radius: number;
  baseAlpha: number;
  twinkleSpeed: number;
  twinklePhase: number;
  driftX: number;
  driftY: number;
  hue: 'white' | 'cyan' | 'indigo';
}

interface ShootingStar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  length: number;
  life: number;
  maxLife: number;
}

export function NightStarsBackground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let stars: Star[] = [];
    let shootingStar: ShootingStar | null = null;
    let nextShootAt = performance.now() + 3500 + Math.random() * 4500;
    let rafId = 0;

    const createStars = (w: number, h: number): Star[] => {
      const area = w * h;
      const count = Math.max(70, Math.min(180, Math.floor(area / 9500)));
      const list: Star[] = [];
      for (let i = 0; i < count; i++) {
        const tier = Math.random();
        const radius =
          tier > 0.9 ? 1.7 + Math.random() * 0.7 : tier > 0.55 ? 1.1 + Math.random() * 0.5 : 0.6 + Math.random() * 0.45;
        const hueRoll = Math.random();
        const hue: Star['hue'] =
          hueRoll > 0.82 ? 'cyan' : hueRoll > 0.64 ? 'indigo' : 'white';
        list.push({
          x: Math.random() * w,
          y: Math.random() * h,
          radius,
          baseAlpha: 0.35 + Math.random() * 0.6,
          twinkleSpeed: 0.0012 + Math.random() * 0.0024,
          twinklePhase: Math.random() * Math.PI * 2,
          driftX: (Math.random() - 0.5) * 0.06,
          driftY: -0.02 - Math.random() * 0.06,
          hue,
        });
      }
      return list;
    };

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      width = Math.max(1, Math.floor(rect.width));
      height = Math.max(1, Math.floor(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      stars = createStars(width, height);
    };

    const getColor = (hue: Star['hue'], alpha: number) => {
      if (hue === 'cyan') return `rgba(165, 243, 252, ${alpha})`;
      if (hue === 'indigo') return `rgba(199, 210, 254, ${alpha})`;
      return `rgba(248, 250, 252, ${alpha})`;
    };

    const drawFrame = (now: number) => {
      ctx.clearRect(0, 0, width, height);

      // Subtle starfield stars
      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        if (!prefersReducedMotion) {
          s.x += s.driftX;
          s.y += s.driftY;
          if (s.y < -4) s.y = height + 4;
          if (s.x < -4) s.x = width + 4;
          if (s.x > width + 4) s.x = -4;
        }

        const twinkle = prefersReducedMotion
          ? 0.85
          : 0.5 + 0.5 * Math.sin(now * s.twinkleSpeed + s.twinklePhase);
        const alpha = Math.max(0.12, Math.min(1, s.baseAlpha * (0.45 + 0.55 * twinkle)));

        ctx.beginPath();
        ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
        ctx.fillStyle = getColor(s.hue, alpha);
        ctx.fill();

        if (s.radius > 1.55 && alpha > 0.65) {
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.radius * 2.4, 0, Math.PI * 2);
          ctx.fillStyle = getColor(s.hue, alpha * 0.16);
          ctx.fill();
        }
      }

      // Occasional delicate shooting star
      if (!prefersReducedMotion) {
        if (!shootingStar && now >= nextShootAt && width > 320) {
          const startX = width * (0.2 + Math.random() * 0.7);
          const startY = height * (0.04 + Math.random() * 0.28);
          shootingStar = {
            x: startX,
            y: startY,
            vx: -7.5 - Math.random() * 3.5,
            vy: 3.2 + Math.random() * 2.2,
            length: 70 + Math.random() * 55,
            life: 0,
            maxLife: 34 + Math.random() * 14,
          };
          nextShootAt = now + 5500 + Math.random() * 6500;
        }

        if (shootingStar) {
          shootingStar.x += shootingStar.vx;
          shootingStar.y += shootingStar.vy;
          shootingStar.life += 1;

          const progress = shootingStar.life / shootingStar.maxLife;
          const opacity =
            progress < 0.2
              ? progress / 0.2
              : Math.max(0, 1 - (progress - 0.2) / 0.8);

          const speed = Math.hypot(shootingStar.vx, shootingStar.vy) || 1;
          const tailX = shootingStar.x - (shootingStar.vx / speed) * shootingStar.length;
          const tailY = shootingStar.y - (shootingStar.vy / speed) * shootingStar.length;

          const grad = ctx.createLinearGradient(
            shootingStar.x,
            shootingStar.y,
            tailX,
            tailY
          );
          grad.addColorStop(0, `rgba(224, 242, 254, ${opacity * 0.9})`);
          grad.addColorStop(0.35, `rgba(45, 212, 191, ${opacity * 0.45})`);
          grad.addColorStop(1, 'rgba(15, 23, 42, 0)');

          ctx.strokeStyle = grad;
          ctx.lineWidth = 1.6;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(shootingStar.x, shootingStar.y);
          ctx.lineTo(tailX, tailY);
          ctx.stroke();

          if (shootingStar.life >= shootingStar.maxLife) {
            shootingStar = null;
          }
        }
      }

      if (!prefersReducedMotion) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    resize();
    drawFrame(performance.now());

    const observer = new ResizeObserver(() => {
      resize();
      if (prefersReducedMotion) {
        drawFrame(performance.now());
      }
    });
    if (canvas.parentElement) {
      observer.observe(canvas.parentElement);
    }

    return () => {
      observer.disconnect();
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden bg-[radial-gradient(ellipse_at_top,#101d3b_0%,#060b18_55%,#02040a_100%)]"
    >
      {/* Soft ambient night nebula glow */}
      <div className="absolute -top-24 right-1/4 h-96 w-96 rounded-full bg-teal-500/[0.06] blur-3xl" />
      <div className="absolute bottom-1/4 -left-24 h-80 w-80 rounded-full bg-indigo-500/[0.08] blur-3xl" />
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full block" />
    </div>
  );
}
