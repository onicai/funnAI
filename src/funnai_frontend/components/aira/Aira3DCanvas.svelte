<script lang="ts">
  import { createEventDispatcher, onDestroy, onMount } from "svelte";
  import { createAiraRig, type AiraRigController } from "./aira3dModel";
  import type { AiraAction, AiraMood, CameraPreset } from "../../stores/airaStore";

  export let mood: AiraMood = "idle";
  export let speaking: boolean = false;
  export let autoRotate: boolean = false;
  export let allowZoom: boolean = false;
  export let cameraPreset: CameraPreset = "hero";
  export let heightClass: string = "h-64 sm:h-80";
  export let interactiveHint: boolean = true;

  const dispatch = createEventDispatcher<{
    interact: { action: AiraAction };
    ready: void;
  }>();

  let containerEl: HTMLDivElement | null = null;
  let canvasEl: HTMLCanvasElement | null = null;
  let webglSupported = true;
  let isLoaded = false;

  let rig: AiraRigController | null = null;
  let renderer: any = null;
  let scene: any = null;
  let camera: any = null;
  let controls: any = null;
  let rafId = 0;
  let resizeObserver: ResizeObserver | null = null;
  let reducedMotion = false;

  let downX = 0;
  let downY = 0;
  let downTime = 0;
  const actionCycle: AiraAction[] = ["squawk", "flap", "roll", "dance"];
  let actionIdx = 0;

  const CAMERA_PRESETS: Record<
    CameraPreset,
    { pos: [number, number, number]; target: [number, number, number] }
  > = {
    hero: { pos: [0.32, 0.28, 4.75], target: [0, 0.08, 0] },
    closeup: { pos: [0.22, 0.55, 2.95], target: [0, 0.44, 0.12] },
    flight: { pos: [-1.95, 0.85, 3.75], target: [0, 0.04, 0] },
    side: { pos: [2.95, 0.45, 2.65], target: [0, 0.1, 0] },
  };

  let targetCamPos: [number, number, number] | null = null;
  let targetLookAt: [number, number, number] | null = null;

  $: if (cameraPreset) {
    const preset = CAMERA_PRESETS[cameraPreset];
    if (preset) {
      targetCamPos = [...preset.pos];
      targetLookAt = [...preset.target];
    }
  }

  $: if (controls) {
    controls.autoRotate = autoRotate;
    controls.enableZoom = allowZoom;
  }

  export function triggerEmote(action: AiraAction) {
    rig?.triggerAction(action);
  }

  export function captureSnapshot(): string | null {
    if (!renderer || !scene || !camera || !canvasEl) return null;
    renderer.render(scene, camera);
    try {
      return canvasEl.toDataURL("image/png");
    } catch {
      return null;
    }
  }

  function handlePointerMove(event: PointerEvent) {
    if (!containerEl || !rig) return;
    const rect = containerEl.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -(((event.clientY - rect.top) / rect.height) * 2 - 1);
    rig.setPointer(nx, ny);
  }

  function handlePointerLeave() {
    rig?.setPointer(0, 0);
  }

  function handlePointerDown(event: PointerEvent) {
    downX = event.clientX;
    downY = event.clientY;
    downTime = performance.now();
  }

  function handlePointerUp(event: PointerEvent) {
    const dist = Math.hypot(event.clientX - downX, event.clientY - downY);
    const elapsedMs = performance.now() - downTime;
    if (dist < 8 && elapsedMs < 350 && rig) {
      const nextAction = actionCycle[actionIdx % actionCycle.length];
      actionIdx += 1;
      rig.triggerAction(nextAction);
      dispatch("interact", { action: nextAction });
    }
  }

  onMount(async () => {
    if (!containerEl || !canvasEl) return;

    reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true;

    // Quick WebGL probe
    try {
      const gl =
        canvasEl.getContext("webgl2", { preserveDrawingBuffer: true, alpha: true }) ||
        canvasEl.getContext("webgl", { preserveDrawingBuffer: true, alpha: true });
      if (!gl) {
        webglSupported = false;
        return;
      }
    } catch {
      webglSupported = false;
      return;
    }

    const THREE = await import("three");
    const { OrbitControls } = await import(
      "three/examples/jsm/controls/OrbitControls.js"
    );

    if (!containerEl || !canvasEl) return;

    scene = new THREE.Scene();

    const width = Math.max(containerEl.clientWidth, 200);
    const height = Math.max(containerEl.clientHeight, 200);

    camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 50);
    const initial = CAMERA_PRESETS[cameraPreset] || CAMERA_PRESETS.hero;
    camera.position.set(...initial.pos);

    renderer = new THREE.WebGLRenderer({
      canvas: canvasEl,
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
      preserveDrawingBuffer: true,
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;

    // Studio 3-point + brand rim lighting
    const hemi = new THREE.HemisphereLight(0xf8fafc, 0x1e1b4b, 1.35);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.15);
    keyLight.position.set(2.8, 3.6, 4.2);
    scene.add(keyLight);

    const cyanRim = new THREE.DirectionalLight(0x29ccfd, 1.45);
    cyanRim.position.set(-3.5, 1.4, -2.5);
    scene.add(cyanRim);

    const purpleRim = new THREE.DirectionalLight(0x8b5cf6, 1.35);
    purpleRim.position.set(3.2, -1.6, -2.8);
    scene.add(purpleRim);

    rig = createAiraRig(THREE);
    rig.root.position.y = 0.05;
    scene.add(rig.root);

    controls = new OrbitControls(camera, canvasEl);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.enablePan = false;
    controls.enableZoom = allowZoom;
    controls.autoRotate = autoRotate;
    controls.autoRotateSpeed = 1.6;
    controls.minDistance = 2.0;
    controls.maxDistance = 6.5;
    controls.minPolarAngle = Math.PI * 0.2;
    controls.maxPolarAngle = Math.PI * 0.78;
    controls.target.set(...initial.target);
    controls.update();

    // Stop camera-preset lerp once user starts dragging manually
    controls.addEventListener("start", () => {
      targetCamPos = null;
      targetLookAt = null;
    });

    const handleResize = () => {
      if (!containerEl || !renderer || !camera) return;
      const w = Math.max(containerEl.clientWidth, 100);
      const h = Math.max(containerEl.clientHeight, 100);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };

    resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(containerEl);

    isLoaded = true;
    dispatch("ready");

    let lastTime = performance.now();
    let elapsed = 0;

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      elapsed += dt;

      if (targetCamPos && targetLookAt && camera && controls) {
        const lerpAlpha = 1 - Math.exp(-dt * 5.5);
        camera.position.lerp(
          new THREE.Vector3(targetCamPos[0], targetCamPos[1], targetCamPos[2]),
          lerpAlpha
        );
        controls.target.lerp(
          new THREE.Vector3(targetLookAt[0], targetLookAt[1], targetLookAt[2]),
          lerpAlpha
        );
        if (
          camera.position.distanceTo(
            new THREE.Vector3(targetCamPos[0], targetCamPos[1], targetCamPos[2])
          ) < 0.02
        ) {
          targetCamPos = null;
          targetLookAt = null;
        }
      }

      controls?.update();
      rig?.update(dt, elapsed, {
        mood,
        speaking,
        reducedMotion,
      });
      renderer?.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);
  });

  onDestroy(() => {
    if (rafId) cancelAnimationFrame(rafId);
    resizeObserver?.disconnect();
    controls?.dispose();
    rig?.dispose();
    renderer?.dispose();
    rig = null;
    controls = null;
    renderer = null;
    scene = null;
    camera = null;
  });
</script>

<div
  bind:this={containerEl}
  role="region"
  aria-label="Interactive 3D Aira viewport"
  class="relative w-full {heightClass} select-none touch-pan-y"
  on:pointermove={handlePointerMove}
  on:pointerleave={handlePointerLeave}
>
  {#if webglSupported}
    <canvas
      bind:this={canvasEl}
      class="block h-full w-full cursor-grab active:cursor-grabbing outline-none"
      on:pointerdown={handlePointerDown}
      on:pointerup={handlePointerUp}
      aria-label="Interactive 3D Aira parrot mascot"
    ></canvas>

    {#if !isLoaded}
      <div class="pointer-events-none absolute inset-0 flex items-center justify-center">
        <div class="h-12 w-12 rounded-full border-2 border-[#29CCFD]/30 border-t-[#29CCFD] animate-spin"></div>
      </div>
    {/if}

    {#if interactiveHint && isLoaded}
      <div class="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 flex items-center gap-1.5 rounded-full border border-white/10 bg-black/45 backdrop-blur-md px-2.5 py-1 text-[10px] font-medium text-gray-300/90 whitespace-nowrap">
        <span class="h-1.5 w-1.5 rounded-full bg-[#29CCFD] animate-pulse"></span>
        <span>Drag to spin 3D · Click Aira</span>
      </div>
    {/if}
  {:else}
    <div class="flex h-full w-full items-center justify-center p-4">
      <img
        src="/aira-parrot.png"
        alt="Aira the funnAI parrot"
        class="max-h-full max-w-full object-contain drop-shadow-[0_12px_28px_rgba(41,204,253,0.35)]"
      />
    </div>
  {/if}
</div>
