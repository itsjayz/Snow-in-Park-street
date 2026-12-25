import * as THREE from 'three';
import { Batch } from './batch';
import { Bulbs } from './bulbs';
import { Colliders } from './colliders';
import type { Drifts } from './snow';

export interface Shelter {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  y: number;
}

/** A lamp the scene wants. Only the nearest few are lit at once, so the street can be long without costing more. */
export interface Lamp { x: number; y: number; z: number; color: number; power: number; reach: number; decay: number }
/** A building's footprint, for the map. */
export interface Block { minX: number; maxX: number; minZ: number; maxZ: number; landmark?: boolean }

/** A tree that can be decorated: `h` is the height of the boughs, `s` their spread. */
export interface Tree { x: number; z: number; h: number; s: number; big?: boolean }

export interface Ctx {
  trees: Tree[];
  drifts: Drifts;
  lamps: Lamp[];
  blocks: Block[];
  scene: THREE.Scene;
  batch: Batch; // static, shadow-casting geometry
  glowBatch: Batch; // unlit emissive tubes and stars
  pools: Batch; // additive light pools on the ground
  root: THREE.Group; // unique meshes (signs etc.)
  bulbs: Bulbs;
  colliders: Colliders;
  shelters: Shelter[]; // places snow does not fall (awnings)
  animated: ((t: number) => void)[];
  ledge?: { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; texture: THREE.Texture; mesh: THREE.Mesh };
}
