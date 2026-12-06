import * as THREE from 'three';
import { getVehicleById, VehicleDefinition } from '../data/vehicles';
import {
  DeployedUnit,
  GameSession,
  HazardEntity,
  PatientEntity,
  RemotePeerState,
} from '../game/GameSession';
import { BuildingRecord, CHUNK_SIZE, ChunkData, worldToChunk } from './CityGenerator';

interface ChunkVisualGroup {
  key: string;
  group: THREE.Group;
  doorPivots: Map<string, THREE.Group>;
  buildingShells: Map<string, THREE.Mesh>;
}

export class WorldRenderer {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;

  private ambientLight: THREE.AmbientLight;
  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;

  private chunkRoot = new THREE.Group();
  private dynamicRoot = new THREE.Group();
  private interiorGroup = new THREE.Group();
  private activeInteriorBuildingId: string | null = null;

  private loadedChunks = new Map<string, ChunkVisualGroup>();
  private unitMeshes = new Map<string, { root: THREE.Group; vehicleId: string; lightL: THREE.Mesh; lightR: THREE.Mesh; boom?: THREE.Object3D; spray?: THREE.Mesh }>();
  private peerMeshes = new Map<string, { root: THREE.Group; vehicleId: string }>();
  private patientMeshes = new Map<string, { root: THREE.Group; ring: THREE.Mesh }>();
  private hazardMeshes = new Map<string, { root: THREE.Group; type: string; core: THREE.Object3D }>();
  private trafficMeshes: THREE.Mesh[] = [];
  private trainMeshes: THREE.Group[] = [];

  private rescuerGroup: THREE.Group;
  private stretcherGroup: THREE.Group;
  private waypointBeacon: THREE.Mesh;
  private rainPoints: THREE.Points;
  private waterOceanPlane: THREE.Mesh;

  // Shared reusable geometries to keep GPU memory tiny
  private boxGeo = new THREE.BoxGeometry(1, 1, 1);
  private cylGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
  private coneGeo = new THREE.ConeGeometry(0.7, 1.5, 10);
  private ringGeo = new THREE.RingGeometry(1.1, 1.55, 24);

  public cameraMode: 'chase' | 'aerial' | 'hood' = 'chase';
  public cameraZoom = 1.0;
  private clock = new THREE.Clock();

  constructor(container: HTMLElement) {
    this.container = container;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#7dd3fc');
    this.scene.fog = new THREE.FogExp2('#7dd3fc', 0.0022);

    const w = Math.max(320, container.clientWidth);
    const h = Math.max(240, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(58, w / h, 0.5, 1100);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.ambientLight = new THREE.AmbientLight('#ffffff', 0.55);
    this.hemiLight = new THREE.HemisphereLight('#bae6fd', '#334155', 0.65);
    this.sunLight = new THREE.DirectionalLight('#fffbeb', 1.25);
    this.sunLight.position.set(80, 140, 60);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 360;
    const d = 110;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;

    this.scene.add(this.ambientLight, this.hemiLight, this.sunLight);
    this.scene.add(this.chunkRoot, this.interiorGroup, this.dynamicRoot);

    // Base water/earth horizon plane beneath chunk tiles
    const oceanGeo = new THREE.PlaneGeometry(12000, 12000);
    oceanGeo.rotateX(-Math.PI / 2);
    this.waterOceanPlane = new THREE.Mesh(
      oceanGeo,
      new THREE.MeshStandardMaterial({ color: '#0369a1', roughness: 0.25, metalness: 0.35 })
    );
    this.waterOceanPlane.position.y = -0.35;
    this.scene.add(this.waterOceanPlane);

    // Rescuer character + stretcher
    this.rescuerGroup = this.buildRescuerCharacter();
    this.stretcherGroup = this.buildStretcherMesh();
    this.rescuerGroup.add(this.stretcherGroup);
    this.dynamicRoot.add(this.rescuerGroup);

    // Dispatch waypoint beacon
    const beaconGeo = new THREE.CylinderGeometry(0.6, 2.2, 45, 16, 1, true);
    const beaconMat = new THREE.MeshBasicMaterial({
      color: '#22d3ee',
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.waypointBeacon = new THREE.Mesh(beaconGeo, beaconMat);
    this.waypointBeacon.position.y = 22.5;
    this.dynamicRoot.add(this.waypointBeacon);

    // Rain particle system (pooled buffer)
    this.rainPoints = this.createRainSystem();
    this.scene.add(this.rainPoints);

    window.addEventListener('resize', this.handleResize);
  }

  private handleResize = (): void => {
    if (!this.container) return;
    const w = Math.max(320, this.container.clientWidth);
    const h = Math.max(240, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  public setQuality(quality: 'high' | 'balanced' | 'performance'): void {
    this.renderer.shadowMap.enabled = quality === 'high';
    this.renderer.setPixelRatio(
      quality === 'high' ? Math.min(window.devicePixelRatio || 1, 2) : quality === 'balanced' ? 1.25 : 1
    );
  }

  private createRainSystem(): THREE.Points {
    const count = 1400;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 140;
      positions[i * 3 + 1] = Math.random() * 55;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 140;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: '#bae6fd',
      size: 0.35,
      transparent: true,
      opacity: 0.65,
    });
    const pts = new THREE.Points(geo, mat);
    pts.visible = false;
    return pts;
  }

  private buildRescuerCharacter(): THREE.Group {
    const g = new THREE.Group();
    const legs = new THREE.Mesh(
      this.boxGeo,
      new THREE.MeshStandardMaterial({ color: '#1e293b' })
    );
    legs.scale.set(0.55, 0.85, 0.35);
    legs.position.y = 0.42;

    const torso = new THREE.Mesh(
      this.boxGeo,
      new THREE.MeshStandardMaterial({ color: '#ef4444' })
    );
    torso.scale.set(0.68, 0.82, 0.42);
    torso.position.y = 1.22;

    const vestStripe = new THREE.Mesh(
      this.boxGeo,
      new THREE.MeshBasicMaterial({ color: '#fde047' })
    );
    vestStripe.scale.set(0.7, 0.14, 0.44);
    vestStripe.position.y = 1.25;

    const head = new THREE.Mesh(
      this.boxGeo,
      new THREE.MeshStandardMaterial({ color: '#fed7aa' })
    );
    head.scale.set(0.42, 0.42, 0.42);
    head.position.y = 1.85;

    const helmet = new THREE.Mesh(
      this.boxGeo,
      new THREE.MeshStandardMaterial({ color: '#f8fafc' })
    );
    helmet.scale.set(0.48, 0.22, 0.5);
    helmet.position.y = 2.08;

    g.add(legs, torso, vestStripe, head, helmet);
    return g;
  }

  private buildStretcherMesh(): THREE.Group {
    const g = new THREE.Group();
    const bed = new THREE.Mesh(
      this.boxGeo,
      new THREE.MeshStandardMaterial({ color: '#f97316' })
    );
    bed.scale.set(0.75, 0.14, 1.8);
    bed.position.set(0, 0.75, -1.25);

    const blanket = new THREE.Mesh(
      this.boxGeo,
      new THREE.MeshStandardMaterial({ color: '#e2e8f0' })
    );
    blanket.scale.set(0.62, 0.25, 1.35);
    blanket.position.set(0, 0.92, -1.25);

    g.add(bed, blanket);
    g.visible = false;
    return g;
  }

  private buildVehicleMesh(def: VehicleDefinition): {
    root: THREE.Group;
    lightL: THREE.Mesh;
    lightR: THREE.Mesh;
    boom?: THREE.Object3D;
    spray?: THREE.Mesh;
  } {
    const root = new THREE.Group();
    const { width: w, height: h, length: l } = def.dimensions;

    const primaryMat = new THREE.MeshStandardMaterial({
      color: def.primaryColor,
      roughness: 0.35,
      metalness: 0.15,
    });
    const secondaryMat = new THREE.MeshStandardMaterial({
      color: def.secondaryColor,
      roughness: 0.4,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: def.accentColor,
      emissive: def.accentColor,
      emissiveIntensity: 0.18,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.1,
      metalness: 0.7,
    });
    const tireMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.85 });

    if (def.waterCapable) {
      // Amphibious Flood Rescue RIB Boat!
      const hull = new THREE.Mesh(this.boxGeo, primaryMat);
      hull.scale.set(w, h * 0.45, l);
      hull.position.y = h * 0.28;
      hull.castShadow = true;

      const consoleCab = new THREE.Mesh(this.boxGeo, secondaryMat);
      consoleCab.scale.set(w * 0.58, h * 0.55, l * 0.36);
      consoleCab.position.set(0, h * 0.7, 0.2);

      const windshield = new THREE.Mesh(this.boxGeo, glassMat);
      windshield.scale.set(w * 0.54, h * 0.3, 0.12);
      windshield.position.set(0, h * 0.9, l * 0.2);

      root.add(hull, consoleCab, windshield);
    } else {
      // Chassis + Cab + Rear Module
      const body = new THREE.Mesh(this.boxGeo, primaryMat);
      body.scale.set(w, h * 0.72, l * 0.96);
      body.position.y = h * 0.46;
      body.castShadow = true;
      body.receiveShadow = true;

      const stripe = new THREE.Mesh(this.boxGeo, secondaryMat);
      stripe.scale.set(w + 0.05, h * 0.2, l * 0.97);
      stripe.position.y = h * 0.44;

      const windshield = new THREE.Mesh(this.boxGeo, glassMat);
      windshield.scale.set(w * 0.88, h * 0.3, 0.18);
      windshield.position.set(0, h * 0.62, l * 0.46);

      const headlightL = new THREE.Mesh(
        this.boxGeo,
        new THREE.MeshBasicMaterial({ color: '#fef9c3' })
      );
      headlightL.scale.set(0.32, 0.18, 0.1);
      headlightL.position.set(-w * 0.34, 0.55, l * 0.49);
      const headlightR = headlightL.clone();
      headlightR.position.x = w * 0.34;

      root.add(body, stripe, windshield, headlightL, headlightR);

      // 4 Wheels
      const wheelOffsets = [
        [-w * 0.48, 0.42, l * 0.3],
        [w * 0.48, 0.42, l * 0.3],
        [-w * 0.48, 0.42, -l * 0.3],
        [w * 0.48, 0.42, -l * 0.3],
      ];
      for (const [wx, wy, wz] of wheelOffsets) {
        const wheel = new THREE.Mesh(this.cylGeo, tireMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.scale.set(0.84, 0.32, 0.84);
        wheel.position.set(wx, wy, wz);
        root.add(wheel);
      }
    }

    // Specialized vehicle equipment superstructures
    let boom: THREE.Object3D | undefined;
    let spray: THREE.Mesh | undefined;

    if (def.id === 'water_tanker') {
      const tank = new THREE.Mesh(this.cylGeo, secondaryMat);
      tank.rotation.x = Math.PI / 2;
      tank.scale.set(w * 0.88, l * 0.62, w * 0.88);
      tank.position.set(0, h * 0.72, -l * 0.12);
      root.add(tank);
    } else if (def.id === 'ladder_fire_truck') {
      const ladderPivot = new THREE.Group();
      ladderPivot.position.set(0, h * 0.84, -l * 0.25);
      const ladderBeam = new THREE.Mesh(
        this.boxGeo,
        new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.6 })
      );
      ladderBeam.scale.set(0.85, 0.35, l * 0.95);
      ladderBeam.position.set(0, 0.2, l * 0.35);
      ladderPivot.add(ladderBeam);
      root.add(ladderPivot);
      boom = ladderPivot;
    } else if (def.id === 'crane_recovery') {
      const cranePivot = new THREE.Group();
      cranePivot.position.set(0, h * 0.8, -l * 0.2);
      const arm = new THREE.Mesh(this.boxGeo, accentMat);
      arm.scale.set(0.65, 0.65, l * 0.88);
      arm.position.set(0, 0.5, l * 0.32);
      arm.rotation.x = -0.28;
      cranePivot.add(arm);
      root.add(cranePivot);
      boom = cranePivot;
    } else if (def.id === 'disaster_command' || def.id === 'mobile_medical_unit') {
      const dish = new THREE.Mesh(this.cylGeo, accentMat);
      dish.scale.set(1.5, 0.25, 1.5);
      dish.position.set(0, h * 0.92, 0);
      root.add(dish);
      boom = dish;
    }

    if (def.category === 'fire') {
      const sprayGeo = new THREE.ConeGeometry(1.6, 18, 12, 1, true);
      sprayGeo.rotateX(Math.PI / 2);
      spray = new THREE.Mesh(
        sprayGeo,
        new THREE.MeshBasicMaterial({
          color: '#38bdf8',
          transparent: true,
          opacity: 0.55,
          side: THREE.DoubleSide,
        })
      );
      spray.position.set(0, h * 0.85, l * 0.5 + 9);
      spray.visible = false;
      root.add(spray);
    }

    // Dual emergency strobe lightbars
    const lightL = new THREE.Mesh(
      this.boxGeo,
      new THREE.MeshBasicMaterial({ color: '#ef4444' })
    );
    lightL.scale.set(w * 0.34, 0.22, 0.38);
    lightL.position.set(-w * 0.22, h * 0.86, l * 0.26);

    const lightR = new THREE.Mesh(
      this.boxGeo,
      new THREE.MeshBasicMaterial({ color: '#3b82f6' })
    );
    lightR.scale.set(w * 0.34, 0.22, 0.38);
    lightR.position.set(w * 0.22, h * 0.86, l * 0.26);

    root.add(lightL, lightR);
    return { root, lightL, lightR, boom, spray };
  }

  private buildChunkVisual(chunk: ChunkData): ChunkVisualGroup {
    const group = new THREE.Group();
    const doorPivots = new Map<string, THREE.Group>();
    const buildingShells = new Map<string, THREE.Mesh>();

    const cxCenter = chunk.originX + CHUNK_SIZE * 0.5;
    const czCenter = chunk.originZ + CHUNK_SIZE * 0.5;

    if (chunk.isWaterChunk) {
      const waterTile = new THREE.Mesh(
        new THREE.PlaneGeometry(CHUNK_SIZE, CHUNK_SIZE),
        new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.2, metalness: 0.35 })
      );
      waterTile.rotation.x = -Math.PI / 2;
      waterTile.position.set(cxCenter, -0.05, czCenter);
      group.add(waterTile);
      return { key: chunk.key, group, doorPivots, buildingShells };
    }

    if (chunk.isBridgeChunk) {
      // Cable-stayed Mumbai Sea Link / Creek Bridge Deck + Pylons!
      const deck = new THREE.Mesh(
        this.boxGeo,
        new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.7 })
      );
      deck.scale.set(CHUNK_SIZE, 1.2, 42);
      deck.position.set(cxCenter, 0.1, czCenter);
      deck.receiveShadow = true;

      const pylon = new THREE.Mesh(
        this.boxGeo,
        new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4 })
      );
      pylon.scale.set(3.5, 44, 3.5);
      pylon.position.set(cxCenter, 22, czCenter - 22);
      const pylon2 = pylon.clone();
      pylon2.position.z = czCenter + 22;

      group.add(deck, pylon, pylon2);
      return { key: chunk.key, group, doorPivots, buildingShells };
    }

    // Asphalt base for roads + sidewalks for quadrants
    const asphalt = new THREE.Mesh(
      new THREE.PlaneGeometry(CHUNK_SIZE, CHUNK_SIZE),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.88 })
    );
    asphalt.rotation.x = -Math.PI / 2;
    asphalt.position.set(cxCenter, 0, czCenter);
    asphalt.receiveShadow = true;
    group.add(asphalt);

    // 4 Sidewalk islands
    const sidewalkMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.8 });
    const quadCenters = [
      [43, 43],
      [117, 43],
      [43, 117],
      [117, 117],
    ];
    for (const [qx, qz] of quadCenters) {
      const sw = new THREE.Mesh(this.boxGeo, sidewalkMat);
      sw.scale.set(58, 0.22, 58);
      sw.position.set(chunk.originX + qx, 0.11, chunk.originZ + qz);
      sw.receiveShadow = true;
      group.add(sw);
    }

    // Road center yellow dashed markings (instanced)
    const dashMat = new THREE.MeshBasicMaterial({ color: '#facc15' });
    const dashInst = new THREE.InstancedMesh(this.boxGeo, dashMat, 20);
    const dummy = new THREE.Object3D();
    let di = 0;
    for (let s = 16; s < CHUNK_SIZE; s += 16) {
      dummy.position.set(chunk.originX + s, 0.04, chunk.originZ + 80);
      dummy.scale.set(6, 0.04, 0.35);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      dashInst.setMatrixAt(di++, dummy.matrix);

      dummy.position.set(chunk.originX + 80, 0.04, chunk.originZ + s);
      dummy.scale.set(0.35, 0.04, 6);
      dummy.updateMatrix();
      dashInst.setMatrixAt(di++, dummy.matrix);
    }
    dashInst.count = di;
    group.add(dashInst);

    // Railway tracks if present in this chunk
    if (chunk.hasRailCorridor && chunk.railX !== null) {
      const railBed = new THREE.Mesh(
        this.boxGeo,
        new THREE.MeshStandardMaterial({ color: '#57534e', roughness: 0.95 })
      );
      railBed.scale.set(8.5, 0.16, CHUNK_SIZE);
      railBed.position.set(chunk.railX, 0.08, czCenter);
      group.add(railBed);

      const steelMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.8 });
      for (const offset of [-1.8, 1.8]) {
        const rail = new THREE.Mesh(this.boxGeo, steelMat);
        rail.scale.set(0.22, 0.28, CHUNK_SIZE);
        rail.position.set(chunk.railX + offset, 0.2, czCenter);
        group.add(rail);
      }
    }

    // Buildings with doors, roof trims & civic emblems
    for (const b of chunk.buildings) {
      const bGroup = new THREE.Group();

      const shellMat = new THREE.MeshStandardMaterial({
        color: b.wallColor,
        roughness: 0.65,
      });
      const shell = new THREE.Mesh(this.boxGeo, shellMat);
      shell.scale.set(b.width, b.height, b.depth);
      shell.position.set(b.x, b.height * 0.5, b.z);
      shell.castShadow = true;
      shell.receiveShadow = true;
      bGroup.add(shell);
      buildingShells.set(b.id, shell);

      // Roof cap
      const roof = new THREE.Mesh(
        this.boxGeo,
        new THREE.MeshStandardMaterial({ color: b.roofColor, roughness: 0.6 })
      );
      roof.scale.set(b.width + 0.6, 0.65, b.depth + 0.6);
      roof.position.set(b.x, b.height + 0.32, b.z);
      shell.attach(roof);

      // Glowing horizontal window strips on tall buildings
      const winBands = Math.min(6, Math.max(1, Math.floor(b.floors / 2)));
      const winMat = new THREE.MeshStandardMaterial({
        color: '#bae6fd',
        emissive: '#fde68a',
        emissiveIntensity: 0.22,
      });
      for (let wb = 0; wb < winBands; wb++) {
        const wy = ((wb + 1) / (winBands + 1)) * b.height;
        if (wy < 4.0) continue;
        const band = new THREE.Mesh(this.boxGeo, winMat);
        band.scale.set(b.width + 0.14, 0.85, b.depth + 0.14);
        band.position.set(b.x, wy, b.z);
        shell.attach(band);
      }

      // Special Hospital Red Cross & ER Drop-off Zone!
      if (b.archetype === 'hospital') {
        const crossMat = new THREE.MeshBasicMaterial({ color: '#ef4444' });
        const c1 = new THREE.Mesh(this.boxGeo, crossMat);
        c1.scale.set(5.5, 1.4, 0.5);
        c1.position.set(b.x, b.height + 2.2, b.z);
        const c2 = new THREE.Mesh(this.boxGeo, crossMat);
        c2.scale.set(1.4, 5.5, 0.5);
        c2.position.set(b.x, b.height + 2.2, b.z);
        bGroup.add(c1, c2);

        const erZone = new THREE.Mesh(
          this.ringGeo,
          new THREE.MeshBasicMaterial({ color: '#22c55e', side: THREE.DoubleSide })
        );
        erZone.rotation.x = -Math.PI / 2;
        erZone.scale.set(5.5, 5.5, 1);
        erZone.position.set(b.doorX, 0.26, b.doorZ + (b.doorSide === 'south' ? 8 : -8));
        bGroup.add(erZone);
      }

      // Hinged Interactive Doorway!
      if (b.enterable) {
        const signDir = b.doorSide === 'south' ? 1 : -1;
        const frame = new THREE.Mesh(
          this.boxGeo,
          new THREE.MeshStandardMaterial({ color: b.trimColor })
        );
        frame.scale.set(b.doorWidth + 0.5, 3.3, 0.45);
        frame.position.set(b.doorX, 1.65, b.doorZ + signDir * 0.06);
        bGroup.add(frame);

        // Dark doorway threshold recess
        const recess = new THREE.Mesh(
          this.boxGeo,
          new THREE.MeshBasicMaterial({ color: '#0f172a' })
        );
        recess.scale.set(b.doorWidth, 3.0, 0.35);
        recess.position.set(b.doorX, 1.5, b.doorZ + signDir * 0.08);
        bGroup.add(recess);

        // Hinged door panel pivoting from left edge
        const pivot = new THREE.Group();
        pivot.position.set(b.doorX - b.doorWidth * 0.5, 0, b.doorZ + signDir * 0.22);
        const doorLeaf = new THREE.Mesh(
          this.boxGeo,
          new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.5 })
        );
        doorLeaf.scale.set(b.doorWidth * 0.96, 2.95, 0.16);
        doorLeaf.position.set(b.doorWidth * 0.48, 1.48, 0);
        pivot.add(doorLeaf);
        bGroup.add(pivot);
        doorPivots.set(b.id, pivot);
      }

      group.add(bGroup);
    }

    // Instanced Trees
    if (chunk.trees.length > 0) {
      const trunkInst = new THREE.InstancedMesh(
        this.cylGeo,
        new THREE.MeshStandardMaterial({ color: '#78350f' }),
        chunk.trees.length
      );
      const crownInst = new THREE.InstancedMesh(
        this.coneGeo,
        new THREE.MeshStandardMaterial({ color: '#15803d' }),
        chunk.trees.length
      );
      chunk.trees.forEach((t, idx) => {
        dummy.position.set(t.x, 1.4 * t.scale, t.z);
        dummy.scale.set(0.55 * t.scale, 2.8 * t.scale, 0.55 * t.scale);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(t.x, 3.9 * t.scale, t.z);
        dummy.scale.set(2.8 * t.scale, 3.8 * t.scale, 2.8 * t.scale);
        dummy.updateMatrix();
        crownInst.setMatrixAt(idx, dummy.matrix);
      });
      group.add(trunkInst, crownInst);
    }

    return { key: chunk.key, group, doorPivots, buildingShells };
  }

  // Lazy cutaway interior builder when player steps inside a building!
  private syncCutawayInterior(b: BuildingRecord | null): void {
    const nextId = b?.id ?? null;
    if (nextId === this.activeInteriorBuildingId) {
      // Update prop colors if activated
      if (b) {
        for (const child of this.interiorGroup.children) {
          if (child.userData?.propId) {
            const prop = b.interiorProps.find((p) => p.id === child.userData.propId);
            if (prop?.activated && child instanceof THREE.Mesh) {
              (child.material as THREE.MeshStandardMaterial).color.set('#22c55e');
            }
          }
        }
      }
      return;
    }

    // Restore previous building shell visibility
    if (this.activeInteriorBuildingId) {
      for (const cv of this.loadedChunks.values()) {
        const oldShell = cv.buildingShells.get(this.activeInteriorBuildingId);
        if (oldShell) oldShell.visible = true;
      }
    }

    this.interiorGroup.clear();
    this.activeInteriorBuildingId = nextId;

    if (!b) return;

    // Hide exterior upper shell so camera has an unobstructed cutaway view inside!
    for (const cv of this.loadedChunks.values()) {
      const shell = cv.buildingShells.get(b.id);
      if (shell) shell.visible = false;
    }

    // Cutaway tiled floor
    const floor = new THREE.Mesh(
      this.boxGeo,
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.5 })
    );
    floor.scale.set(b.width - 0.4, 0.28, b.depth - 0.4);
    floor.position.set(b.x, 0.25, b.z);
    this.interiorGroup.add(floor);

    // Cutaway 2.6m low perimeter walls with doorway gap
    const wallMat = new THREE.MeshStandardMaterial({ color: b.wallColor, roughness: 0.7 });
    const backZ = b.doorSide === 'south' ? b.z - b.depth * 0.5 + 0.35 : b.z + b.depth * 0.5 - 0.35;
    const backWall = new THREE.Mesh(this.boxGeo, wallMat);
    backWall.scale.set(b.width, 2.8, 0.7);
    backWall.position.set(b.x, 1.5, backZ);

    const leftWall = new THREE.Mesh(this.boxGeo, wallMat);
    leftWall.scale.set(0.7, 2.8, b.depth);
    leftWall.position.set(b.x - b.width * 0.5 + 0.35, 1.5, b.z);

    const rightWall = leftWall.clone();
    rightWall.position.x = b.x + b.width * 0.5 - 0.35;

    // Warm indoor point light
    const roomLight = new THREE.PointLight('#fef3c7', 2.2, 32);
    roomLight.position.set(b.x, 5.5, b.z);

    // Center table / counter prop
    const table = new THREE.Mesh(
      this.boxGeo,
      new THREE.MeshStandardMaterial({ color: '#78350f' })
    );
    table.scale.set(3.2, 0.9, 1.8);
    table.position.set(b.x + 3.5, 0.7, b.z);

    this.interiorGroup.add(backWall, leftWall, rightWall, roomLight, table);

    // Interactive interior equipment props (Gas Valve, Breaker, Medkit, Extinguisher)
    for (const prop of b.interiorProps) {
      const color =
        prop.activated
          ? '#22c55e'
          : prop.kind === 'gas_valve'
          ? '#eab308'
          : prop.kind === 'fire_extinguisher'
          ? '#ef4444'
          : prop.kind === 'medkit_cabinet'
          ? '#38bdf8'
          : '#f97316';
      const mesh = new THREE.Mesh(
        this.boxGeo,
        new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.3 })
      );
      mesh.scale.set(1.1, 1.4, 1.1);
      mesh.position.set(prop.x, 0.95, prop.z);
      mesh.userData = { propId: prop.id };
      this.interiorGroup.add(mesh);
    }
  }

  private syncStreamedChunks(session: GameSession, centerX: number, centerZ: number): void {
    const { cx, cz } = worldToChunk(centerX, centerZ);
    const radius = 2; // 5x5 = 25 chunks (800m x 800m active 3D view around player)
    const neededKeys = new Set<string>();

    for (let dx = -radius; dx <= radius; dx++) {
      for (let dz = -radius; dz <= radius; dz++) {
        const chunk = session.world.getChunk(cx + dx, cz + dz);
        neededKeys.add(chunk.key);
        if (!this.loadedChunks.has(chunk.key)) {
          const vis = this.buildChunkVisual(chunk);
          this.loadedChunks.set(chunk.key, vis);
          this.chunkRoot.add(vis.group);
        }
      }
    }

    // Evict distant chunks cleanly
    for (const [k, vis] of this.loadedChunks.entries()) {
      if (!neededKeys.has(k)) {
        this.chunkRoot.remove(vis.group);
        this.loadedChunks.delete(k);
      }
    }

    // Animate door hinges on nearby chunks
    for (const vis of this.loadedChunks.values()) {
      for (const [bId, pivot] of vis.doorPivots.entries()) {
        const prog = session.doorAnimProgress[bId] ?? (session.doorsOpen[bId] ? 1 : 0);
        pivot.rotation.y = -prog * Math.PI * 0.54;
      }
    }
  }

  private syncUnits(units: DeployedUnit[], elapsed: number): void {
    const activeIds = new Set(units.map((u) => u.instanceId));
    for (const [id, entry] of this.unitMeshes.entries()) {
      if (!activeIds.has(id)) {
        this.dynamicRoot.remove(entry.root);
        this.unitMeshes.delete(id);
      }
    }

    const strobeToggle = Math.floor(elapsed * 8) % 2 === 0;

    for (const u of units) {
      let entry = this.unitMeshes.get(u.instanceId);
      if (!entry || entry.vehicleId !== u.vehicleId) {
        if (entry) this.dynamicRoot.remove(entry.root);
        const built = this.buildVehicleMesh(u.def);
        entry = { ...built, vehicleId: u.vehicleId };
        this.unitMeshes.set(u.instanceId, entry);
        this.dynamicRoot.add(entry.root);
      }

      entry.root.position.set(u.x, 0.12, u.z);
      entry.root.rotation.y = u.heading;

      if (u.sirenOn || u.abilityActive) {
        (entry.lightL.material as THREE.MeshBasicMaterial).color.set(strobeToggle ? '#ef4444' : '#3b82f6');
        (entry.lightR.material as THREE.MeshBasicMaterial).color.set(strobeToggle ? '#3b82f6' : '#ef4444');
      } else {
        (entry.lightL.material as THREE.MeshBasicMaterial).color.set('#7f1d1d');
        (entry.lightR.material as THREE.MeshBasicMaterial).color.set('#1e3a8a');
      }

      if (entry.spray) {
        entry.spray.visible = u.abilityActive && u.waterLiters > 0;
      }
      if (entry.boom) {
        if (u.vehicleId === 'ladder_fire_truck' || u.vehicleId === 'crane_recovery') {
          entry.boom.rotation.x = u.abilityActive ? -0.58 : -0.1;
        } else {
          entry.boom.rotation.y = elapsed * 2.2;
        }
      }
    }
  }

  private syncRemotePeers(peers: Map<string, RemotePeerState>): void {
    for (const [pid, entry] of this.peerMeshes.entries()) {
      if (!peers.has(pid)) {
        this.dynamicRoot.remove(entry.root);
        this.peerMeshes.delete(pid);
      }
    }

    for (const [pid, peer] of peers.entries()) {
      let entry = this.peerMeshes.get(pid);
      const neededKey = peer.mode === 'on_foot' ? '__foot__' : peer.vehicleId;
      if (!entry || entry.vehicleId !== neededKey) {
        if (entry) this.dynamicRoot.remove(entry.root);
        const root =
          peer.mode === 'on_foot'
            ? this.buildRescuerCharacter()
            : this.buildVehicleMesh(getVehicleById(peer.vehicleId)).root;

        // Teammate cyan indicator beacon overhead
        const marker = new THREE.Mesh(
          this.coneGeo,
          new THREE.MeshBasicMaterial({ color: '#22d3ee' })
        );
        marker.rotation.x = Math.PI;
        marker.scale.set(0.8, 0.9, 0.8);
        marker.position.y = 4.6;
        root.add(marker);

        entry = { root, vehicleId: neededKey };
        this.peerMeshes.set(pid, entry);
        this.dynamicRoot.add(root);
      }
      entry.root.position.set(peer.x, 0.12, peer.z);
      entry.root.rotation.y = peer.heading;
    }
  }

  private syncPatients(patients: PatientEntity[], session: GameSession, elapsed: number): void {
    const activeIds = new Set(patients.map((p) => p.id));
    for (const [id, entry] of this.patientMeshes.entries()) {
      if (!activeIds.has(id)) {
        this.dynamicRoot.remove(entry.root);
        this.patientMeshes.delete(id);
      }
    }

    for (const p of patients) {
      let entry = this.patientMeshes.get(p.id);
      if (!entry) {
        const root = new THREE.Group();
        const body = new THREE.Mesh(
          this.boxGeo,
          new THREE.MeshStandardMaterial({ color: '#f97316' })
        );
        body.scale.set(0.7, 0.35, 1.5);
        body.position.y = 0.32;

        const head = new THREE.Mesh(
          this.boxGeo,
          new THREE.MeshStandardMaterial({ color: '#fed7aa' })
        );
        head.scale.set(0.38, 0.38, 0.38);
        head.position.set(0, 0.42, 0.72);

        const ring = new THREE.Mesh(
          this.ringGeo,
          new THREE.MeshBasicMaterial({ color: '#ef4444', side: THREE.DoubleSide })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.28;

        // Vertical triage beacon pillar so indoor/street patients are easy to spot
        const beam = new THREE.Mesh(
          new THREE.CylinderGeometry(0.18, 0.18, 12, 8),
          new THREE.MeshBasicMaterial({ color: '#ef4444', transparent: true, opacity: 0.38 })
        );
        beam.position.y = 6.2;

        root.add(body, head, ring, beam);
        entry = { root, ring };
        this.patientMeshes.set(p.id, entry);
        this.dynamicRoot.add(root);
      }

      const visible =
        p.status === 'waiting' ||
        p.status === 'treated' ||
        (p.insideBuildingId !== null && session.radarRevealActiveTimer > 0);

      entry.root.visible = visible && p.status !== 'carried' && p.status !== 'onboard' && p.status !== 'admitted';
      entry.root.position.set(p.x, 0.15, p.z);

      const pulseScale = 1 + Math.sin(elapsed * 5) * 0.12;
      entry.ring.scale.set(pulseScale, pulseScale, 1);
      const ringColor =
        p.status === 'treated'
          ? '#22c55e'
          : p.severity === 'critical'
          ? '#ef4444'
          : p.severity === 'severe'
          ? '#f97316'
          : '#eab308';
      (entry.ring.material as THREE.MeshBasicMaterial).color.set(ringColor);
    }
  }

  private syncHazards(hazards: HazardEntity[], elapsed: number): void {
    const activeIds = new Set(hazards.map((h) => h.id));
    for (const [id, entry] of this.hazardMeshes.entries()) {
      if (!activeIds.has(id)) {
        this.dynamicRoot.remove(entry.root);
        this.hazardMeshes.delete(id);
      }
    }

    for (const h of hazards) {
      let entry = this.hazardMeshes.get(h.id);
      if (!entry || entry.type !== h.type) {
        if (entry) this.dynamicRoot.remove(entry.root);
        const root = new THREE.Group();
        let core: THREE.Object3D;

        if (h.isFloodZone) {
          const floodDisc = new THREE.Mesh(
            new THREE.CylinderGeometry(1, 1, 0.45, 28),
            new THREE.MeshStandardMaterial({
              color: '#0284c7',
              transparent: true,
              opacity: 0.68,
              roughness: 0.15,
            })
          );
          floodDisc.position.y = 0.32;
          core = floodDisc;
          root.add(floodDisc);
        } else if (
          h.type === 'building_fire' ||
          h.type === 'industrial_accident' ||
          h.type === 'mega_city_emergency'
        ) {
          const fireGroup = new THREE.Group();
          for (let f = 0; f < 5; f++) {
            const flame = new THREE.Mesh(
              this.coneGeo,
              new THREE.MeshBasicMaterial({ color: f % 2 === 0 ? '#f97316' : '#ef4444' })
            );
            flame.position.set((f - 2) * 1.6, 2.2, ((f * 3) % 3) - 1);
            flame.scale.set(2.2, 4.5, 2.2);
            fireGroup.add(flame);
          }
          const smoke = new THREE.Mesh(
            this.cylGeo,
            new THREE.MeshBasicMaterial({ color: '#334155', transparent: true, opacity: 0.42 })
          );
          smoke.scale.set(5, 16, 5);
          smoke.position.y = 10;
          fireGroup.add(smoke);
          core = fireGroup;
          root.add(fireGroup);
        } else if (h.type === 'gas_leakage' || h.type === 'chemical_emergency') {
          const cloud = new THREE.Mesh(
            new THREE.SphereGeometry(5.5, 16, 12),
            new THREE.MeshBasicMaterial({
              color: h.type === 'gas_leakage' ? '#fde047' : '#84cc16',
              transparent: true,
              opacity: 0.4,
            })
          );
          cloud.position.y = 2.8;
          core = cloud;
          root.add(cloud);
        } else {
          // Collapse rubble / road pileup / train derailment wreckage
          const wreckGroup = new THREE.Group();
          for (let r = 0; r < 4; r++) {
            const slab = new THREE.Mesh(
              this.boxGeo,
              new THREE.MeshStandardMaterial({
                color: h.type === 'train_accident' ? '#991b1b' : '#64748b',
                roughness: 0.85,
              })
            );
            slab.scale.set(4.5, 1.8, 2.6);
            slab.position.set((r - 1.5) * 2.5, 1.0, (r % 2) * 1.8);
            slab.rotation.set(0.15 * r, 0.5 * r, 0.1 * r);
            wreckGroup.add(slab);
          }
          core = wreckGroup;
          root.add(wreckGroup);
        }

        entry = { root, type: h.type, core };
        this.hazardMeshes.set(h.id, entry);
        this.dynamicRoot.add(root);
      }

      entry.root.visible = h.intensity > 0;
      entry.root.position.set(h.x, 0, h.z);
      const ratio = Math.max(0.15, h.intensity / h.maxIntensity);

      if (h.isFloodZone) {
        entry.core.scale.set(h.radius, 1, h.radius);
      } else {
        const flicker = 1 + Math.sin(elapsed * 11 + h.x) * 0.08;
        entry.core.scale.setScalar(ratio * flicker);
      }
    }
  }

  private syncTrafficAndTrains(session: GameSession): void {
    while (this.trafficMeshes.length < session.traffic.length) {
      const m = new THREE.Mesh(
        this.boxGeo,
        new THREE.MeshStandardMaterial({
          color: session.traffic[this.trafficMeshes.length].color,
          roughness: 0.45,
        })
      );
      m.scale.set(1.9, 1.35, 3.8);
      m.castShadow = true;
      this.trafficMeshes.push(m);
      this.dynamicRoot.add(m);
    }

    session.traffic.forEach((car, idx) => {
      const m = this.trafficMeshes[idx];
      const ox = car.axis === 'z' ? car.pullOffset * car.dir : 0;
      const oz = car.axis === 'x' ? car.pullOffset * car.dir : 0;
      m.position.set(car.x + ox, 0.72, car.z + oz);
      m.rotation.y = car.axis === 'x' ? (car.dir === 1 ? Math.PI / 2 : -Math.PI / 2) : car.dir === 1 ? 0 : Math.PI;
    });

    while (this.trainMeshes.length < session.trains.length) {
      const tg = new THREE.Group();
      for (let c = -1; c <= 1; c++) {
        const coach = new THREE.Mesh(
          this.boxGeo,
          new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4 })
        );
        coach.scale.set(3.2, 3.4, 15.5);
        coach.position.set(0, 1.9, c * 16.5);
        const maroonBand = new THREE.Mesh(
          this.boxGeo,
          new THREE.MeshStandardMaterial({ color: '#991b1b' })
        );
        maroonBand.scale.set(3.26, 0.9, 15.6);
        maroonBand.position.set(0, 1.7, c * 16.5);
        tg.add(coach, maroonBand);
      }
      this.trainMeshes.push(tg);
      this.dynamicRoot.add(tg);
    }

    session.trains.forEach((tr, idx) => {
      const tg = this.trainMeshes[idx];
      tg.position.set(tr.railX, 0.2, tr.z);
    });
  }

  private updateAtmosphere(session: GameSession, focusX: number, focusZ: number, dt: number): void {
    const h = session.timeOfDayHours;
    let skyHex = '#7dd3fc';
    let sunIntensity = 1.25;
    let ambIntensity = 0.58;

    if (h < 5.5 || h >= 20.0) {
      skyHex = '#0f172a';
      sunIntensity = 0.22;
      ambIntensity = 0.36;
    } else if (h < 7.5 || h >= 17.5) {
      skyHex = '#fb923c';
      sunIntensity = 0.85;
      ambIntensity = 0.48;
    } else if (session.weather === 'storm' || session.weather === 'rain') {
      skyHex = '#475569';
      sunIntensity = 0.62;
      ambIntensity = 0.45;
    } else if (session.weather === 'overcast') {
      skyHex = '#94a3b8';
      sunIntensity = 0.9;
      ambIntensity = 0.52;
    }

    (this.scene.background as THREE.Color).set(skyHex);
    (this.scene.fog as THREE.FogExp2).color.set(skyHex);
    this.sunLight.intensity = sunIntensity;
    this.ambientLight.intensity = ambIntensity;

    this.sunLight.position.set(focusX + 70, 130, focusZ + 50);
    this.sunLight.target.position.set(focusX, 0, focusZ);
    this.sunLight.target.updateMatrixWorld();

    // Rain follow & fall
    const isRaining = session.weather === 'rain' || session.weather === 'storm';
    this.rainPoints.visible = isRaining;
    if (isRaining) {
      this.rainPoints.position.set(focusX, 0, focusZ);
      const posAttr = this.rainPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const fallSpeed = session.weather === 'storm' ? 46 : 32;
      for (let i = 1; i < arr.length; i += 3) {
        arr[i] -= fallSpeed * dt;
        if (arr[i] < 0) arr[i] = 52;
      }
      posAttr.needsUpdate = true;
    }
  }

  public renderFrame(session: GameSession): void {
    const dt = Math.min(0.05, this.clock.getDelta());
    const elapsed = this.clock.elapsedTime;
    const pos = session.getPlayerPosition();

    this.syncStreamedChunks(session, pos.x, pos.z);
    this.syncCutawayInterior(session.rescuer.insideBuilding);
    this.syncUnits(session.units, elapsed);
    this.syncRemotePeers(session.remotePeers);
    this.syncPatients(session.patients, session, elapsed);
    this.syncHazards(session.hazards, elapsed);
    this.syncTrafficAndTrains(session);
    this.updateAtmosphere(session, pos.x, pos.z, dt);

    // Rescuer visibility
    this.rescuerGroup.visible = session.controlMode === 'on_foot';
    if (session.controlMode === 'on_foot') {
      this.rescuerGroup.position.set(session.rescuer.x, 0.2, session.rescuer.z);
      this.rescuerGroup.rotation.y = session.rescuer.heading;
      this.stretcherGroup.visible = Boolean(session.rescuer.carryingPatientId);
    }

    // Waypoint beacon
    if (session.dispatchWaypoint) {
      this.waypointBeacon.visible = true;
      this.waypointBeacon.position.set(session.dispatchWaypoint.x, 22.5, session.dispatchWaypoint.z);
    } else {
      this.waypointBeacon.visible = false;
    }

    // Camera positioning (Chase / Aerial / Cutaway Indoor / Hood)
    const shakeX = (Math.random() - 0.5) * session.quakeShakeIntensity;
    const shakeY = (Math.random() - 0.5) * session.quakeShakeIntensity;

    if (session.controlMode === 'on_foot' && session.rescuer.insideBuilding) {
      // Elevated cutaway interior camera!
      const targetPos = new THREE.Vector3(pos.x, 16 * this.cameraZoom, pos.z + 12 * this.cameraZoom);
      this.camera.position.lerp(targetPos, 0.14);
      this.camera.lookAt(pos.x, 1.0, pos.z);
    } else if (this.cameraMode === 'aerial') {
      const targetPos = new THREE.Vector3(pos.x + shakeX, 68 * this.cameraZoom, pos.z + 36 * this.cameraZoom);
      this.camera.position.lerp(targetPos, 0.12);
      this.camera.lookAt(pos.x, 0, pos.z);
    } else if (this.cameraMode === 'hood' && session.controlMode === 'driving') {
      const u = session.getActiveUnit();
      const hoodX = u.x + Math.sin(u.heading) * 1.4;
      const hoodZ = u.z + Math.cos(u.heading) * 1.4;
      this.camera.position.set(hoodX + shakeX, u.def.dimensions.height * 0.85 + shakeY, hoodZ);
      this.camera.lookAt(u.x + Math.sin(u.heading) * 28, 1.6, u.z + Math.cos(u.heading) * 28);
    } else {
      // Smooth third-person chase camera
      const distBack = (session.controlMode === 'on_foot' ? 11 : 17) * this.cameraZoom;
      const heightUp = (session.controlMode === 'on_foot' ? 7.5 : 9.5) * this.cameraZoom;
      const desired = new THREE.Vector3(
        pos.x - Math.sin(pos.heading) * distBack + shakeX,
        heightUp + shakeY,
        pos.z - Math.cos(pos.heading) * distBack
      );
      this.camera.position.lerp(desired, 0.12);
      this.camera.lookAt(
        pos.x + Math.sin(pos.heading) * 6,
        1.8,
        pos.z + Math.cos(pos.heading) * 6
      );
    }

    this.renderer.render(this.scene, this.camera);
  }

  public dispose(): void {
    window.removeEventListener('resize', this.handleResize);
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
