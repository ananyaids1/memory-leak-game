import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { audioEngine } from '../game/audio.ts';
import { collectEvidence, saveGameState } from '../game/engine.ts';
import type { WitnessId } from '../game/types.ts';
import { uiManager } from '../ui/UIManager.ts';
import { buildFacilityEnvironment, type AnimatedFacilityRefs, type BoxCollider } from './FacilityBuilder.ts';
import { InputManager } from './InputManager.ts';

interface ProceduralRig {
  hips?: THREE.Bone;
  spine?: THREE.Bone;
  head?: THREE.Bone;
  leftArm?: THREE.Bone;
  rightArm?: THREE.Bone;
  leftForeArm?: THREE.Bone;
  rightForeArm?: THREE.Bone;
  leftUpLeg?: THREE.Bone;
  leftLeg?: THREE.Bone;
  rightUpLeg?: THREE.Bone;
  rightLeg?: THREE.Bone;
  rest: Record<string, THREE.Quaternion>;
  restHipsY: number;
  phase: number;
  locoSpeed: number;
}

interface LoadedCharacter {
  root: THREE.Group;
  mixer: THREE.AnimationMixer;
  actions: Record<string, THREE.AnimationAction>;
  currentAction: string;
  rig?: ProceduralRig;
}

interface Witness3D {
  id: WitnessId;
  char: LoadedCharacter;
  pos: THREE.Vector3;
  labelSprite: THREE.Sprite;
}

interface Evidence3D {
  id: string;
  mesh: THREE.Group;
  pos: THREE.Vector3;
}

interface InteractTarget {
  kind: 'witness' | 'evidence' | 'console';
  id: string;
  label: string;
  pos: THREE.Vector3;
}

export function map2DTo3D(x2d: number, y2d: number): THREE.Vector3 {
  return new THREE.Vector3((x2d - 960) / 30, 0, (y2d - 560) / 30);
}

export function map3DTo2D(pos: THREE.Vector3): { x: number; y: number } {
  return {
    x: Math.round(pos.x * 30 + 960),
    y: Math.round(pos.z * 30 + 560)
  };
}

export class World3D {
  private container: HTMLElement;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private input: InputManager;

  private colliders: BoxCollider[] = [];
  private animRefs!: AnimatedFacilityRefs;

  private playerChar: LoadedCharacter | null = null;
  private playerPos = new THREE.Vector3(0, 0, 4.2);
  private playerVelY = 0;
  private isGrounded = true;
  private playerYaw = Math.PI;
  private playerLight: THREE.PointLight;

  private witnesses = new Map<WitnessId, Witness3D>();
  private pedestrians: Array<{ char: LoadedCharacter; dir: number; minX: number; maxX: number; speed: number }> = [];
  private evidenceNodes = new Map<string, Evidence3D>();
  private reticleMesh: THREE.Mesh;

  private mode: 'title' | 'playing' = 'title';
  private introStageIndex = 0;
  private gameplayGroup = new THREE.Group();
  private introGroup = new THREE.Group();
  private introEmbers: THREE.Points | null = null;
  private introWarrior: LoadedCharacter | null = null;
  private focusWitnessId: WitnessId | null = null;
  private focusCameraShot: 'ots_witness' | 'ots_investigator' | 'closeup_witness' = 'ots_witness';
  private nearestTarget: InteractTarget | null = null;

  private clock = new THREE.Clock();
  private fpsAccum = 0;
  private fpsFrames = 0;
  private stepTimer = 0;
  private stamina = 100;

  private camTargetPos = new THREE.Vector3();
  private camLookAt = new THREE.Vector3();

  private gltfCache = new Map<string, GLTF>();

  constructor(container: HTMLElement) {
    this.container = container;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x93c5fd);
    this.scene.fog = new THREE.FogExp2(0xcbe3f5, 0.011);

    this.camera = new THREE.PerspectiveCamera(
      55,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.1,
      120
    );

    const settings = uiManager.getSettings();
    const preset = settings.graphicsPreset ?? (settings.highQuality ? 'high' : 'medium');
    const highQuality = preset !== 'low';

    this.renderer = new THREE.WebGLRenderer({ antialias: highQuality, powerPreference: 'high-performance' });
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio, preset === 'high' ? 2 : preset === 'medium' ? 1.5 : 1)
    );
    this.renderer.shadowMap.enabled = highQuality;
    this.renderer.shadowMap.type = preset === 'high' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.AgXToneMapping;
    this.renderer.toneMappingExposure = 1.2;
    container.appendChild(this.renderer.domElement);

    if (highQuality) {
      const composer = new EffectComposer(this.renderer);
      composer.addPass(new RenderPass(this.scene, this.camera));
      const bloomPass = new UnrealBloomPass(
        new THREE.Vector2(container.clientWidth, Math.max(1, container.clientHeight)),
        preset === 'high' ? 0.34 : 0.22,
        0.55,
        0.78
      );
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());
      this.composer = composer;
    }

    this.scene.add(this.gameplayGroup);
    this.scene.add(this.introGroup);
    this.gameplayGroup.visible = false;

    const built = buildFacilityEnvironment(this.gameplayGroup as unknown as THREE.Scene, preset);
    this.colliders = built.colliders;
    this.animRefs = built.animRefs;

    // Winter-night PMREM environment reflection for wet/icy asphalt, metallic cars, and glass
    if (highQuality) {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const envScene = new THREE.Scene();
      envScene.background = new THREE.Color(0x0f1e38);
      envScene.add(new THREE.HemisphereLight(0x93c5fd, 0x1e293b, 1.4));
      this.scene.environment = pmrem.fromScene(envScene, 0.04).texture;
      pmrem.dispose();
    }

    this.playerLight = new THREE.PointLight(0x00f5d4, 5, 10, 1.5);
    this.gameplayGroup.add(this.playerLight);

    this.reticleMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.65, 0.82, 24),
      new THREE.MeshBasicMaterial({ color: 0x00f5d4, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
    );
    this.reticleMesh.rotation.x = -Math.PI / 2;
    this.reticleMesh.position.y = 0.06;
    this.reticleMesh.visible = false;
    this.gameplayGroup.add(this.reticleMesh);

    this.input = new InputManager(this.renderer.domElement, () => uiManager.isModalOpen() || this.mode !== 'playing', {
      onInteract: () => this.handleInteract(),
      onToggleJournal: () => {
        if (this.mode === 'playing') uiManager.toggleJournal();
      },
      onToggleMap: () => {
        if (this.mode === 'playing') uiManager.toggleCityMap();
      },
      onEscape: () => {
        if (this.mode === 'playing') uiManager.handleEscapeKey();
      },
      onTogglePerf: () => {
        if (this.mode === 'playing') uiManager.togglePerfPanel();
      }
    });

    window.addEventListener('resize', this.handleResize);

    uiManager.bindWorldCallbacks({
      onStartNewGame: () => {
        this.mode = 'playing';
        this.introGroup.visible = false;
        this.gameplayGroup.visible = true;
        if (this.scene.fog instanceof THREE.FogExp2) this.scene.fog.density = 0.011;
        this.resetWorldEntities();
        audioEngine.init(uiManager.getSettings());
        audioEngine.playMusic('Sector');
        uiManager.showFacilityHUD();
      },
      onSetDialogueShot: (shot) => {
        this.focusCameraShot = shot;
      },
      onSetIntroScene: (stageIdx: number) => {
        this.introStageIndex = stageIdx;
      },
      onContinueGame: () => {
        this.mode = 'playing';
        this.introGroup.visible = false;
        this.gameplayGroup.visible = true;
        if (this.scene.fog instanceof THREE.FogExp2) this.scene.fog.density = 0.011;
        this.resetWorldEntities();
        audioEngine.init(uiManager.getSettings());
        audioEngine.playMusic('Sector');
        uiManager.showFacilityHUD();
      },
      onReturnTitle: () => {
        this.mode = 'title';
        this.introStageIndex = 4;
        this.introGroup.visible = true;
        this.gameplayGroup.visible = false;
        this.focusWitnessId = null;
        audioEngine.playMusic('Title');
        uiManager.showTitleScreen();
      },
      onRestartChapter: () => {
        this.mode = 'playing';
        this.focusWitnessId = null;
        this.resetWorldEntities();
        audioEngine.playMusic('Sector');
        uiManager.showFacilityHUD();
      },
      onInteract: () => this.handleInteract(),
      onTouchMove: (x, y, sprint, crouch = false, jump = false) => {
        this.input.touchMove = { x, y, sprint, crouch, jump };
      },
      onFastTravel: (x, z) => {
        this.playerPos.set(x, 0, z);
        if (this.playerChar) {
          this.playerChar.root.position.copy(this.playerPos);
        }
        const mapped = map3DTo2D(this.playerPos);
        const st = uiManager.getState();
        st.playerX = mapped.x;
        st.playerY = mapped.y;
        saveGameState(st);
      }
    });

    void this.initAssetsAndStart();
  }

  private async initAssetsAndStart(): Promise<void> {
    const t0 = performance.now();
    uiManager.showLoadingScreen('Loading Bengaluru 2042 Street & Characters...');

    await Promise.all([
      this.preloadModel('./models/readyplayer.me.glb'),
      this.preloadModel('./models/Michelle.glb'),
      this.preloadModel('./models/Soldier.glb')
    ]);

    uiManager.setLoadTimeMs(Math.round((performance.now() - t0) * 10) / 10);
    this.buildShadowIntroStage();
    this.spawnPlayer();
    this.spawnPedestrians();
    this.resetWorldEntities();
    this.showTitle();
    this.animate();
  }

  private buildShadowIntroStage(): void {
    // Separate Shadow Fight-inspired dark stone & bronze sanctuary for Intro & Main Menu
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(24, 32),
      new THREE.MeshStandardMaterial({ color: 0x161210, roughness: 0.45, metalness: 0.35 })
    );
    floor.rotation.x = -Math.PI / 2;
    this.introGroup.add(floor);

    const dais = new THREE.Mesh(
      new THREE.CylinderGeometry(2.4, 2.8, 0.35, 16),
      new THREE.MeshStandardMaterial({ color: 0x261c16, roughness: 0.6, metalness: 0.4 })
    );
    dais.position.set(0, 0.175, 0);
    this.introGroup.add(dais);

    // Ruined stone pillars & distant archway silhouettes
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x1f1916, roughness: 0.85 });
    const pillarCoords: Array<[number, number, number]> = [
      [-6.5, -5.5, 6.2],
      [6.5, -5.5, 5.4],
      [-9.5, 2.0, 4.8],
      [9.5, 2.0, 5.8],
      [-4.2, -10.0, 7.0],
      [4.2, -10.0, 6.5]
    ];
    for (const [px, pz, ph] of pillarCoords) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(1.1, ph, 1.1), pillarMat);
      p.position.set(px, ph / 2, pz);
      this.introGroup.add(p);
    }

    // Dramatic Shadow Fight bronze, crimson, and moonlit lighting
    this.introGroup.add(new THREE.AmbientLight(0x2a1d17, 0.9));
    const moon = new THREE.DirectionalLight(0xcbd5e1, 1.3);
    moon.position.set(-8, 14, -10);
    this.introGroup.add(moon);

    const bronzeRim = new THREE.PointLight(0xd97706, 28, 18, 1.4);
    bronzeRim.position.set(3.2, 3.2, -2.5);
    this.introGroup.add(bronzeRim);

    const crimsonBack = new THREE.PointLight(0x991b1b, 32, 20, 1.4);
    crimsonBack.position.set(-3.5, 2.6, -4.5);
    this.introGroup.add(crimsonBack);

    // Realistic Human Detective facing camera in a natural 3/4 Idle stance
    this.introWarrior = this.createHumanDetectiveInstance(1.18);
    this.introWarrior.root.position.set(0.35, 0.35, 0);
    this.introWarrior.root.rotation.y = 0.35;
    this.introGroup.add(this.introWarrior.root);

    // Investigation Desk & CCTV Monitors (featured in Intro Slide 2 // The Discovery)
    const desk = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.85, 1.1),
      new THREE.MeshStandardMaterial({ color: 0x261c16, roughness: 0.75 })
    );
    desk.position.set(-5.0, 0.425, -1.8);
    this.introGroup.add(desk);
    for (let m = -1; m <= 1; m++) {
      const mon = new THREE.Mesh(
        new THREE.BoxGeometry(0.68, 0.44, 0.06),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x0ea5e9, emissiveIntensity: 0.85 })
      );
      mon.position.set(-5.0 + m * 0.78, 1.12, -2.0);
      mon.rotation.y = -m * 0.18;
      this.introGroup.add(mon);
    }
    const deskGlow = new THREE.PointLight(0x38bdf8, 12, 9, 1.5);
    deskGlow.position.set(-5.0, 1.5, -1.4);
    this.introGroup.add(deskGlow);

    // Fractured Memory Shards (featured in Intro Slide 4 // The Fracture)
    for (let f = 0; f < 6; f++) {
      const shard = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.32, 0),
        new THREE.MeshStandardMaterial({
          color: f % 2 === 0 ? 0x22d3ee : 0xf43f5e,
          emissive: f % 2 === 0 ? 0x0891b2 : 0xbe123c,
          emissiveIntensity: 1.5
        })
      );
      shard.position.set(4.8 + (f % 3) * 0.9, 1.2 + (f % 2) * 1.1, -2.5 - Math.floor(f / 3) * 1.4);
      this.introGroup.add(shard);
    }

    // Floating snowfall & golden embers in intro
    const count = 340;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 22;
      pos[i * 3 + 1] = Math.random() * 7 + 0.2;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 22;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.introEmbers = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ color: 0xe2e8f0, size: 0.085, transparent: true, opacity: 0.78 })
    );
    this.introGroup.add(this.introEmbers);
  }

  private spawnPedestrians(): void {
    const configs: Array<{
      url: string;
      tint: number;
      isFemale: boolean;
      x: number;
      z: number;
      dir: number;
    }> = [
      { url: './models/readyplayer.me.glb', tint: 0x1e3a8a, isFemale: false, x: -16, z: -8.3, dir: 1 },
      { url: './models/Michelle.glb', tint: 0x0f766e, isFemale: true, x: -4, z: -8.3, dir: -1 },
      { url: './models/readyplayer.me.glb', tint: 0x7c2d12, isFemale: false, x: 8, z: -8.3, dir: 1 },
      { url: './models/Michelle.glb', tint: 0x4c1d95, isFemale: true, x: 18, z: -8.3, dir: -1 }
    ];
    for (const c of configs) {
      const char = this.createHumanCharacterInstance(c.url, c.tint, 0.98, c.isFemale);
      char.root.position.set(c.x, 0, c.z);
      char.root.rotation.y = c.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      this.gameplayGroup.add(char.root);
      this.pedestrians.push({ char, dir: c.dir, minX: -24, maxX: 24, speed: 1.45 });
    }
  }

  private async preloadModel(url: string): Promise<void> {
    const loader = new GLTFLoader();
    try {
      const gltf = await loader.loadAsync(url);
      this.gltfCache.set(url, gltf);
    } catch (err) {
      console.warn(`Failed to load ${url}, using procedural 3D humanoid fallback:`, err);
    }
  }

  private createCharacterInstance(
    modelUrl: string,
    tintHex: number,
    scale = 1.0,
    preferIdleName = 'Idle'
  ): LoadedCharacter {
    const cached = this.gltfCache.get(modelUrl);
    const root = new THREE.Group();
    const actions: Record<string, THREE.AnimationAction> = {};

    if (cached) {
      const cloned = SkeletonUtils.clone(cached.scene) as THREE.Group;
      cloned.scale.setScalar(scale);
      cloned.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          if (mesh.material) {
            const mat = (mesh.material as THREE.MeshStandardMaterial).clone();
            mat.color.lerp(new THREE.Color(tintHex), 0.35);
            mesh.material = mat;
          }
        }
      });
      root.add(cloned);

      const mixer = new THREE.AnimationMixer(cloned);
      for (const clip of cached.animations) {
        actions[clip.name] = mixer.clipAction(clip);
      }

      const idleKey = actions[preferIdleName] ? preferIdleName : Object.keys(actions)[0];
      if (idleKey) {
        actions[idleKey].play();
      }
      return { root, mixer, actions, currentAction: idleKey || '' };
    }

    // Articulated 3D humanoid fallback if GLB fails
    const bodyMat = new THREE.MeshStandardMaterial({ color: tintHex, roughness: 0.4, metalness: 0.6 });
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.85, 0.3), bodyMat);
    torso.position.y = 1.15;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 12), bodyMat);
    head.position.y = 1.78;
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.75, 0.2), bodyMat);
    legL.position.set(-0.14, 0.38, 0);
    const legR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.75, 0.2), bodyMat);
    legR.position.set(0.14, 0.38, 0);
    root.add(torso, head, legL, legR);

    const mixer = new THREE.AnimationMixer(root);
    return { root, mixer, actions, currentAction: '' };
  }

  private switchAnimation(char: LoadedCharacter, targetName: string): void {
    if (!targetName || char.currentAction === targetName || !char.actions[targetName]) return;
    const prev = char.actions[char.currentAction];
    const next = char.actions[targetName];
    if (prev) prev.fadeOut(0.18);
    next.reset().fadeIn(0.18).play();
    char.currentAction = targetName;
  }

  private createHumanDetectiveInstance(scale = 1.0): LoadedCharacter {
    return this.createHumanCharacterInstance('./models/readyplayer.me.glb', 0x18181b, scale, false);
  }

  private createHumanCharacterInstance(
    modelUrl: string,
    outfitHex: number,
    scale = 1.0,
    isFemale = false
  ): LoadedCharacter {
    const gltf = this.gltfCache.get(modelUrl) ?? this.gltfCache.get('./models/readyplayer.me.glb');
    if (gltf) {
      const root = new THREE.Group();
      const cloned = SkeletonUtils.clone(gltf.scene) as THREE.Group;

      // Normalize character height to ~1.76m * scale so Michelle.glb & readyplayer.me.glb match cleanly
      const box = new THREE.Box3().setFromObject(cloned);
      const rawH = Math.max(0.1, box.max.y - box.min.y);
      const normScale = (1.76 / rawH) * scale;
      cloned.scale.setScalar(normScale);
      cloned.updateMatrixWorld(true);
      const alignedBox = new THREE.Box3().setFromObject(cloned);
      cloned.position.y -= alignedBox.min.y;

      const boneMap: Record<string, THREE.Bone> = {};
      cloned.traverse((obj) => {
        if ((obj as THREE.Bone).isBone) {
          const cleanName = obj.name.replace(/^mixamorig:/, '');
          boneMap[cleanName] = obj as THREE.Bone;
        }
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          if (mesh.material && !/head|face|eye|teeth|skin|hair|lashes/i.test(mesh.name)) {
            const mat = (mesh.material as THREE.MeshStandardMaterial).clone();
            mat.color.lerp(new THREE.Color(outfitHex), isFemale ? 0.55 : 0.72);
            mat.roughness = 0.65;
            mesh.material = mat;
          }
        }
      });
      root.add(cloned);

      // If female (Michelle.glb T-pose rest), fold arms naturally down beside hips in rest quaternions
      if (isFemale) {
        const downL = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.08, 0, 1.18, 'XYZ'));
        const downR = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.08, 0, -1.18, 'XYZ'));
        if (boneMap.LeftArm) boneMap.LeftArm.quaternion.multiply(downL);
        if (boneMap.RightArm) boneMap.RightArm.quaternion.multiply(downR);
      }

      const trackedNames = [
        'Hips',
        'Spine1',
        'Head',
        'LeftArm',
        'RightArm',
        'LeftForeArm',
        'RightForeArm',
        'LeftUpLeg',
        'LeftLeg',
        'RightUpLeg',
        'RightLeg'
      ];
      const rest: Record<string, THREE.Quaternion> = {};
      for (const n of trackedNames) {
        if (boneMap[n]) {
          rest[n] = boneMap[n].quaternion.clone();
        }
      }

      const rig: ProceduralRig = {
        hips: boneMap.Hips,
        spine: boneMap.Spine1,
        head: boneMap.Head,
        leftArm: boneMap.LeftArm,
        rightArm: boneMap.RightArm,
        leftForeArm: boneMap.LeftForeArm,
        rightForeArm: boneMap.RightForeArm,
        leftUpLeg: boneMap.LeftUpLeg,
        leftLeg: boneMap.LeftLeg,
        rightUpLeg: boneMap.RightUpLeg,
        rightLeg: boneMap.RightLeg,
        rest,
        restHipsY: boneMap.Hips ? boneMap.Hips.position.y : 1.0,
        phase: Math.random() * Math.PI * 2,
        locoSpeed: 0
      };

      const mixer = new THREE.AnimationMixer(cloned);
      return { root, mixer, actions: {}, currentAction: 'Idle', rig };
    }
    return this.createCharacterInstance('./models/Soldier.glb', outfitHex, scale, 'Idle');
  }

  private applyBoneOffset(
    bone: THREE.Bone | undefined,
    rest: THREE.Quaternion | undefined,
    rx: number,
    ry: number,
    rz: number
  ): void {
    if (!bone || !rest) return;
    const offset = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'XYZ'));
    bone.quaternion.copy(rest).multiply(offset);
  }

  private updateDetectiveLocomotion(
    char: LoadedCharacter | null,
    dt: number,
    targetSpeed: number,
    sprinting: boolean,
    crouching: boolean,
    grounded: boolean
  ): void {
    if (!char || !char.rig) return;
    const rig = char.rig;
    rig.locoSpeed += (targetSpeed - rig.locoSpeed) * Math.min(1, dt * 10);

    const isMoving = rig.locoSpeed > 0.25;
    const freq = isMoving ? (sprinting ? 10.6 : 7.4) : 1.7;
    rig.phase += dt * freq;

    const moveBlend = Math.min(1, rig.locoSpeed / 5.2);
    const amp = (sprinting ? 0.62 : 0.44) * moveBlend;
    const armAmp = (sprinting ? 0.46 : 0.30) * moveBlend;
    const s = Math.sin(rig.phase);
    const c = Math.cos(rig.phase);

    // Idle breathing + observant head movement; hands stay naturally down beside thighs
    const breath = Math.sin(rig.phase * 1.0) * 0.024 * (1 - moveBlend * 0.5);
    const idleHeadYaw = Math.sin(rig.phase * 0.55) * 0.08 * (1 - moveBlend);

    // Legs: swing hips and bend knees naturally so feet lift from the ground
    const leftLegSwing = s * amp;
    const rightLegSwing = -s * amp;
    const leftKneeBend = !grounded ? 0.55 : Math.max(0.04, -c * 0.65 * moveBlend + (crouching ? 0.45 : 0));
    const rightKneeBend = !grounded ? 0.35 : Math.max(0.04, c * 0.65 * moveBlend + (crouching ? 0.45 : 0));

    this.applyBoneOffset(rig.leftUpLeg, rig.rest.LeftUpLeg, -leftLegSwing - (crouching ? 0.35 : 0), 0, 0);
    this.applyBoneOffset(rig.rightUpLeg, rig.rest.RightUpLeg, -rightLegSwing - (crouching ? 0.35 : 0), 0, 0);
    this.applyBoneOffset(rig.leftLeg, rig.rest.LeftLeg, leftKneeBend, 0, 0);
    this.applyBoneOffset(rig.rightLeg, rig.rest.RightLeg, rightKneeBend, 0, 0);

    // Arms: relaxed down at sides in idle, natural counter-swing when walking/running
    this.applyBoneOffset(rig.leftArm, rig.rest.LeftArm, rightLegSwing * (armAmp / Math.max(0.01, amp || 1)) + breath * 0.5, 0, 0.02);
    this.applyBoneOffset(rig.rightArm, rig.rest.RightArm, leftLegSwing * (armAmp / Math.max(0.01, amp || 1)) + breath * 0.5, 0, -0.02);

    const elbowExtra = sprinting ? -0.35 : -0.14 * moveBlend;
    this.applyBoneOffset(rig.leftForeArm, rig.rest.LeftForeArm, elbowExtra, 0, 0);
    this.applyBoneOffset(rig.rightForeArm, rig.rest.RightForeArm, elbowExtra, 0, 0);

    // Spine & head
    const forwardLean = (sprinting ? 0.14 : 0.05) * moveBlend + (crouching ? 0.18 : 0);
    this.applyBoneOffset(rig.spine, rig.rest.Spine1, forwardLean + breath, s * 0.05 * moveBlend, 0);
    this.applyBoneOffset(rig.head, rig.rest.Head, -forwardLean * 0.4, idleHeadYaw, 0);

    if (rig.hips) {
      const bob = Math.abs(s) * (sprinting ? 0.045 : 0.026) * moveBlend;
      const crouchOffset = crouching ? -0.22 : 0;
      rig.hips.position.y = rig.restHipsY + bob + crouchOffset;
    }
  }

  private spawnPlayer(): void {
    if (this.playerChar) {
      this.gameplayGroup.remove(this.playerChar.root);
    }
    this.playerChar = this.createHumanDetectiveInstance(1.0);
    // Subtle detective watch / satchel detail
    const bag = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.3, 0.24),
      new THREE.MeshStandardMaterial({ color: 0x2c1e16, roughness: 0.75 })
    );
    bag.position.set(-0.26, 0.98, 0.04);
    this.playerChar.root.add(bag);
    this.playerChar.root.position.copy(this.playerPos);
    this.gameplayGroup.add(this.playerChar.root);
  }

  private createWitnessLabel(name: string, role: string, colorHex: string): THREE.Sprite {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = 'rgba(7, 11, 24, 0.85)';
    ctx.strokeStyle = colorHex;
    ctx.lineWidth = 4;
    ctx.fillRect(16, 16, 480, 96);
    ctx.strokeRect(16, 16, 480, 96);

    ctx.fillStyle = colorHex;
    ctx.font = 'bold 34px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(name, 256, 62);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '22px Consolas, monospace';
    ctx.fillText(role, 256, 94);

    const tex = new THREE.CanvasTexture(canvas);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
    sprite.scale.set(2.4, 0.6, 1);
    return sprite;
  }

  private resetWorldEntities(): void {
    const state = uiManager.getState();
    this.playerPos.copy(map2DTo3D(state.playerX, state.playerY));
    if (this.playerChar) {
      this.playerChar.root.position.copy(this.playerPos);
    }

    // Clear old witnesses & evidence
    for (const w of this.witnesses.values()) this.gameplayGroup.remove(w.char.root);
    this.witnesses.clear();
    for (const e of this.evidenceNodes.values()) this.gameplayGroup.remove(e.mesh);
    this.evidenceNodes.clear();

    const modelMap: Record<WitnessId, { url: string; tint: number; scale: number; isFemale: boolean }> = {
      aria: { url: './models/Michelle.glb', tint: 0x6d28d9, scale: 0.96, isFemale: true },
      vikram: { url: './models/readyplayer.me.glb', tint: 0x065f46, scale: 1.03, isFemale: false },
      meera: { url: './models/Michelle.glb', tint: 0xf1f5f9, scale: 0.97, isFemale: true },
      kabir: { url: './models/readyplayer.me.glb', tint: 0xd97706, scale: 0.98, isFemale: false },
      julian: { url: './models/readyplayer.me.glb', tint: 0x1e293b, scale: 1.02, isFemale: false }
    };

    for (const w of Object.values(state.witnesses)) {
      const cfg = modelMap[w.id];
      const char = this.createHumanCharacterInstance(cfg.url, cfg.tint, cfg.scale, cfg.isFemale);
      const pos = map2DTo3D(w.x, w.y);
      char.root.position.copy(pos);

      // Distinct 3D silhouette accessories per character
      if (w.id === 'kabir') {
        const pack = new THREE.Mesh(
          new THREE.BoxGeometry(0.38, 0.45, 0.28),
          new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.5 })
        );
        pack.position.set(0, 1.22, -0.24);
        char.root.add(pack);
      } else if (w.id === 'vikram') {
        const cap = new THREE.Mesh(
          new THREE.CylinderGeometry(0.15, 0.16, 0.1, 10),
          new THREE.MeshStandardMaterial({ color: 0x064e3b, roughness: 0.6 })
        );
        cap.position.set(0, 1.82, 0);
        char.root.add(cap);
      } else if (w.id === 'julian') {
        const brief = new THREE.Mesh(
          new THREE.BoxGeometry(0.1, 0.3, 0.4),
          new THREE.MeshStandardMaterial({ color: 0x18181b, metalness: 0.5, roughness: 0.4 })
        );
        brief.position.set(0.32, 0.65, 0);
        char.root.add(brief);
      } else if (w.id === 'meera') {
        const coat = new THREE.Mesh(
          new THREE.CylinderGeometry(0.24, 0.28, 0.72, 10),
          new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 })
        );
        coat.position.set(0, 1.05, 0);
        char.root.add(coat);
      }

      const labelSprite = this.createWitnessLabel(w.name, w.role, w.colorHex);
      labelSprite.position.set(0, 2.35, 0);
      char.root.add(labelSprite);
      this.gameplayGroup.add(char.root);
      this.witnesses.set(w.id, { id: w.id, char, pos, labelSprite });
    }

    // Evidence shards
    for (const ev of Object.values(state.evidence)) {
      if (ev.collected) continue;
      const group = new THREE.Group();
      const pos = map2DTo3D(ev.x, ev.y);
      group.position.copy(pos);

      const crystal = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.36, 0),
        new THREE.MeshStandardMaterial({
          color: 0x00f5d4,
          emissive: 0x10b981,
          emissiveIntensity: 1.8,
          roughness: 0.2
        })
      );
      crystal.position.y = 0.85;
      group.add(crystal);

      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.28, 2.2, 12),
        new THREE.MeshBasicMaterial({ color: 0x00f5d4, transparent: true, opacity: 0.22 })
      );
      beam.position.y = 1.1;
      group.add(beam);

      this.gameplayGroup.add(group);
      this.evidenceNodes.set(ev.id, { id: ev.id, mesh: group, pos });
    }
  }

  private showTitle(): void {
    uiManager.showBootIntro(() => uiManager.showTitleScreen());
  }

  private resolveCollision(nextPos: THREE.Vector3): void {
    const r = 0.45;
    nextPos.x = Math.max(-31.2, Math.min(31.2, nextPos.x));
    nextPos.z = Math.max(-18.2, Math.min(18.2, nextPos.z));

    for (const box of this.colliders) {
      const closestX = Math.max(box.minX, Math.min(nextPos.x, box.maxX));
      const closestZ = Math.max(box.minZ, Math.min(nextPos.z, box.maxZ));
      const dx = nextPos.x - closestX;
      const dz = nextPos.z - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < r * r) {
        const dist = Math.sqrt(distSq) || 0.001;
        const overlap = r - dist;
        nextPos.x += (dx / dist) * overlap;
        nextPos.z += (dz / dist) * overlap;
      }
    }
  }

  private updateNearestTarget(): void {
    let best: InteractTarget | null = null;
    let bestDist = 3.2;

    const consolePos = new THREE.Vector3(0, 0, 0.6);
    const consoleDist = this.playerPos.distanceTo(consolePos);
    if (consoleDist < 3.6) {
      bestDist = consoleDist;
      best = {
        kind: 'console',
        id: 'truth_console',
        label: 'Inspect Case Table (Reconstruct 11 Minutes & Submit Verdict)',
        pos: consolePos
      };
    }

    for (const ev of this.evidenceNodes.values()) {
      const d = this.playerPos.distanceTo(ev.pos);
      if (d < bestDist) {
        bestDist = d;
        const item = uiManager.getState().evidence[ev.id];
        best = { kind: 'evidence', id: ev.id, label: `Scan Evidence: ${item?.title ?? ev.id}`, pos: ev.pos };
      }
    }

    for (const w of this.witnesses.values()) {
      const d = this.playerPos.distanceTo(w.pos);
      if (d < bestDist) {
        bestDist = d;
        const model = uiManager.getState().witnesses[w.id];
        best = { kind: 'witness', id: w.id, label: `Interview ${model.name} (${model.role})`, pos: w.pos };
      }
    }

    this.nearestTarget = best;
    if (best && this.mode === 'playing' && !uiManager.isModalOpen()) {
      this.reticleMesh.visible = true;
      this.reticleMesh.position.set(best.pos.x, 0.06, best.pos.z);
      uiManager.setInteractPrompt(best.label);
    } else {
      this.reticleMesh.visible = false;
      uiManager.setInteractPrompt(null);
    }
  }

  private handleInteract(): void {
    if (this.mode !== 'playing' || uiManager.isModalOpen() || !this.nearestTarget) return;

    const target = this.nearestTarget;
    if (target.kind === 'evidence') {
      const state = uiManager.getState();
      const res = collectEvidence(state, target.id);
      if (res.collectedNow) {
        const node = this.evidenceNodes.get(target.id);
        if (node) {
          this.gameplayGroup.remove(node.mesh);
          this.evidenceNodes.delete(target.id);
        }
        audioEngine.playPickup();
        saveGameState(state);
        uiManager.refreshHUD();
        uiManager.showToast(`FORENSIC DISCOVERY: ${res.title}`);
      }
      return;
    }

    if (target.kind === 'witness') {
      const wId = target.id as WitnessId;
      this.focusWitnessId = wId;
      audioEngine.playDialogueBlip();
      audioEngine.playMusic('Pulse');
      uiManager.openDialogue(wId, () => {
        this.focusWitnessId = null;
        audioEngine.playMusic('Sector');
      });
      return;
    }

    if (target.kind === 'console') {
      audioEngine.playUiClick();
      audioEngine.playMusic('Urgent');
      uiManager.openDecisionModal();
    }
  }

  private handleResize = (): void => {
    const w = this.container.clientWidth;
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer?.setSize(w, h);
  };

  private animate = (): void => {
    requestAnimationFrame(this.animate);
    const dt = Math.min(0.05, this.clock.getDelta());
    const elapsed = this.clock.elapsedTime;

    // FPS tracking
    this.fpsAccum += dt * 1000;
    this.fpsFrames += 1;
    if (this.fpsAccum >= 400) {
      const fps = Math.round((this.fpsFrames * 1000) / this.fpsAccum);
      const ms = Math.round((this.fpsAccum / this.fpsFrames) * 10) / 10;
      uiManager.updatePerfStats(fps, ms);
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }

    // Winter-night atmosphere: deep navy sky, cool moonlight, warm streetlamps
    this.animRefs.skyUpdate(elapsed, 0.08);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.setHex(0x0b1528);
      this.scene.fog.density = 0.015;
      this.scene.background = this.scene.fog.color;
    }

    this.animRefs.sunLight.intensity = 1.05;
    this.animRefs.hemiLight.intensity = 0.72;
    this.animRefs.ambientLight.intensity = 0.45;
    for (const bMat of this.animRefs.buildingMats) {
      bMat.emissiveIntensity = 0.95;
    }

    uiManager.updateWorldClock('23:42', 'Winter Snow • 9°C');

    const signalGreen = Math.floor(elapsed / 6) % 2 === 0;
    if (this.animRefs.trafficLights.length >= 2) {
      (this.animRefs.trafficLights[0].material as THREE.MeshBasicMaterial).color.setHex(
        signalGreen ? 0x22c55e : 0xef4444
      );
      (this.animRefs.trafficLights[1].material as THREE.MeshBasicMaterial).color.setHex(
        signalGreen ? 0xef4444 : 0x22c55e
      );
    }

    // Continuous 3D snowfall volume following the player so snow never disappears
    this.animRefs.rainPoints.position.set(this.playerPos.x, 0, this.playerPos.z);
    const snowArr = this.animRefs.rainPoints.geometry.attributes.position.array as Float32Array;
    for (let i = 0; i < snowArr.length; i += 3) {
      snowArr[i] += dt * (1.1 + Math.sin(elapsed * 0.7 + i) * 0.35);
      snowArr[i + 1] -= dt * (2.2 + (i % 5) * 0.35);
      snowArr[i + 2] += dt * (0.5 + Math.cos(elapsed * 0.6 + i) * 0.25);
      if (snowArr[i + 1] < 0.2) snowArr[i + 1] = 16.0;
      if (snowArr[i] > 22) snowArr[i] = -22;
      if (snowArr[i] < -22) snowArr[i] = 22;
      if (snowArr[i + 2] > 22) snowArr[i + 2] = -22;
      if (snowArr[i + 2] < -22) snowArr[i + 2] = 22;
    }
    this.animRefs.rainPoints.geometry.attributes.position.needsUpdate = true;

    for (const car of this.animRefs.passingCars) {
      if (car.axis === 'x') {
        car.mesh.position.x += car.speed * car.dir * dt;
        if (car.dir > 0 && car.mesh.position.x > car.max) car.mesh.position.x = car.min;
        if (car.dir < 0 && car.mesh.position.x < car.min) car.mesh.position.x = car.max;
      } else {
        car.mesh.position.z += car.speed * car.dir * dt;
        if (car.dir > 0 && car.mesh.position.z > car.max) car.mesh.position.z = car.min;
        if (car.dir < 0 && car.mesh.position.z < car.min) car.mesh.position.z = car.max;
      }
      // Spin vehicle wheels proportionally to driving speed & subtle suspension bounce
      const spin = (car.speed * dt) / Math.max(0.15, car.wheelRadius);
      for (const wh of car.wheels) {
        wh.rotation.z -= spin;
      }
    }

    // Distance-based LOD animation update for rigged human pedestrians
    for (const ped of this.pedestrians) {
      ped.char.root.position.x += ped.speed * ped.dir * dt;
      if (ped.dir > 0 && ped.char.root.position.x > ped.maxX) {
        ped.dir = -1;
        ped.char.root.rotation.y = -Math.PI / 2;
      } else if (ped.dir < 0 && ped.char.root.position.x < ped.minX) {
        ped.dir = 1;
        ped.char.root.rotation.y = Math.PI / 2;
      }
      if (this.playerPos.distanceTo(ped.char.root.position) < 38) {
        this.updateDetectiveLocomotion(ped.char, dt, ped.speed * 2.2, false, false, true);
      }
    }

    for (const ev of this.evidenceNodes.values()) {
      ev.mesh.children[0].rotation.y += dt * 1.4;
      ev.mesh.children[0].position.y = 0.85 + Math.sin(elapsed * 2.4 + ev.pos.x) * 0.12;
    }
    if (this.reticleMesh.visible) {
      this.reticleMesh.rotation.z += dt * 1.5;
    }

    // Update character mixers & witness idle breathing
    if (this.playerChar) this.playerChar.mixer.update(dt);
    for (const w of this.witnesses.values()) {
      const d = this.playerPos.distanceTo(w.pos);
      if (d < 36) {
        this.updateDetectiveLocomotion(w.char, dt, 0, false, false, true);
      }
      if (d < 4.5) {
        const angle = Math.atan2(this.playerPos.x - w.pos.x, this.playerPos.z - w.pos.z);
        w.char.root.rotation.y = angle;
      }
    }

    if (this.mode === 'title') {
      // Dedicated Shadow-Fight Intro & Main Menu 3D Stage (Gameplay hidden)
      this.scene.background = new THREE.Color(0x0c0908);
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.color.setHex(0x16100e);
        this.scene.fog.density = 0.032;
      }
      if (this.introWarrior) {
        this.introWarrior.mixer.update(dt);
        this.updateDetectiveLocomotion(this.introWarrior, dt, 0, false, false, true);
      }
      if (this.introEmbers) {
        const arr = this.introEmbers.geometry.attributes.position.array as Float32Array;
        for (let i = 1; i < arr.length; i += 3) {
          arr[i] += dt * 0.75;
          if (arr[i] > 7.2) arr[i] = 0.2;
        }
        this.introEmbers.geometry.attributes.position.needsUpdate = true;
      }

      const stage = this.introStageIndex;
      if (stage === 0) {
        // Slide 1 // The Mystery: Front close-up reveal & falling snow
        this.camTargetPos.set(0.15, 1.98, 2.5);
        this.camLookAt.set(0.35, 1.88, 0);
      } else if (stage === 1) {
        // Slide 2 // The Discovery: Investigation desk with glowing CCTV monitors
        this.camTargetPos.set(-3.2 + Math.sin(elapsed * 0.35) * 0.4, 2.05, 0.8);
        this.camLookAt.set(-5.0, 1.05, -1.9);
      } else if (stage === 2) {
        // Slide 3 // The Investigation: 3/4 orbit around the detective
        const ang = 0.35 + Math.sin(elapsed * 0.45) * 0.45;
        this.camTargetPos.set(Math.sin(ang) * 3.0, 1.85, Math.cos(ang) * 3.0);
        this.camLookAt.set(0.2, 1.65, 0);
      } else if (stage === 3) {
        // Slide 4 // The Fracture: Fractured crimson/cyan shards & silhouette
        this.camTargetPos.set(2.4 + Math.sin(elapsed * 0.4) * 0.5, 1.85, 2.2);
        this.camLookAt.set(5.2, 1.6, -2.8);
      } else {
        // Slide 5 // The Beginning & Main Menu: Heroic detective reveal
        this.camTargetPos.set(-0.95, 1.82, 3.4);
        this.camLookAt.set(-0.25, 1.62, 0);
      }

      this.camera.position.lerp(this.camTargetPos, Math.min(1, dt * 3.5));
      this.camera.lookAt(this.camLookAt);
      if (this.composer) {
        this.composer.render();
      } else {
        this.renderer.render(this.scene, this.camera);
      }
      return;
    }

    // Playing mode movement + stamina + crouch
    const move = this.input.getMovementVector();
    const len = Math.hypot(move.x, move.z);
    const canSprint = move.sprinting && this.stamina > 5;
    if (canSprint && len > 0) {
      this.stamina = Math.max(0, this.stamina - dt * 22);
    } else {
      this.stamina = Math.min(100, this.stamina + dt * 16);
    }
    uiManager.updateStamina(Math.round(this.stamina));

    if (move.jump && this.isGrounded && !move.crouching) {
      this.playerVelY = 6.2;
      this.isGrounded = false;
    }
    if (!this.isGrounded) {
      this.playerVelY -= 18.0 * dt;
      this.playerPos.y += this.playerVelY * dt;
      if (this.playerPos.y <= 0) {
        this.playerPos.y = 0;
        this.playerVelY = 0;
        this.isGrounded = true;
      }
    }

    if (this.playerChar) {
      const targetScaleY = move.crouching ? 0.78 : 1.0;
      this.playerChar.root.scale.y += (targetScaleY - this.playerChar.root.scale.y) * Math.min(1, dt * 10);
      this.playerChar.root.position.y = this.playerPos.y;
    }

    if (len > 0 && this.playerChar) {
      const speed = move.crouching ? 3.2 : canSprint ? 8.8 : 5.2;
      const forward = new THREE.Vector3(-Math.sin(this.input.yaw), 0, -Math.cos(this.input.yaw));
      const right = new THREE.Vector3(Math.cos(this.input.yaw), 0, -Math.sin(this.input.yaw));

      const dir = new THREE.Vector3()
        .addScaledVector(forward, -move.z / len)
        .addScaledVector(right, move.x / len)
        .normalize();

      this.playerPos.addScaledVector(dir, speed * dt);
      this.resolveCollision(this.playerPos);

      // Smoothly rotate ReadyPlayerMe character (+Z forward) toward movement direction
      const targetYaw = Math.atan2(dir.x, dir.z);
      let diff = targetYaw - this.playerYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.playerYaw += diff * Math.min(1, dt * 12);

      this.playerChar.root.position.copy(this.playerPos);
      this.playerChar.root.rotation.y = this.playerYaw;
      this.switchAnimation(this.playerChar, canSprint ? 'Run' : 'Walk');
      this.updateDetectiveLocomotion(this.playerChar, dt, speed, canSprint, move.crouching, this.isGrounded);

      this.stepTimer += dt * 1000;
      if (this.stepTimer > (move.sprinting ? 230 : 340)) {
        this.stepTimer = 0;
        audioEngine.playSnowFootstep();
      }

      const state = uiManager.getState();
      const mapped = map3DTo2D(this.playerPos);
      state.playerX = mapped.x;
      state.playerY = mapped.y;
      state.started = true;
    } else if (this.playerChar) {
      this.switchAnimation(this.playerChar, 'Idle');
      this.updateDetectiveLocomotion(this.playerChar, dt, 0, false, move.crouching, this.isGrounded);
    }

    this.playerLight.position.set(this.playerPos.x, 2.2, this.playerPos.z);
    this.updateNearestTarget();

    // Camera follow or alternating cinematic OTS / Close-up shots
    if (this.focusWitnessId && this.witnesses.has(this.focusWitnessId)) {
      const w = this.witnesses.get(this.focusWitnessId)!;
      const toPlayer = this.playerPos.clone().sub(w.pos).normalize();
      if (toPlayer.lengthSq() < 0.01) toPlayer.set(0, 0, 1);
      const side = new THREE.Vector3(-toPlayer.z, 0, toPlayer.x);

      if (this.focusCameraShot === 'closeup_witness') {
        this.camTargetPos.copy(w.pos).addScaledVector(toPlayer, 2.2).addScaledVector(side, 0.35);
        this.camTargetPos.y = 1.65;
        this.camLookAt.set(w.pos.x, 1.45, w.pos.z);
      } else if (this.focusCameraShot === 'ots_investigator') {
        this.camTargetPos.copy(w.pos).addScaledVector(toPlayer, 1.4).addScaledVector(side, -0.75);
        this.camTargetPos.y = 1.72;
        this.camLookAt.set(this.playerPos.x, 1.45, this.playerPos.z);
      } else {
        // ots_witness
        this.camTargetPos.copy(this.playerPos).addScaledVector(toPlayer, 1.5).addScaledVector(side, 0.75);
        this.camTargetPos.y = 1.78;
        this.camLookAt.set(w.pos.x, 1.45, w.pos.z);
      }
    } else {
      const dist = this.input.distance;
      const horiz = dist * Math.cos(this.input.pitch);
      const vert = dist * Math.sin(this.input.pitch);
      // Over-the-shoulder offset + camera wall-clamp
      const rightOffset = new THREE.Vector3(Math.cos(this.input.yaw), 0, -Math.sin(this.input.yaw)).multiplyScalar(0.55);
      this.camTargetPos
        .set(
          this.playerPos.x + Math.sin(this.input.yaw) * horiz,
          this.playerPos.y + vert + 1.25,
          this.playerPos.z + Math.cos(this.input.yaw) * horiz
        )
        .add(rightOffset);
      this.camTargetPos.x = Math.max(-32.2, Math.min(32.2, this.camTargetPos.x));
      this.camTargetPos.z = Math.max(-18.6, Math.min(18.6, this.camTargetPos.z));
      this.camLookAt.set(this.playerPos.x + rightOffset.x * 0.4, this.playerPos.y + 1.38, this.playerPos.z + rightOffset.z * 0.4);
    }

    this.camera.position.lerp(this.camTargetPos, Math.min(1, dt * 8));
    this.camera.lookAt(this.camLookAt);

    if (this.mode === 'playing' && !uiManager.isModalOpen()) {
      uiManager.updateMinimap(this.playerPos.x, this.playerPos.z, this.playerYaw);
    }

    if (this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  };
}
