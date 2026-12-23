import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BlendFunction, Effect, EffectAttribute } from 'postprocessing';
import * as THREE from 'three';

export function Ribbons({ formed, height, radius }: { formed: boolean; height: number; radius: number }) {
  const group = useRef<THREE.Group>(null);
  const material = useRef<THREE.PointsMaterial>(null);
  const positions = useMemo(() => {
    const points = [];
    for (let i = 0; i < 2600; i++) {
      const t = Math.sqrt(Math.random());
      const angle = t * Math.PI * 4.5 + (i % 2) * Math.PI;
      const spread = i % 3 === 0 ? 0.78 : 0.16;
      const r = radius * t + 0.95 + (Math.random() - 0.5) * spread;
      const y = height * (0.5 - t) + (Math.random() - 0.5) * spread;
      points.push(r * Math.cos(angle), y, r * Math.sin(angle));
    }
    return new Float32Array(points);
  }, [height, radius]);

  useFrame((_, delta) => {
    const ribbon = group.current!;
    ribbon.rotation.y += delta * 0.24;
    const particles = material.current!;
    particles.opacity = THREE.MathUtils.damp(particles.opacity, formed ? 0.85 : 0, 4, delta);
    ribbon.visible = particles.opacity > 0.005;
  });

  return (
    <group ref={group}>
      <points>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        </bufferGeometry>
        <pointsMaterial
          ref={material}
          color="#ffac38"
          size={0.235}
          transparent
          opacity={0}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </points>
    </group>
  );
}

const winterShader = /* glsl */ `
  uniform vec3 coolTint;
  uniform vec3 warmTint;
  uniform float waterline;
  uniform float glow;
  uniform vec2 starCenter;

  float hash(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973));
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  float snow(vec2 p, float density, float speed, float radius) {
    p.y += time * speed;
    p.x += sin(time * 0.6 + p.y * 3.0) * 0.025 + time * speed * 0.18;
    vec2 cell = floor(p * density);
    float seed = hash(cell);
    vec2 offset = vec2(seed, hash(cell + 7.1)) * 0.76 + 0.12;
    float distanceToFlake = length(fract(p * density) - offset);
    float size = radius * (0.55 + seed);
    return (1.0 - smoothstep(0.0, size, distanceToFlake)) * (0.2 + seed);
  }

  vec3 sky(vec2 uv) {
    float x = uv.x * aspect;
    float drift = x * 5.0 + time * 0.17;
    float wave = 0.78 + 0.07 * sin(drift) + 0.035 * sin(2.3 * drift - time * 0.29);
    float curtain = uv.y - wave;
    float rays = 0.75 + 0.15 * sin(46.0 * drift) + 0.1 * sin(71.0 * drift);
    float light = exp(-abs(curtain) * (curtain < 0.0 ? 36.0 : 11.0));
    vec3 tint = mix(vec3(0.01,0.85,0.56), vec3(0.28,0.15,0.9), smoothstep(0.0,0.18,curtain));
    vec3 color = tint * light * rays * (0.07 + 0.045 * sin(drift * 3.0));

    float cycle = (time + 4.1) / 7.5;
    float seed = hash(vec2(floor(cycle), 3.4));
    float flight = (fract(cycle) - 0.36 * seed) * 7.0;
    if (flight > 0.0 && flight < 1.0) {
      vec2 origin = vec2(0.28 + 0.68 * seed, 0.99 - seed * 0.12);
      vec2 direction = normalize(vec2(-1.0, -0.51));
      vec2 d = (uv - origin) * vec2(aspect, 1.0) - direction * flight * 0.53;
      float tail = -dot(direction, d);
      float width = abs(dot(d, vec2(-direction.y, direction.x)));
      float trail = exp(-width * 650.0 - abs(tail) * 22.0) * step(0.0, tail);
      color += vec3(0.58,0.84,1.0) * (trail + exp(-length(d)*310.0)) * sin(flight * 3.14159);
    }
    return color;
  }

  void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
    vec3 color = inputColor.rgb;
    float strength = max(color.r, max(color.g, color.b));
    vec3 tint = mix(coolTint, warmTint, smoothstep(-0.05,0.13,color.r - color.b));
    color = mix(color, tint * strength, 0.42);
    float depth = waterline - uv.y;
    if (depth > 0.0 && glow > 0.001) {
      float ripple = sin(uv.y*310.0 + time*1.6) + sin(uv.y*570.0 - time + uv.x*16.0);
      vec2 reflected = vec2(uv.x + ripple * (0.001 + depth*0.032) / aspect,
                            waterline + depth*2.28 + ripple*0.004);
      vec2 blur = vec2(0.007 / aspect, 0.0);
      vec3 mirror = texture2D(inputBuffer, reflected).rgb * 0.5;
      mirror += (texture2D(inputBuffer, reflected + blur).rgb + texture2D(inputBuffer, reflected - blur).rgb) * 0.25;
      color += mirror * vec3(0.6,0.8,1.0) * glow * 0.45 * exp(-depth*7.0) * smoothstep(0.0,0.015,depth);
    }
    if (uv.y > 0.52) color += sky(uv) * (0.35 + coolTint);
    vec2 p = uv * vec2(aspect, 1.0);
    float flakes = snow(p, 28.0, 0.035, 0.047) * 0.38
                 + snow(p, 14.0, 0.066, 0.052) * 0.53
                 + snow(p, 6.0, 0.105, 0.055) * 0.29;
    color += vec3(0.78,0.91,1.0) * flakes;
    vec2 d = abs((uv - starCenter) * vec2(aspect, 1.0));
    float flare = exp(-length(d) * 52.0) + exp(-min(d.x,d.y)*520.0 - max(d.x,d.y)*35.0);
    color += warmTint * flare * glow * (0.66 + 0.24 * sin(time*2.4));
    outputColor = vec4(color, inputColor.a);
  }
`;

export function WinterScene({
  theme,
  formed,
  baseY,
  starY,
}: {
  theme: { tint: string; accent: string };
  formed: boolean;
  baseY: number;
  starY: number;
}) {
  const effect = useMemo(
    () =>
      new Effect('WinterScene', winterShader, {
        blendFunction: BlendFunction.NORMAL,
        attributes: EffectAttribute.CONVOLUTION,
        uniforms: new Map<string, THREE.Uniform>([
          ['coolTint', new THREE.Uniform(new THREE.Color())],
          ['warmTint', new THREE.Uniform(new THREE.Color())],
          ['waterline', new THREE.Uniform(0)],
          ['glow', new THREE.Uniform(0)],
          ['starCenter', new THREE.Uniform(new THREE.Vector2())],
        ]),
      }),
    [],
  );
  const colors = useMemo(
    () => ({
      cool: new THREE.Color(theme.tint),
      warm: new THREE.Color(theme.accent),
    }),
    [theme],
  );
  const point = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera }, delta) => {
    const uniforms = effect.uniforms;
    const blend = 1 - Math.exp(-3.2 * delta);
    uniforms.get('coolTint')!.value.lerp(colors.cool, blend);
    uniforms.get('warmTint')!.value.lerp(colors.warm, blend);
    const glow = uniforms.get('glow')!;
    glow.value = THREE.MathUtils.damp(glow.value, formed ? 1 : 0, 4, delta);
    point.set(0, baseY, 0).project(camera);
    uniforms.get('waterline')!.value = 0.5 + point.y * 0.5;
    point.set(0, starY, 0).project(camera);
    uniforms.get('starCenter')!.value.set(0.5 + point.x * 0.5, 0.5 + point.y * 0.5);
  });
  return <primitive object={effect} />;
}
