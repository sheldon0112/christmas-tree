import { useEffect, useRef } from 'react';

type Spark = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  color: string;
};

export function StarDust({ onBurst }: { onBurst: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const scene = canvas.parentElement!;
    const ctx = canvas.getContext('2d')!;
    const sparks: Spark[] = [];
    let frame = 0;
    let previous = 0;
    let start: PointerEvent | undefined;

    function resize() {
      const ratio = Math.min(devicePixelRatio, 2);
      canvas.width = scene.clientWidth * ratio;
      canvas.height = scene.clientHeight * ratio;
      ctx.scale(ratio, ratio);
      ctx.globalCompositeOperation = 'lighter';
    }

    function draw(time: number) {
      const delta = Math.min((time - previous) / 1000, 0.05);
      previous = time;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (let i = sparks.length - 1; i >= 0; i--) {
        const spark = sparks[i];
        spark.age += delta;
        if (spark.age >= spark.life) {
          sparks.splice(i, 1);
          continue;
        }
        spark.vy += 80 * delta;
        const fade = 1 - spark.age / spark.life;
        ctx.strokeStyle = spark.color;
        ctx.globalAlpha = fade;
        ctx.lineWidth = spark.size * fade;
        ctx.beginPath();
        ctx.moveTo(spark.x - spark.vx * 0.03, spark.y - spark.vy * 0.03);
        spark.x += spark.vx * delta;
        spark.y += spark.vy * delta;
        ctx.lineTo(spark.x, spark.y);
        ctx.stroke();
        ctx.fillStyle = '#fff4c9';
        ctx.fillRect(spark.x - 1, spark.y - 1, spark.size, spark.size);
      }
      frame = sparks.length ? requestAnimationFrame(draw) : 0;
    }

    function emit(event: PointerEvent, burst: boolean) {
      const bounds = canvas.getBoundingClientRect();
      const color = ['#ffb039', '#62dfff', '#ff77aa'][Math.floor(Math.random() * 3)];
      for (let i = 0; i < (burst ? 108 : 3); i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = burst ? 45 + Math.random() * 155 : Math.random() * 44;
        sparks.push({
          x: event.clientX - bounds.left,
          y: event.clientY - bounds.top,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          age: 0,
          life: (burst ? 0.9 : 0.25) + Math.random() * 0.35,
          size: 1 + Math.random() * 2,
          color: burst && i % 3 ? color : '#ffc356',
        });
      }
      if (!frame) frame = requestAnimationFrame(draw);
    }

    function down(event: PointerEvent) {
      start = event.isPrimary && event.button === 0 ? event : undefined;
    }
    function move(event: PointerEvent) {
      if (start && Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY) > 6)
        start = undefined;
      emit(event, false);
    }
    function up(event: PointerEvent) {
      if (start?.pointerId === event.pointerId) {
        emit(event, true);
        onBurst();
      }
      start = undefined;
    }
    const observer = new ResizeObserver(resize);
    observer.observe(scene);
    scene.addEventListener('pointerdown', down);
    scene.addEventListener('pointermove', move);
    scene.addEventListener('pointerup', up);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      scene.removeEventListener('pointerdown', down);
      scene.removeEventListener('pointermove', move);
      scene.removeEventListener('pointerup', up);
    };
  }, [onBurst]);
  return <canvas className="dust" ref={ref} aria-hidden="true" />;
}
