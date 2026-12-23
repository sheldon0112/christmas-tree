import { StarDust } from './StarDust';
import { GestureController } from './GestureController';
import type { SceneState } from './gestures';
import { useState, useCallback, useMemo, useRef, useEffect, Suspense } from 'react';
import { Ribbons, WinterScene } from './WinterScene';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  OrbitControls,
  Environment,
  PerspectiveCamera,
  shaderMaterial,
  Stars,
  Sparkles,
} from '@react-three/drei';
import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing';
import * as THREE from 'three';
import { MathUtils } from 'three';
import * as random from 'maath/random';

const themes = [
  { name: '极光冰晶', hue: 0, tint: '#9bdfff', accent: '#ffce7c' },
  { name: '鎏金圣诞', hue: -85, tint: '#ffb943', accent: '#fff1ac' },
  { name: '粉色初雪', hue: 92, tint: '#ff91bb', accent: '#ffe1eb' },
  { name: '紫夜星河', hue: 52, tint: '#ac80ff', accent: '#efa8ff' },
  { name: '经典圣诞', hue: -48, tint: '#57da88', accent: '#ff473b' },
];

const CONFIG = {
  colors: {
    emerald: '#004225', // 纯正祖母绿
    gold: '#FFD700',
    silver: '#ECEFF1',
    red: '#D32F2F',
    green: '#2E7D32',
    white: '#FFFFFF', // 纯白色
    warmLight: '#FFD54F',
    lights: ['#75E7FF', '#83FFDB', '#91AAFF', '#FFDC96'], // 彩灯
    // 圣诞元素颜色
    giftColors: ['#D32F2F', '#FFD700', '#1976D2', '#2E7D32'],
    candyColors: ['#FF0000', '#FFFFFF'],
  },
  counts: {
    foliage: 36000,
    ornaments: 300,
    elements: 200, // 圣诞元素数量
    lights: 400, // 彩灯数量
  },
  tree: { height: 22, radius: 9 }, // 树体尺寸
};

const treeScale = 1.15;
const treeY = -3.4;
const starHeight = CONFIG.tree.height / 2 + 1.8;
const transitionSpeed = 1.5;

function transitionStep(rate: number, delta: number) {
  return MathUtils.damp(0, 1, rate * transitionSpeed, delta);
}

// --- Shader Material (Foliage) ---
const FoliageMaterial = shaderMaterial(
  { uTime: 0, uColor: new THREE.Color(CONFIG.colors.emerald), uProgress: 0, uHeart: 0 },
  `uniform float uTime; uniform float uProgress; uniform float uHeart; attribute vec3 aTargetPos; attribute float aRandom;
  varying float vHeart; varying float vMix; varying float vLight;
  float cubicInOut(float t) { return t < 0.5 ? 4.0 * t * t * t : 1.0 - 0.5 * pow(2.0 - 2.0 * t, 3.0); }
  void main() {
    vHeart = uHeart;
    vLight = fract(aRandom * 241.0);
    vec3 noise = vec3(sin(uTime * 1.5 + position.x), cos(uTime + position.y), sin(uTime * 1.5 + position.z)) * 0.15;
    float t = cubicInOut(uProgress);
    vec3 finalPos = mix(position, aTargetPos + noise, t);
    vec4 mvPosition = modelViewMatrix * vec4(finalPos, 1.0);
    float a = aRandom * 6.283185;
    vec2 heart = vec2(16.0 * pow(abs(sin(a)), 3.0) * sign(sin(a)),
      13.0*cos(a) - 5.0*cos(2.0*a) - 2.0*cos(3.0*a) - cos(4.0*a));
    float pulse = 1.0 + 0.055 * pow(0.5 + 0.5*sin(5.0*uTime), 4.0);
    vec4 center = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    center.xy += heart * pulse * (0.66 - 0.00088 * position.z * position.z) + noise.xy * 2.0;
    center.z += position.x * 0.12;
    mvPosition = mix(mvPosition, center, uHeart);
    gl_PointSize = (62.0 + 94.0*vLight + 32.0*uHeart) / -mvPosition.z;
    gl_Position = projectionMatrix * mvPosition;
    vMix = t;
  }`,
  `uniform vec3 uColor; varying float vMix; varying float vHeart; varying float vLight;
  void main() {
    float r = distance(gl_PointCoord, vec2(0.5)); if (r > 0.5) discard;
    vec3 finalColor = mix(uColor * 0.09, vec3(0.007, 0.105, 0.045) * vLight, vMix);
    finalColor = mix(finalColor, vec3(0.61,0.035,0.16) * (1.0-r*1.8), vHeart);
    gl_FragColor = vec4(finalColor, 1.0);
  }`,
);

// --- Helper: Tree Shape ---
const getTreePosition = () => {
  const h = CONFIG.tree.height;
  const rBase = CONFIG.tree.radius;
  const depth = Math.sqrt(Math.random());
  const y = h * (0.5 - depth);
  const theta = Math.random() * Math.PI * 2;
  const tier = (depth * 9 + 0.12 * Math.sin(theta * 9)) % 1;
  const r = rBase * depth * (0.68 + 0.33 * tier + 0.1 * Math.random());
  return [r * Math.cos(theta), y, r * Math.sin(theta)];
};

// --- Component: Foliage ---
const Foliage = ({ state }: { state: SceneState }) => {
  const material = useMemo(() => new FoliageMaterial(), []);
  const { positions, targetPositions, randoms } = useMemo(() => {
    const count = CONFIG.counts.foliage;
    const positions = new Float32Array(count * 3);
    const targetPositions = new Float32Array(count * 3);
    const randoms = new Float32Array(count);
    const spherePoints = random.inSphere(new Float32Array(count * 3), { radius: 25 }) as Float32Array;
    for (let i = 0; i < count; i++) {
      positions[i * 3] = spherePoints[i * 3];
      positions[i * 3 + 1] = spherePoints[i * 3 + 1];
      positions[i * 3 + 2] = spherePoints[i * 3 + 2];
      const [tx, ty, tz] = getTreePosition();
      targetPositions[i * 3] = tx;
      targetPositions[i * 3 + 1] = ty;
      targetPositions[i * 3 + 2] = tz;
      randoms[i] = Math.random();
    }
    return { positions, targetPositions, randoms };
  }, []);
  useEffect(() => () => material.dispose(), [material]);
  useFrame(({ clock }, delta) => {
    const { uTime, uHeart, uProgress } = material.uniforms;
    uTime.value = clock.elapsedTime;
    uHeart.value = MathUtils.damp(uHeart.value, state === 'HEART' ? 1 : 0, 3.8, delta);
    const targetProgress = state === 'FORMED' ? 1 : 0;
    uProgress.value = MathUtils.lerp(uProgress.value, targetProgress, transitionStep(1.5, delta));
  });
  return (
    <points>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-aTargetPos" args={[targetPositions, 3]} />
        <bufferAttribute attach="attributes-aRandom" args={[randoms, 1]} />
      </bufferGeometry>
      <primitive
        attach="material"
        object={material}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
};

const StarOrnaments = ({ state }: { state: SceneState }) => {
  const stars = useRef<THREE.InstancedMesh>(null);
  const transform = useMemo(() => new THREE.Object3D(), []);
  const shape = useMemo(() => {
    const star = new THREE.Shape();
    star.moveTo(0, 1);
    star.quadraticCurveTo(0.08, 0.1, 0.72, 0);
    star.quadraticCurveTo(0.08, -0.1, 0, -1);
    star.quadraticCurveTo(-0.08, -0.1, -0.72, 0);
    star.quadraticCurveTo(-0.08, 0.1, 0, 1);
    return star;
  }, []);

  const ornaments = useMemo(() => {
    const { height, radius } = CONFIG.tree;
    return Array.from({ length: CONFIG.counts.ornaments }, (_, i) => {
      const t = Math.sqrt(Math.random());
      const angle = Math.random() * Math.PI * 2;
      const r = radius * t + 0.55;
      const scattered = new THREE.Vector3().random().subScalar(0.5).multiplyScalar(70);
      return {
        scattered,
        position: scattered.clone(),
        target: new THREE.Vector3(r * Math.cos(angle), height * (0.5 - t), r * Math.sin(angle)),
        size: i % 7 === 0 ? 0.73 : 0.24 + Math.random() * 0.27,
        color: new THREE.Color(i % 3 === 0 ? '#91eaff' : '#ffcf79').multiplyScalar(1.55),
        phase: Math.random() * Math.PI * 2,
      };
    });
  }, []);

  useEffect(() => {
    const mesh = stars.current!;
    ornaments.forEach((star, i) => mesh.setColorAt(i, star.color));
    mesh.instanceColor!.needsUpdate = true;
  }, [ornaments]);

  useFrame(({ camera, clock }, delta) => {
    const mesh = stars.current!;
    transform.quaternion.copy(camera.quaternion);
    const progress = transitionStep(1.8, delta);
    ornaments.forEach((star, i) => {
      const target = state === 'FORMED' ? star.target : star.scattered;
      transform.position.copy(star.position.lerp(target, progress));
      const pulse = Math.sin(clock.elapsedTime * 2.6 + star.phase);
      transform.scale.setScalar(star.size * (1 + 0.35 * pulse));
      transform.updateMatrix();
      mesh.setMatrixAt(i, transform.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={stars} args={[undefined, undefined, ornaments.length]} frustumCulled={false}>
      <shapeGeometry args={[shape, 5]} />
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  );
};

// --- Component: Christmas Elements ---
const ChristmasElements = ({ state }: { state: SceneState }) => {
  const count = CONFIG.counts.elements;
  const groupRef = useRef<THREE.Group>(null);

  const boxGeometry = useMemo(() => new THREE.BoxGeometry(0.8, 0.8, 0.8), []);
  const sphereGeometry = useMemo(() => new THREE.SphereGeometry(0.5, 16, 16), []);
  const caneGeometry = useMemo(() => new THREE.CylinderGeometry(0.15, 0.15, 1.2, 8), []);

  const data = useMemo(() => {
    return new Array(count).fill(0).map(() => {
      const chaosPos = new THREE.Vector3(
        (Math.random() - 0.5) * 60,
        (Math.random() - 0.5) * 60,
        (Math.random() - 0.5) * 60,
      );
      const h = CONFIG.tree.height;
      const y = Math.random() * h - h / 2;
      const rBase = CONFIG.tree.radius;
      const currentRadius = rBase * (1 - (y + h / 2) / h) * 0.95;
      const theta = Math.random() * Math.PI * 2;

      const targetPos = new THREE.Vector3(
        currentRadius * Math.cos(theta),
        y,
        currentRadius * Math.sin(theta),
      );

      const type = Math.floor(Math.random() * 3);
      let color;
      let scale = 1;
      if (type === 0) {
        color = CONFIG.colors.giftColors[Math.floor(Math.random() * CONFIG.colors.giftColors.length)];
        scale = 0.8 + Math.random() * 0.4;
      } else if (type === 1) {
        color = CONFIG.colors.giftColors[Math.floor(Math.random() * CONFIG.colors.giftColors.length)];
        scale = 0.6 + Math.random() * 0.4;
      } else {
        color = Math.random() > 0.5 ? CONFIG.colors.red : CONFIG.colors.white;
        scale = 0.7 + Math.random() * 0.3;
      }

      const rotationSpeed = {
        x: (Math.random() - 0.5) * 2.0,
        y: (Math.random() - 0.5) * 2.0,
        z: (Math.random() - 0.5) * 2.0,
      };
      return {
        type,
        chaosPos,
        targetPos,
        color,
        scale,
        currentPos: chaosPos.clone(),
        chaosRotation: new THREE.Euler(
          Math.random() * Math.PI,
          Math.random() * Math.PI,
          Math.random() * Math.PI,
        ),
        rotationSpeed,
      };
    });
  }, [count]);

  useFrame((_, delta) => {
    if (!groupRef.current) return;
    const isFormed = state === 'FORMED';
    const progress = transitionStep(1.5, delta);
    groupRef.current.children.forEach((child, i) => {
      const mesh = child as THREE.Mesh;
      const objData = data[i];
      const target = isFormed ? objData.targetPos : objData.chaosPos;
      objData.currentPos.lerp(target, progress);
      mesh.position.copy(objData.currentPos);
      mesh.rotation.x += delta * objData.rotationSpeed.x;
      mesh.rotation.y += delta * objData.rotationSpeed.y;
      mesh.rotation.z += delta * objData.rotationSpeed.z;
    });
  });

  return (
    <group ref={groupRef}>
      {data.map((obj, i) => {
        let geometry;
        if (obj.type === 0) geometry = boxGeometry;
        else if (obj.type === 1) geometry = sphereGeometry;
        else geometry = caneGeometry;
        return (
          <mesh
            key={i}
            scale={[obj.scale, obj.scale, obj.scale]}
            geometry={geometry}
            rotation={obj.chaosRotation}
          >
            <meshStandardMaterial
              color={obj.color}
              roughness={0.3}
              metalness={0.4}
              emissive={obj.color}
              emissiveIntensity={0.2}
            />
          </mesh>
        );
      })}
    </group>
  );
};

// --- Component: Fairy Lights ---
const FairyLights = ({ state }: { state: SceneState }) => {
  const count = CONFIG.counts.lights;
  const groupRef = useRef<THREE.Group>(null);
  const geometry = useMemo(() => new THREE.SphereGeometry(0.8, 8, 8), []);

  const data = useMemo(() => {
    return new Array(count).fill(0).map(() => {
      const chaosPos = new THREE.Vector3(
        (Math.random() - 0.5) * 60,
        (Math.random() - 0.5) * 60,
        (Math.random() - 0.5) * 60,
      );
      const h = CONFIG.tree.height;
      const y = Math.random() * h - h / 2;
      const rBase = CONFIG.tree.radius;
      const currentRadius = rBase * (1 - (y + h / 2) / h) + 0.3;
      const theta = Math.random() * Math.PI * 2;
      const targetPos = new THREE.Vector3(
        currentRadius * Math.cos(theta),
        y,
        currentRadius * Math.sin(theta),
      );
      const color = CONFIG.colors.lights[Math.floor(Math.random() * CONFIG.colors.lights.length)];
      const speed = 2 + Math.random() * 3;
      return {
        chaosPos,
        targetPos,
        color,
        speed,
        currentPos: chaosPos.clone(),
        timeOffset: Math.random() * 100,
      };
    });
  }, [count]);

  useFrame((stateObj, delta) => {
    if (!groupRef.current) return;
    const isFormed = state === 'FORMED';
    const time = stateObj.clock.elapsedTime;
    const progress = transitionStep(2.0, delta);
    groupRef.current.children.forEach((child, i) => {
      const objData = data[i];
      const target = isFormed ? objData.targetPos : objData.chaosPos;
      objData.currentPos.lerp(target, progress);
      const mesh = child as THREE.Mesh;
      mesh.position.copy(objData.currentPos);
      const intensity = (Math.sin(time * objData.speed + objData.timeOffset) + 1) / 2;
      if (mesh.material) {
        (mesh.material as THREE.MeshStandardMaterial).emissiveIntensity = isFormed
          ? 1.2 + intensity * 2.2
          : 0;
      }
    });
  });

  return (
    <group ref={groupRef}>
      {data.map((obj, i) => (
        <mesh key={i} scale={[0.15, 0.15, 0.15]} geometry={geometry}>
          <meshStandardMaterial
            color={obj.color}
            emissive={obj.color}
            emissiveIntensity={0}
            toneMapped={false}
          />
        </mesh>
      ))}
    </group>
  );
};

// --- Component: Top Star (No Photo, Pure Gold 3D Star) ---
const TopStar = ({ state }: { state: SceneState }) => {
  const groupRef = useRef<THREE.Group>(null);

  const starShape = useMemo(() => {
    const shape = new THREE.Shape();
    const outerRadius = 1.3;
    const innerRadius = 0.7;
    const points = 5;
    for (let i = 0; i < points * 2; i++) {
      const radius = i % 2 === 0 ? outerRadius : innerRadius;
      const angle = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
      const x = radius * Math.cos(angle);
      const y = radius * Math.sin(angle);
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    shape.closePath();
    return shape;
  }, []);

  const starGeometry = useMemo(() => {
    return new THREE.ExtrudeGeometry(starShape, {
      depth: 0.4, // 增加一点厚度
      bevelEnabled: true,
      bevelThickness: 0.1,
      bevelSize: 0.1,
      bevelSegments: 3,
    });
  }, [starShape]);

  // 纯金材质
  const goldMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: CONFIG.colors.gold,
        emissive: CONFIG.colors.gold,
        emissiveIntensity: 1.5, // 适中亮度，既发光又有质感
        roughness: 0.1,
        metalness: 1.0,
      }),
    [],
  );

  useFrame(({ camera, clock }, delta) => {
    if (groupRef.current) {
      groupRef.current.quaternion.copy(camera.quaternion);
      groupRef.current.rotateY(Math.sin(clock.elapsedTime) * 0.27);
      goldMaterial.emissiveIntensity = 1.5 + 0.45 * Math.sin(clock.elapsedTime * 2.4);
      const targetScale = state === 'FORMED' ? 1 : 0;
      groupRef.current.scale.lerp(
        new THREE.Vector3(targetScale, targetScale, targetScale),
        transitionStep(3, delta),
      );
    }
  });

  return (
    <group ref={groupRef} position={[0, starHeight, 0]}>
      <mesh geometry={starGeometry} material={goldMaterial} rotation={[0, 0, Math.PI]} />
    </group>
  );
};

// --- Main Scene Experience ---
const Experience = ({
  sceneState,
  rotationSpeed,
  theme,
}: {
  sceneState: SceneState;
  rotationSpeed: number;
  theme: (typeof themes)[number];
}) => {
  const ornaments = useRef<THREE.Group>(null);
  const introduction = useRef(0);
  useEffect(() => {
    introduction.current = sceneState === 'FORMED' ? 1 : 0;
  }, [sceneState]);
  const controlsRef = useRef<React.ElementRef<typeof OrbitControls>>(null);
  const canvas = useThree((state) => state.gl.domElement);
  const pendingRotation = useRef(0);

  useEffect(() => {
    const stopIntro = () => {
      introduction.current = 0;
    };
    canvas.addEventListener('pointerdown', stopIntro);
    canvas.addEventListener('wheel', stopIntro);
    const followMouse = (event: PointerEvent) => {
      stopIntro();
      if (event.pointerType === 'mouse' && !event.buttons) {
        pendingRotation.current -= (event.movementX * Math.PI) / canvas.clientWidth;
      }
    };
    canvas.addEventListener('pointermove', followMouse);
    return () => {
      canvas.removeEventListener('pointermove', followMouse);
      canvas.removeEventListener('pointerdown', stopIntro);
      canvas.removeEventListener('wheel', stopIntro);
    };
  }, [canvas]);

  useFrame(({ camera }, delta) => {
    const group = ornaments.current!;
    group.scale.setScalar(MathUtils.damp(group.scale.x, sceneState === 'HEART' ? 0 : 1, 6, delta));
    group.visible = group.scale.x > 0.01;
    const controls = controlsRef.current;
    if (!controls) return;
    if (rotationSpeed) introduction.current = 0;
    if (introduction.current > 0) {
      const remaining = Math.max(0, introduction.current - delta / 2.2);
      const angle =
        Math.PI * (MathUtils.smoothstep(introduction.current, 0, 1) - MathUtils.smoothstep(remaining, 0, 1));
      camera.position.applyAxisAngle(camera.up, angle);
      camera.lookAt(controls.target);
      introduction.current = remaining;
    }
    const lens = camera as THREE.PerspectiveCamera;
    const targetFov = sceneState === 'CHAOS' ? 56 : 45;
    if (Math.abs(lens.fov - targetFov) > 0.01) {
      lens.fov = MathUtils.damp(lens.fov, targetFov, 2.1, delta);
      lens.updateProjectionMatrix();
    }
    const step = pendingRotation.current * (1 - Math.exp(-22 * delta));
    pendingRotation.current -= step;
    if (Math.abs(step) > 0.00001 || rotationSpeed) {
      controls.setAzimuthalAngle(controls.getAzimuthalAngle() + step + rotationSpeed);
    }
  });

  return (
    <>
      <PerspectiveCamera makeDefault position={[0, 8, 60]} fov={45} />
      <OrbitControls
        ref={controlsRef}
        rotateSpeed={1.5}
        dampingFactor={0.22}
        enablePan={false}
        enableZoom={true}
        minDistance={30}
        maxDistance={120}
        autoRotate={rotationSpeed === 0 && sceneState === 'FORMED'}
        autoRotateSpeed={0.3}
        maxPolarAngle={Math.PI / 1.7}
      />

      <color attach="background" args={['#000000']} />
      <Stars radius={100} depth={50} count={5000} factor={4} saturation={0} fade speed={1} />
      <Environment preset="night" background={false} />

      <ambientLight intensity={0.4} color="#003311" />
      <pointLight position={[30, 30, 30]} intensity={100} color={CONFIG.colors.warmLight} />
      <pointLight position={[-30, 10, -30]} intensity={50} color={CONFIG.colors.gold} />
      <pointLight position={[0, -20, 10]} intensity={30} color="#ffffff" />

      <group position={[0, treeY, 0]} scale={treeScale}>
        <Foliage state={sceneState} />
        <group ref={ornaments}>
          <Ribbons formed={sceneState === 'FORMED'} height={CONFIG.tree.height} radius={CONFIG.tree.radius} />
          <Suspense fallback={null}>
            <StarOrnaments state={sceneState} />
            <ChristmasElements state={sceneState} />
            <FairyLights state={sceneState} />
            <TopStar state={sceneState} />
          </Suspense>
        </group>
        <Sparkles count={600} scale={50} size={8} speed={0.4} opacity={0.4} color={CONFIG.colors.silver} />
      </group>

      <EffectComposer>
        <Bloom luminanceThreshold={0.8} luminanceSmoothing={0.1} intensity={0.88} radius={0.5} mipmapBlur />
        <Vignette eskil={false} offset={0.1} darkness={1.2} />
        <WinterScene
          theme={theme}
          formed={sceneState === 'FORMED'}
          baseY={treeY - (treeScale * CONFIG.tree.height) / 2}
          starY={treeY + treeScale * starHeight}
        />
      </EffectComposer>
    </>
  );
};

// --- App Entry ---
export default function GrandTreeApp() {
  const [sceneState, setSceneState] = useState<SceneState>('CHAOS');
  const [rotationSpeed, setRotationSpeed] = useState(0);
  const [debugMode, setDebugMode] = useState(false);

  const [themeIndex, setThemeIndex] = useState(0);
  const theme = themes[themeIndex];
  const music = useRef<HTMLAudioElement>(null);
  const chime = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const started = useRef(false);

  const toggleMusic = () => {
    const track = music.current!;
    started.current = true;
    if (!track.paused) {
      track.pause();
      chime.current!.pause();
      return;
    }
    track.volume = 0.42;
    track.play().catch(() => setPlaying(false));
  };

  const ring = useCallback(() => {
    if (music.current?.paused || !chime.current) return;
    chime.current.volume = 0.62;
    chime.current.currentTime = 0;
    chime.current.play().catch(() => {});
  }, []);

  const controls = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const panel = controls.current!;
    panel.classList.remove('idle');
    if (sceneState === 'CHAOS') return;
    let timer: number;
    const show = () => {
      panel.classList.remove('idle');
      window.clearTimeout(timer);
      timer = window.setTimeout(() => panel.classList.add('idle'), 3000);
    };
    show();
    window.addEventListener('pointermove', show);
    window.addEventListener('pointerdown', show);
    window.addEventListener('keydown', show);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointermove', show);
      window.removeEventListener('pointerdown', show);
      window.removeEventListener('keydown', show);
    };
  }, [sceneState]);

  return (
    <div
      className="tree"
      style={{ '--hue': theme.hue + 'deg', '--accent': theme.accent } as React.CSSProperties}
    >
      <audio
        ref={music}
        src="/music-box.mp3"
        loop
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
      />
      <audio ref={chime} src="/chime.mp3" preload="auto" />
      <div className="scene">
        <Canvas dpr={[1, 2]} gl={{ toneMapping: THREE.ReinhardToneMapping }} shadows>
          <Experience theme={theme} sceneState={sceneState} rotationSpeed={rotationSpeed} />
        </Canvas>
        <StarDust onBurst={ring} />
      </div>
      <GestureController onGesture={setSceneState} onMove={setRotationSpeed} debugMode={debugMode} />

      {sceneState !== 'CHAOS' && (
        <h1 aria-label="Merry Christmas">
          {Array.from('Merry Christmas').map((letter, i) => (
            <span aria-hidden="true" key={i} style={{ animationDelay: i * 0.095 + 's' }}>
              {letter}
            </span>
          ))}
          <b aria-hidden="true">✦</b>
        </h1>
      )}

      <div ref={controls} className="controls">
        <div className="extras">
          <button
            onClick={() => {
              setThemeIndex((themeIndex + 1) % themes.length);
              ring();
            }}
            title="切换主题"
          >
            {theme.name}
          </button>
          <button onClick={toggleMusic} aria-pressed={playing} aria-label={playing ? '关闭音乐' : '播放音乐'}>
            {playing ? '♫ 音乐开' : '♫ 音乐关'}
          </button>
          <button
            aria-pressed={sceneState === 'HEART'}
            onClick={() => {
              setSceneState(sceneState === 'HEART' ? 'FORMED' : 'HEART');
              ring();
            }}
          >
            {sceneState === 'HEART' ? '圣诞树' : '♡ 爱心'}
          </button>
        </div>
        <button
          className={sceneState === 'CHAOS' ? 'ignite' : ''}
          onClick={() => {
            if (!started.current && sceneState === 'CHAOS') toggleMusic();
            else ring();
            setSceneState((s) => (s === 'CHAOS' ? 'FORMED' : 'CHAOS'));
          }}
        >
          {sceneState === 'CHAOS' ? '点击点亮圣诞树' : '散开星光'}
        </button>
        <button aria-pressed={debugMode} onClick={() => setDebugMode(!debugMode)}>
          {debugMode ? '关闭调试' : '手势调试'}
        </button>
      </div>
    </div>
  );
}
