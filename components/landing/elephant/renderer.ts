import type { ElephantBody } from "./body";
import { LABEL_BOX, NOTE_CELLS, ROWS, type Sheet } from "./hide";
import { apply } from "./matrix";
import { JOINTS, LEGS, LEGS_START, LEG_JOINTS, type Vec3 } from "./rig";
import {
  floorFragment, floorVertex, hideFragment, hideVertex, shadowFragment, shadowVertex,
} from "./shaders";

export type Camera = {
  /** What it points at. */
  at: Vec3;
  /** Round to the elephant's front (+) or back (-), and up, in radians. */
  yaw: number;
  pitch: number;
  /** How many units fit down the screen at that point. */
  span: number;
  /** Slides the picture, in fractions of the screen. */
  shift: [number, number];
};

export type Look = {
  ground: Vec3;
  shade: [number, number, number, number];
  ribbon: Vec3;
  mark: Vec3;
  /** 0 to 1: how far the notes nobody asked about fade. */
  hush: number;
  /** Label visible, how much is written, how much is highlighted. */
  label: Vec3;
};

const FIELD = (24 * Math.PI) / 180;
const SHADOW_SIZE = 1536;
const SUN: Vec3 = [0.34, 0.8, 0.5];
const PAPER: Vec3 = [1, 0.94, 0.83];
const INK: Vec3 = [0.002, 0.05, 0.052];

type Matrix = Float32Array;

function times(a: Matrix, b: Matrix) {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++)
      out[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  return out;
}

function lookingFrom(eye: Vec3, at: Vec3): Matrix {
  const back = unit([eye[0] - at[0], eye[1] - at[1], eye[2] - at[2]]);
  const right = unit([back[2], 0, -back[0]]);
  const up: Vec3 = [
    back[1] * right[2] - back[2] * right[1],
    back[2] * right[0] - back[0] * right[2],
    back[0] * right[1] - back[1] * right[0],
  ];
  const dot = (a: Vec3) => -(a[0] * eye[0] + a[1] * eye[1] + a[2] * eye[2]);
  return new Float32Array([
    right[0], up[0], back[0], 0, right[1], up[1], back[1], 0, right[2], up[2], back[2], 0,
    dot(right), dot(up), dot(back), 1,
  ]);
}

function unit(v: Vec3): Vec3 {
  const length = Math.hypot(...v) || 1;
  return [v[0] / length, v[1] / length, v[2] / length];
}

function cameraEye(camera: Camera): Vec3 {
  const distance = camera.span / 2 / Math.tan(FIELD / 2);
  return [
    camera.at[0] + distance * Math.sin(camera.yaw) * Math.cos(camera.pitch),
    camera.at[1] + distance * Math.sin(camera.pitch),
    camera.at[2] + distance * Math.cos(camera.yaw) * Math.cos(camera.pitch),
  ];
}

export function cameraMatrix(camera: Camera, aspect: number): Matrix {
  const distance = camera.span / 2 / Math.tan(FIELD / 2);
  const near = Math.max(0.3, distance - 7);
  const far = distance + 14;
  const f = 1 / Math.tan(FIELD / 2);
  const lens = new Float32Array([
    f / aspect, 0, 0, 0, 0, f, 0, 0,
    -camera.shift[0] * 2, camera.shift[1] * 2, (far + near) / (near - far), -1,
    0, 0, (2 * far * near) / (near - far), 0,
  ]);
  return times(lens, lookingFrom(cameraEye(camera), camera.at));
}

/** Screen position of a point, in fractions from the top left. */
export function project(view: Matrix, p: Vec3): { x: number; y: number; depth: number } {
  const w = view[3] * p[0] + view[7] * p[1] + view[11] * p[2] + view[15];
  return {
    x: ((view[0] * p[0] + view[4] * p[1] + view[8] * p[2] + view[12]) / w + 1) / 2,
    y: (1 - (view[1] * p[0] + view[5] * p[1] + view[9] * p[2] + view[13]) / w) / 2,
    depth: w,
  };
}

export class ElephantRenderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly programs: Record<"shadow" | "hide" | "floor", Program>;
  private readonly mesh: WebGLVertexArrayObject;
  private readonly floor: WebGLVertexArrayObject;
  private readonly count: number;
  private readonly shadow: { frame: WebGLFramebuffer; depth: WebGLTexture };
  private readonly textures: Record<"sheet" | "notes" | "marks" | "label", WebGLTexture>;

  static open(canvas: HTMLCanvasElement, mesh: ArrayBuffer) {
    // Without real graphics hardware the pictures are the better page.
    const gl = canvas.getContext("webgl2", {
      alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: "high-performance",
      failIfMajorPerformanceCaveat: true,
    });
    if (!gl) return null;
    // Some browsers draw on the processor without saying so, which freezes the page.
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const drawnBy = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    if (/swiftshader|llvmpipe|softpipe|basic render/i.test(drawnBy)) return null;
    return new ElephantRenderer(gl, mesh);
  }

  private constructor(gl: WebGL2RenderingContext, mesh: ArrayBuffer) {
    this.gl = gl;
    this.programs = {
      shadow: new Program(gl, shadowVertex, shadowFragment),
      hide: new Program(gl, hideVertex, hideFragment),
      floor: new Program(gl, floorVertex, floorFragment),
    };
    const head = new Uint32Array(mesh, 0, 4);
    const [points, corners] = [head[1], head[2]];
    if (head[3] !== JOINTS.length) throw new Error("Rebake the elephant: its skeleton has changed.");
    this.count = corners;
    this.mesh = gl.createVertexArray()!;
    gl.bindVertexArray(this.mesh);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(mesh, 16, points * 20), gl.STATIC_DRAW);
    for (let i = 0; i < 4; i++) gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(0, 4, gl.SHORT, true, 20, 0);
    gl.vertexAttribPointer(1, 4, gl.BYTE, true, 20, 8);
    gl.vertexAttribIPointer(2, 4, gl.UNSIGNED_BYTE, 20, 12);
    gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, true, 20, 16);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint8Array(mesh, 16 + points * 20, corners * 2), gl.STATIC_DRAW);

    this.floor = gl.createVertexArray()!;
    gl.bindVertexArray(this.floor);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    const depth = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, depth);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHADOW_SIZE, SHADOW_SIZE);
    this.filter(gl.LINEAR, gl.LINEAR, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    const frame = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.shadow = { frame, depth };

    const blank = (format: number, pixel: number, value: number[]) => {
      const texture = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, format, 1, 1, 0, pixel, gl.UNSIGNED_BYTE, new Uint8Array(value));
      this.filter(gl.NEAREST, gl.NEAREST, gl.CLAMP_TO_EDGE);
      return texture;
    };
    this.textures = {
      sheet: blank(gl.R8, gl.RED, [0]),
      notes: blank(gl.R8UI, gl.RED_INTEGER, [0]),
      marks: blank(gl.RGBA8, gl.RGBA, [0, 0, 0, 0]),
      label: blank(gl.RGBA8, gl.RGBA, [0, 0, 0, 0]),
    };
    this.setMarks(new Uint8Array(256));
  }

  setSheet({ canvas, notes }: Sheet) {
    const { gl } = this;
    gl.bindTexture(gl.TEXTURE_2D, this.textures.sheet);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, canvas);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    this.filter(gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR, gl.REPEAT);
    this.sharpen();
    gl.bindTexture(gl.TEXTURE_2D, this.textures.notes);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8UI, NOTE_CELLS, ROWS, 0, gl.RED_INTEGER, gl.UNSIGNED_BYTE, notes);
  }

  setLabel(picture: ImageData) {
    const { gl } = this;
    gl.bindTexture(gl.TEXTURE_2D, this.textures.label);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, picture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    this.filter(gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR, gl.CLAMP_TO_EDGE);
    this.sharpen();
  }

  /** How strongly each note is highlighted, 0 to 255. Note 0 is blank hide. */
  setMarks(marks: Uint8Array) {
    const { gl } = this;
    const pixels = new Uint8Array(256 * 4);
    marks.forEach((value, i) => (pixels[i * 4] = value));
    gl.bindTexture(gl.TEXTURE_2D, this.textures.marks);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
  }

  draw(body: ElephantBody, camera: Camera, look: Look, width: number, height: number) {
    const { gl, programs, textures } = this;
    const centre = apply(body.root, [0.35, 0, 0]);
    const reach = 3.5;
    const sun = unit(SUN);
    const sunAt: Vec3 = [centre[0] + sun[0] * 8, 1.4 + sun[1] * 8, centre[2] + sun[2] * 8];
    const ortho = new Float32Array([1 / reach, 0, 0, 0, 0, 1 / reach, 0, 0, 0, 0, -2 / 15, 0, 0, 0, -1.07, 1]);
    const sunView = times(ortho, lookingFrom(sunAt, [centre[0], 1.4, centre[2]]));
    const view = cameraMatrix(camera, width / height);

    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadow.frame);
    gl.viewport(0, 0, SHADOW_SIZE, SHADOW_SIZE);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    programs.shadow.use();
    programs.shadow.frames("uSkin", body.skin);
    programs.shadow.matrix("uSunView", sunView);
    gl.bindVertexArray(this.mesh);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.5, 2);
    gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_SHORT, 0);
    gl.disable(gl.POLYGON_OFFSET_FILL);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    [this.shadow.depth, textures.sheet, textures.notes, textures.marks, textures.label].forEach((texture, unitIndex) => {
      gl.activeTexture(gl.TEXTURE0 + unitIndex);
      gl.bindTexture(gl.TEXTURE_2D, texture);
    });
    gl.activeTexture(gl.TEXTURE0 + 7);

    const hide = programs.hide.use();
    ["uShadow", "uSheet", "uSheetNotes", "uNoteMarks", "uLabel"].forEach((name, i) => hide.whole(name, i));
    hide.frames("uSkin", body.skin);
    hide.matrix("uView", view);
    hide.matrix("uSunView", sunView);
    hide.set("uSun", ...sun);
    hide.set("uEye", ...cameraEye(camera));
    hide.set("uGround", ...look.ground);
    hide.set("uPaper", ...PAPER);
    hide.set("uInk", ...INK);
    hide.set("uMark", ...look.mark);
    hide.set("uRibbon", ...look.ribbon);
    hide.set("uLid", body.lid);
    hide.set("uHush", look.hush);
    hide.set("uLetters", 1);
    hide.set("uLabelBox", ...LABEL_BOX);
    hide.set("uLabelShow", ...look.label);
    hide.set("uIsRibbon", 0);
    hide.set("uPuff", 0);
    gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_SHORT, 0);
    hide.set("uIsRibbon", 1);
    hide.set("uPuff", 0.022);
    gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_SHORT, 0);

    const floor = programs.floor.use();
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.CULL_FACE);
    gl.depthMask(false);
    floor.whole("uShadow", 0);
    floor.matrix("uView", view);
    floor.matrix("uSunView", sunView);
    floor.set("uCentre", ...centre);
    floor.set("uAlong", body.root[0], body.root[8]);
    floor.set("uShade", ...look.shade);
    floor.fours("uFeet", new Float32Array(LEGS.flatMap(({ x, z }, i) => {
      const foot = body.find(LEGS_START + i * LEG_JOINTS + 2, [x, 0, z]);
      return [foot[0], Math.max(foot[1], 0), foot[2], 0];
    })));
    gl.bindVertexArray(this.floor);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.depthMask(true);
    return view;
  }

  dispose() {
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }

  private filter(small: number, large: number, wrap: number) {
    const { gl } = this;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, small);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, large);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  }

  private sharpen() {
    const { gl } = this;
    gl.generateMipmap(gl.TEXTURE_2D);
    const slanted = gl.getExtension("EXT_texture_filter_anisotropic");
    if (slanted) gl.texParameterf(gl.TEXTURE_2D, slanted.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  }
}

class Program {
  private readonly program: WebGLProgram;
  private readonly spots = new Map<string, WebGLUniformLocation | null>();

  constructor(private readonly gl: WebGL2RenderingContext, vertex: string, fragment: string) {
    const program = gl.createProgram()!;
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const logs = gl.getAttachedShaders(program)!.map((shader) => gl.getShaderInfoLog(shader));
      throw new Error([gl.getProgramInfoLog(program), ...logs].join("\n"));
    }
    this.program = program;
  }
  use() {
    this.gl.useProgram(this.program);
    return this;
  }
  private spot(name: string) {
    if (!this.spots.has(name)) this.spots.set(name, this.gl.getUniformLocation(this.program, name));
    return this.spots.get(name)!;
  }
  set(name: string, ...v: number[]) {
    const { gl } = this;
    const spot = this.spot(name);
    if (v.length === 1) gl.uniform1f(spot, v[0]);
    else if (v.length === 2) gl.uniform2f(spot, v[0], v[1]);
    else if (v.length === 3) gl.uniform3f(spot, v[0], v[1], v[2]);
    else gl.uniform4f(spot, v[0], v[1], v[2], v[3]);
  }
  whole(name: string, value: number) {
    this.gl.uniform1i(this.spot(name), value);
  }
  matrix(name: string, value: Float32Array) {
    this.gl.uniformMatrix4fv(this.spot(name), false, value);
  }
  frames(name: string, value: Float32Array) {
    this.gl.uniform4fv(this.spot(name), value);
  }
  fours(name: string, value: Float32Array) {
    this.gl.uniform4fv(this.spot(name), value);
  }
}
