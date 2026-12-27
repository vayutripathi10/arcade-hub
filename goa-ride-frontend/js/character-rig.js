import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const sharedLoader = new GLTFLoader();
const assetPromiseCache = new Map();

/**
 * Loads and caches a rigged character GLB (plus any optional external animation-clip GLBs)
 * so multiple instances (player showcase/rider + featured pedestrians) share parsed buffers.
 */
export function loadRiggedCharacterAsset(config) {
  if (!config || !config.url) return Promise.resolve(null);
  const key = config.url;
  if (assetPromiseCache.has(key)) return assetPromiseCache.get(key);

  const promise = new Promise((resolve) => {
    sharedLoader.load(
      config.url,
      async (gltf) => {
        const clips = Array.isArray(gltf.animations) ? [...gltf.animations] : [];

        // Optionally load extra standalone animation GLBs (e.g. Mixamo Idle / Turn clips)
        if (config.clips && typeof config.clips === 'object') {
          for (const [clipKey, clipUrl] of Object.entries(config.clips)) {
            if (!clipUrl || typeof clipUrl !== 'string') continue;
            try {
              const extra = await new Promise((res, rej) => sharedLoader.load(clipUrl, res, undefined, rej));
              if (extra && extra.animations && extra.animations.length > 0) {
                const c = extra.animations[0].clone();
                c.name = clipKey;
                clips.push(c);
              }
            } catch {
              // Ignore missing optional clip cleanly
            }
          }
        }

        // Compute normalized scale to targetHeight (default 1.68m adult female)
        const rawBox = new THREE.Box3().setFromObject(gltf.scene);
        const rawSize = new THREE.Vector3();
        rawBox.getSize(rawSize);
        const targetH = config.targetHeight || 1.68;
        const normScale = targetH / Math.max(rawSize.y, 0.01);

        resolve({
          gltf,
          clips,
          normScale,
          rotationY: config.rotationY || 0,
          config
        });
      },
      undefined,
      () => resolve(null)
    );
  });

  assetPromiseCache.set(key, promise);
  return promise;
}

/**
 * Full 4-state + Seated Rigged Skeletal Animation Controller:
 * Supports: 'idle', 'walk', 'run', 'turnLeft', 'turnRight', and 'seated' (scooter/motorcycle pose).
 * - Uses native embedded AnimationClips via THREE.AnimationMixer with smooth crossFadeTo()
 *   whenever clips exist (e.g. 'walk', 'run', 'idle', 'turn').
 * - Drives smooth anatomical skeletal bone poses on the real 24-bone Armature whenever
 *   dedicated Idle, Turn, or Seated clips are absent — zero T-pose freezing!
 */
export class RiggedCharacterController {
  constructor(asset, options = {}) {
    this.asset = asset;
    this.highShadows = options.highShadows !== false;
    this.root = new THREE.Group();

    this.model = SkeletonUtils.clone(asset.gltf.scene);
    this.model.scale.setScalar(asset.normScale);
    if (asset.rotationY) this.model.rotation.y = asset.rotationY;

    // Ground feet cleanly at y = 0
    this.model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(this.model);
    this.model.position.y -= box.min.y;
    this.baseModelY = this.model.position.y;

    this.bones = {};
    this.restQuats = {};
    this.restPositions = {};

    this.model.traverse((node) => {
      if (node.isMesh || node.isSkinnedMesh) {
        node.castShadow = this.highShadows;
        node.receiveShadow = this.highShadows;
        node.frustumCulled = false; // Prevent frustum pop during skinned bone poses
        const mats = Array.isArray(node.material) ? node.material : [node.material];
        for (const m of mats) {
          if (!m) continue;
          if ('envMapIntensity' in m) m.envMapIntensity = 1.15;
          m.needsUpdate = true;
        }
      }
      if (node.isBone) {
        const key = node.name.toLowerCase();
        this.bones[key] = node;
        this.restQuats[key] = node.quaternion.clone();
        this.restPositions[key] = node.position.clone();
      }
    });

    this.root.add(this.model);

    // Setup AnimationMixer & classify clips (idle, walk, run, turnLeft, turnRight)
    this.mixer = new THREE.AnimationMixer(this.model);
    this.actions = {
      idle: null,
      walk: null,
      run: null,
      turnLeft: null,
      turnRight: null
    };

    for (const clip of asset.clips) {
      const n = (clip.name || '').toLowerCase();
      if (!this.actions.idle && /idle|stand|breath/.test(n)) {
        this.actions.idle = this.mixer.clipAction(clip);
      } else if (!this.actions.run && /run|sprint|jog/.test(n)) {
        this.actions.run = this.mixer.clipAction(clip);
      } else if (!this.actions.walk && /walk|stride|stroll/.test(n)) {
        this.actions.walk = this.mixer.clipAction(clip);
      } else if (!this.actions.turnLeft && /turn.?l|left.?turn/.test(n)) {
        this.actions.turnLeft = this.mixer.clipAction(clip);
      } else if (!this.actions.turnRight && /turn.?r|right.?turn/.test(n)) {
        this.actions.turnRight = this.mixer.clipAction(clip);
      }
    }

    this.state = 'idle';
    this.activeAction = null;
    this.turnBias = 0;
    this.headYaw = 0;
    this._tmpEuler = new THREE.Euler(0, 0, 0, 'XYZ');
    this._tmpQuat = new THREE.Quaternion();
    this._tmpQRootInv = new THREE.Quaternion();
    this._tmpQBone = new THREE.Quaternion();
    this._tmpQParent = new THREE.Quaternion();
    this._tmpQDelta = new THREE.Quaternion();
    this._tmpDirCur = new THREE.Vector3();
    this._tmpDirDes = new THREE.Vector3();
    this._upAxis = new THREE.Vector3(0, 1, 0);

    // Start in clean idle state
    this.setState('idle', 0);
  }

  _getBone(...names) {
    for (const n of names) {
      const b = this.bones[n.toLowerCase()];
      if (b) return b;
    }
    return null;
  }

  _setBoneOffset(boneName, rx, ry, rz, lerpAlpha = 1.0) {
    const key = boneName.toLowerCase();
    const b = this.bones[key];
    const rest = this.restQuats[key];
    if (!b || !rest) return;
    this._tmpEuler.set(rx, ry, rz, 'XYZ');
    this._tmpQuat.setFromEuler(this._tmpEuler);
    this._tmpQuat.premultiply(rest);
    if (lerpAlpha >= 0.999) {
      b.quaternion.copy(this._tmpQuat);
    } else {
      b.quaternion.slerp(this._tmpQuat, lerpAlpha);
    }
  }

  /**
   * Aims a limb bone's +Y length axis along an EXACT character-space direction (dx, dy, dz)
   * where +Z = forward (toward headlight), +Y = up, +X = character's left.
   * Immune to rotated shoulder/hip rest quaternions!
   */
  _aimBoneInRootSpace(boneName, dx, dy, dz, lerpAlpha = 1.0) {
    const key = boneName.toLowerCase();
    const b = this.bones[key];
    const rest = this.restQuats[key];
    if (!b || !rest || !b.parent) return;

    const prevQuat = lerpAlpha < 0.999 ? b.quaternion.clone() : null;

    // Start from clean rest pose so twist stays anatomical
    b.quaternion.copy(rest);
    this.root.updateMatrixWorld(true);

    this.root.getWorldQuaternion(this._tmpQRootInv).invert();
    b.getWorldQuaternion(this._tmpQBone).premultiply(this._tmpQRootInv);
    b.parent.getWorldQuaternion(this._tmpQParent).premultiply(this._tmpQRootInv);

    // Current +Y bone axis in character-root space
    this._tmpDirCur.copy(this._upAxis).applyQuaternion(this._tmpQBone).normalize();
    this._tmpDirDes.set(dx, dy, dz).normalize();

    this._tmpQDelta.setFromUnitVectors(this._tmpDirCur, this._tmpDirDes);
    // Desired world-in-root bone orientation -> convert to parent-local space
    this._tmpQBone.premultiply(this._tmpQDelta);
    const targetLocal = this._tmpQParent.invert().multiply(this._tmpQBone);

    if (prevQuat) {
      b.quaternion.copy(prevQuat).slerp(targetLocal, lerpAlpha);
    } else {
      b.quaternion.copy(targetLocal);
    }
  }

  setShadowQuality(highShadows) {
    this.highShadows = Boolean(highShadows);
    this.model.traverse((n) => {
      if (n.isMesh || n.isSkinnedMesh) {
        n.castShadow = this.highShadows;
        n.receiveShadow = this.highShadows;
      }
    });
  }

  setState(nextState, fadeSec = 0.22) {
    if (this.state === nextState && this.activeAction) return;
    this.state = nextState;

    if (nextState === 'seated') {
      if (this.activeAction) {
        this.activeAction.stop();
        this.activeAction = null;
      }
      this.mixer.stopAllAction();
      return;
    }

    // Pick native clip if available
    let targetAction = this.actions[nextState] || null;
    // For turnLeft / turnRight without dedicated turn clip, run walk clip softly while turning
    if (!targetAction && (nextState === 'turnLeft' || nextState === 'turnRight')) {
      targetAction = this.actions.walk;
    }

    if (targetAction) {
      if (this.activeAction !== targetAction) {
        targetAction.reset();
        targetAction.enabled = true;
        targetAction.setEffectiveWeight(1);
        targetAction.play();
        if (this.activeAction && fadeSec > 0) {
          this.activeAction.crossFadeTo(targetAction, fadeSec, false);
        } else if (this.activeAction) {
          this.activeAction.stop();
        }
        this.activeAction = targetAction;
      }
    } else if (this.activeAction) {
      // No native idle clip -> smoothly stop locomotion clip so procedural skeletal Idle pose takes over
      this.activeAction.fadeOut(Math.max(0.08, fadeSec));
      this.activeAction = null;
    }
  }

  /**
   * Updates locomotion animations ('idle' | 'walk' | 'run' | 'turnLeft' | 'turnRight')
   * plus procedural skeletal overlays for breathing, head-look, and smooth turning.
   */
  updateLocomotion(dt, elapsed, opts = {}) {
    const {
      moveSpeed = 0,
      turnRate = 0, // rad/s (+left, -right)
      headLookYaw = 0,
      isDangerDodge = false
    } = opts;

    // 1. State selection based on real speed & turn rate
    let nextState = 'idle';
    if (isDangerDodge || moveSpeed > 2.35) {
      nextState = 'run';
    } else if (Math.abs(turnRate) > 0.55 && moveSpeed < 1.8) {
      nextState = turnRate > 0 ? 'turnLeft' : 'turnRight';
    } else if (moveSpeed > 0.22) {
      nextState = 'walk';
    }
    this.setState(nextState, 0.22);

    // 2. Advance AnimationMixer with speed-matched cadence
    if (this.activeAction) {
      if (nextState === 'run') {
        this.activeAction.timeScale = THREE.MathUtils.clamp(moveSpeed / 3.2, 0.75, 1.45);
      } else if (nextState === 'walk') {
        this.activeAction.timeScale = THREE.MathUtils.clamp(moveSpeed / 1.55, 0.55, 1.35);
      } else if (nextState === 'turnLeft' || nextState === 'turnRight') {
        this.activeAction.timeScale = 0.75;
      } else {
        this.activeAction.timeScale = 1.0;
      }
    }
    this.mixer.update(dt);

    // 3. Smooth procedural skeletal Idle pose when no dedicated Idle clip exists
    if (this.state === 'idle' && !this.actions.idle) {
      const a = 1 - Math.exp(-9 * dt);
      const breath = Math.sin(elapsed * 2.2) * 0.025;
      const sway = Math.sin(elapsed * 1.1) * 0.02;

      // Reset legs calmly to neutral standing stance
      this._setBoneOffset('Hips', 0, sway * 0.5, sway * 0.4, a);
      this._setBoneOffset('LeftUpLeg', 0, 0, -0.02, a);
      this._setBoneOffset('RightUpLeg', 0, 0, 0.02, a);
      this._setBoneOffset('LeftLeg', 0.03, 0, 0, a);
      this._setBoneOffset('RightLeg', 0.03, 0, 0, a);
      this._setBoneOffset('Spine', breath, 0, 0, a);
      this._setBoneOffset('Spine01', breath * 0.8, 0, -sway * 0.5, a);
      this._setBoneOffset('Spine02', breath * 0.6, 0, 0, a);

      // Relax A-pose arms naturally downward beside hips (character-space aiming!)
      this._setBoneOffset('LeftShoulder', 0, 0, 0, a);
      this._setBoneOffset('RightShoulder', 0, 0, 0, a);
      this._aimBoneInRootSpace('LeftArm', 0.14, -0.98, 0.08 + breath, a);
      this._aimBoneInRootSpace('RightArm', -0.14, -0.98, 0.08 + breath, a);
      this._aimBoneInRootSpace('LeftForeArm', 0.06, -0.97, 0.22, a);
      this._aimBoneInRootSpace('RightForeArm', -0.06, -0.97, 0.22, a);
    }

    // 4. Additive skeletal Turn anticipation + Head look toward oncoming traffic
    const targetTurn = THREE.MathUtils.clamp(turnRate * 0.28, -0.35, 0.35);
    this.turnBias = THREE.MathUtils.lerp(this.turnBias, targetTurn, 1 - Math.exp(-8 * dt));
    this.headYaw = THREE.MathUtils.lerp(this.headYaw, THREE.MathUtils.clamp(headLookYaw, -0.85, 0.85), 1 - Math.exp(-7 * dt));

    const spine02 = this._getBone('Spine02', 'UpperChest', 'Chest');
    if (spine02 && Math.abs(this.turnBias) > 0.005) {
      this._tmpEuler.set(0, this.turnBias * 0.65, -this.turnBias * 0.25, 'XYZ');
      this._tmpQuat.setFromEuler(this._tmpEuler);
      spine02.quaternion.multiply(this._tmpQuat);
    }
    const head = this._getBone('Head');
    if (head && Math.abs(this.headYaw + this.turnBias) > 0.005) {
      this._tmpEuler.set(0, THREE.MathUtils.clamp(this.headYaw + this.turnBias * 0.8, -0.95, 0.95), 0, 'XYZ');
      this._tmpQuat.setFromEuler(this._tmpEuler);
      head.quaternion.multiply(this._tmpQuat);
    }
  }

  /**
   * Poses the rigged 24-bone skeleton cleanly onto a scooter / motorcycle / jeep seat
   * using character-space bone aiming so hands ALWAYS reach FORWARD onto the handlebars
   * and feet rest cleanly on the floorboards (immune to shoulder/hip rest-pose orientation!).
   */
  updateSeatedPose(poseType, steerVisual = 0, leanAngle = 0, elapsed = 0) {
    if (this.state !== 'seated') {
      this.setState('seated', 0);
    }

    const isVespa = poseType === 'vespa';
    const isEnfield = poseType === 'enfield' || poseType === 'moto';
    const isMoto = isVespa || isEnfield;
    const isCar = poseType === 'car' || poseType === 'jeep' || poseType === 'gt911';
    const breath = Math.sin(elapsed * 2.5) * 0.012;
    const steer = THREE.MathUtils.clamp(steerVisual, -0.5, 0.5);

    // Lower model cleanly in meters so seated hips rest squarely on the saddle
    const seatDrop = isCar ? 0.30 : isVespa ? 0.24 : 0.19;
    this.model.position.y = this.baseModelY - seatDrop;

    // 1. Torso & head posture (slight natural lean forward + corner head turn)
    const torsoPitch = isVespa ? 0.14 : isEnfield ? 0.20 : 0.05;
    this._setBoneOffset('Hips', 0.04, 0, -leanAngle * 0.16, 1);
    this._setBoneOffset('Spine', torsoPitch * 0.45 + breath, 0, 0, 1);
    this._setBoneOffset('Spine01', torsoPitch * 0.35 + breath, steer * 0.10, -leanAngle * 0.14, 1);
    this._setBoneOffset('Spine02', torsoPitch * 0.20, steer * 0.12, 0, 1);
    this._setBoneOffset('neck', -torsoPitch * 0.42, steer * 0.20, 0, 1);
    this._setBoneOffset('Head', -torsoPitch * 0.35, steer * 0.38, -leanAngle * 0.20, 1);
    this._setBoneOffset('LeftShoulder', 0, 0, 0, 1);
    this._setBoneOffset('RightShoulder', 0, 0, 0, 1);

    // 2. Legs posed in character-space (+Z forward, -Y down, +X left / -X right)
    const thighSpread = isVespa ? 0.16 : isEnfield ? 0.36 : 0.14;
    const thighY = isVespa ? -0.18 : isEnfield ? -0.44 : -0.06;
    const thighZ = isEnfield ? 0.82 : 0.96;
    const shinX = isEnfield ? 0.06 : 0.04;
    const shinZ = isVespa ? 0.22 : isEnfield ? -0.10 : 0.42;

    this._aimBoneInRootSpace('LeftUpLeg', thighSpread, thighY, thighZ, 1);
    this._aimBoneInRootSpace('RightUpLeg', -thighSpread, thighY, thighZ, 1);
    this._aimBoneInRootSpace('LeftLeg', shinX, -0.96, shinZ, 1);
    this._aimBoneInRootSpace('RightLeg', -shinX, -0.96, shinZ, 1);

    // 3. Arms reaching FORWARD (+Z) onto the left and right handlebars / steering wheel!
    // Remember: +X is left hand, -X is right hand, +Z is forward toward headlight!
    const upperY = isVespa ? -0.46 : isEnfield ? -0.44 : -0.52;
    const upperX = isVespa ? 0.26 : isEnfield ? 0.30 : 0.28;
    const upperZ = isEnfield ? 0.86 : 0.86;
    const foreY = isVespa ? -0.16 : isEnfield ? -0.18 : -0.06;
    const foreX = isVespa ? 0.14 : isEnfield ? 0.16 : 0.06;

    // Turning handlebars pushes one grip slightly forward and pulls the other slightly back
    this._aimBoneInRootSpace('LeftArm', upperX, upperY, upperZ + steer * 0.18, 1);
    this._aimBoneInRootSpace('RightArm', -upperX, upperY, upperZ - steer * 0.18, 1);
    this._aimBoneInRootSpace('LeftForeArm', foreX + steer * 0.12, foreY, 0.98 + steer * 0.12, 1);
    this._aimBoneInRootSpace('RightForeArm', -foreX + steer * 0.12, foreY, 0.98 - steer * 0.12, 1);
  }
}
