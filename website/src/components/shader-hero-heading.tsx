"use client";

import { useEffect, useRef } from "react";
import { cn } from "cn";

interface ShaderHeroHeadingProps {
  line1: string;
  line2: string;
  className?: string;
}

const VERTEX_SHADER = `#version 300 es
in vec2 aPosition;
out vec2 vUv;
void main() {
  vUv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uTexture;
uniform float uTime;
uniform vec2 uPointer;
uniform float uPointerInfluence;
uniform float uPointerStrength;
uniform float uWarpStrength;
uniform float uWarpScale;
uniform float uSpeed;
uniform float uRefraction;
uniform float uRipple;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float value = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 4; i++) {
    value += amp * noise(p);
    p *= 2.03;
    amp *= 0.5;
  }
  return value;
}

void main() {
  float t = uTime * uSpeed;
  vec2 uv = vec2(vUv.x, 1.0 - vUv.y);

  vec2 warpUv = uv * uWarpScale;
  float n1 = fbm(warpUv + vec2(t * 0.45, -t * 0.35));
  float n2 = fbm(warpUv + vec2(-t * 0.38, t * 0.42) + 4.2);
  vec2 ambientOffset = (vec2(n1, n2) - 0.5) * 0.018 * uWarpStrength * 12.0;

  vec2 toPointer = uv - uPointer;
  float dist = length(toPointer);
  float falloff = exp(-dist * 5.2) * uPointerInfluence;
  float ripple = sin(dist * 26.0 - uTime * 4.5) * 0.004 * uRipple * falloff;
  vec2 dir = dist > 0.0001 ? toPointer / dist : vec2(0.0);
  vec2 pointerOffset = dir * (uPointerStrength * 0.024 * falloff + ripple);

  vec2 sampleUv = clamp(uv + ambientOffset + pointerOffset, 0.001, 0.999);

  float r = texture(uTexture, clamp(sampleUv + vec2(uRefraction * 0.14, 0.0), 0.001, 0.999)).r;
  float g = texture(uTexture, sampleUv).g;
  vec4 base = texture(uTexture, sampleUv);
  float b = texture(uTexture, clamp(sampleUv - vec2(uRefraction * 0.14, 0.0), 0.001, 0.999)).b;

  float tint = smoothstep(0.0, 1.0, falloff) * 0.18;
  vec3 color = mix(vec3(r, g, b), vec3(0.0, 0.82, 0.58), tint * base.a);

  fragColor = vec4(color, base.a);
}
`;

function compileShader(
  gl: WebGL2RenderingContext,
  type: number,
  source: string
) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

export function ShaderHeroHeading({
  line1,
  line2,
  className,
}: ShaderHeroHeadingProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let isVisible = true;
    let pointerActive = false;
    const pointerTarget = { x: 0.5, y: 0.5 };
    const pointerCurrent = { x: 0.5, y: 0.5 };

    const offscreen = document.createElement("canvas");
    const offCtx = offscreen.getContext("2d");
    if (!offCtx) return;

    const gl = canvas.getContext("webgl2", {
      alpha: true,
      premultipliedAlpha: false,
      antialias: true,
    });

    const getMetrics = (width: number) => {
      if (width >= 1024) {
        return {
          size1: 72,
          size2: 64,
          lineHeight: 84,
          letterSpacing: -1.4,
          padX: 28,
          padY: 16,
        };
      }
      if (width >= 768) {
        return {
          size1: 60,
          size2: 48,
          lineHeight: 72,
          letterSpacing: -1.2,
          padX: 22,
          padY: 14,
        };
      }
      const scale = Math.max(0, Math.min(1, (width - 320) / 320));
      return {
        size1: Math.round(30 + 16 * scale),
        size2: Math.round(26 + 16 * scale),
        lineHeight: Math.round(40 + 16 * scale),
        letterSpacing: -0.6,
        padX: 16,
        padY: 12,
      };
    };

    const drawTextBitmap = (cssWidth: number, cssHeight: number, dpr: number) => {
      const m = getMetrics(window.innerWidth);
      offscreen.width = Math.max(2, Math.floor(cssWidth * dpr));
      offscreen.height = Math.max(2, Math.floor(cssHeight * dpr));
      offCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      offCtx.clearRect(0, 0, cssWidth, cssHeight);

      const fontFamily =
        getComputedStyle(canvas).fontFamily || "Urbanist, sans-serif";

      // Dashed bounding frame matching Relay's signature hero treatment
      offCtx.save();
      offCtx.strokeStyle = "#27272A";
      offCtx.lineWidth = 1.5;
      offCtx.setLineDash([5, 4]);
      offCtx.strokeRect(1.5, 1.5, cssWidth - 3, cssHeight - 3);
      offCtx.restore();

      offCtx.fillStyle = "#F4F4F5";
      offCtx.textAlign = "center";
      offCtx.textBaseline = "middle";

      const centerX = cssWidth / 2;
      const line1Y = cssHeight / 2 - m.lineHeight * 0.48;
      const line2Y = cssHeight / 2 + m.lineHeight * 0.52;

      offCtx.font = `500 ${m.size1}px ${fontFamily}`;
      if ("letterSpacing" in offCtx) {
        (offCtx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing =
          `${m.letterSpacing}px`;
      }
      offCtx.fillText(line1, centerX, line1Y);

      offCtx.font = `600 ${m.size2}px ${fontFamily}`;
      offCtx.fillText(line2, centerX, line2Y);

      return offscreen;
    };

    const computeCanvasSize = () => {
      const vw = window.innerWidth;
      const m = getMetrics(vw);
      const cssWidth = Math.min(712, Math.max(296, vw - 32));
      const cssHeight = m.lineHeight * 2 + m.padY * 2;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.style.width = `${cssWidth}px`;
      canvas.style.height = `${cssHeight}px`;
      canvas.width = Math.floor(cssWidth * dpr);
      canvas.height = Math.floor(cssHeight * dpr);
      return { cssWidth, cssHeight, dpr };
    };

    if (!gl) {
      const render2d = () => {
        const { cssWidth, cssHeight, dpr } = computeCanvasSize();
        const bmp = drawTextBitmap(cssWidth, cssHeight, dpr);
        const ctx2d = canvas.getContext("2d");
        if (ctx2d) {
          ctx2d.clearRect(0, 0, canvas.width, canvas.height);
          ctx2d.drawImage(bmp, 0, 0);
        }
      };
      void document.fonts.ready.then(render2d);
      window.addEventListener("resize", render2d);
      return () => window.removeEventListener("resize", render2d);
    }

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    if (!vs || !fs) return;

    const program = gl.createProgram();
    if (!program) return;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.useProgram(program);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW
    );

    const aPosition = gl.getAttribLocation(program, "aPosition");
    gl.enableVertexAttribArray(aPosition);
    gl.vertexAttribPointer(aPosition, 2, gl.FLOAT, false, 0, 0);

    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    const uploadBitmap = () => {
      const { cssWidth, cssHeight, dpr } = computeCanvasSize();
      const bmp = drawTextBitmap(cssWidth, cssHeight, dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bmp);
    };

    const uTexture = gl.getUniformLocation(program, "uTexture");
    const uTime = gl.getUniformLocation(program, "uTime");
    const uPointer = gl.getUniformLocation(program, "uPointer");
    const uPointerInfluence = gl.getUniformLocation(program, "uPointerInfluence");
    const uPointerStrength = gl.getUniformLocation(program, "uPointerStrength");
    const uWarpStrength = gl.getUniformLocation(program, "uWarpStrength");
    const uWarpScale = gl.getUniformLocation(program, "uWarpScale");
    const uSpeed = gl.getUniformLocation(program, "uSpeed");
    const uRefraction = gl.getUniformLocation(program, "uRefraction");
    const uRipple = gl.getUniformLocation(program, "uRipple");

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    uploadBitmap();
    void document.fonts.ready.then(uploadBitmap);

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      pointerTarget.x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      pointerTarget.y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
      pointerActive = true;
    };

    const onPointerLeave = () => {
      pointerActive = false;
    };

    const observer = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    observer.observe(canvas);

    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerleave", onPointerLeave);
    window.addEventListener("resize", uploadBitmap);

    let rafId = 0;
    const start = performance.now();

    const renderFrame = (now: number) => {
      rafId = requestAnimationFrame(renderFrame);
      if (!isVisible) return;

      const elapsed = reducedMotion.matches ? 0 : (now - start) / 1000;

      if (!pointerActive) {
        pointerTarget.x = 0.5 + 0.12 * Math.sin(0.33 * elapsed);
        pointerTarget.y = 0.5 + 0.1 * Math.cos(0.27 * elapsed);
      }

      pointerCurrent.x += (pointerTarget.x - pointerCurrent.x) * 0.08;
      pointerCurrent.y += (pointerTarget.y - pointerCurrent.y) * 0.08;

      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1i(uTexture, 0);
      gl.uniform1f(uTime, elapsed);
      gl.uniform2f(uPointer, pointerCurrent.x, pointerCurrent.y);
      gl.uniform1f(
        uPointerInfluence,
        reducedMotion.matches ? 0 : pointerActive ? 0.42 : 0.2
      );
      gl.uniform1f(uPointerStrength, reducedMotion.matches ? 0 : 0.38);
      gl.uniform1f(uWarpStrength, reducedMotion.matches ? 0 : 0.08);
      gl.uniform1f(uWarpScale, 1.7);
      gl.uniform1f(uSpeed, 0.55);
      gl.uniform1f(uRefraction, reducedMotion.matches ? 0 : 0.018);
      gl.uniform1f(uRipple, reducedMotion.matches ? 0 : 1.0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };

    rafId = requestAnimationFrame(renderFrame);

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerleave", onPointerLeave);
      window.removeEventListener("resize", uploadBitmap);
      gl.deleteTexture(texture);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, [line1, line2]);

  return (
    <canvas
      ref={canvasRef}
      role="heading"
      aria-level={1}
      aria-label={`${line1} ${line2}`}
      className={cn(
        "mx-auto block max-w-full cursor-default font-heading",
        className
      )}
    />
  );
}
