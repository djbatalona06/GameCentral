// Terrain look, with ideas taken from Terrain3D's shaders (MIT, Cory Petkovsek, Roope Palmroos
// and contributors, https://github.com/TokisanGames/Terrain3D, src/shaders/):
//
//   auto_shader.glsl      Steep ground turns to rock by itself, flat ground keeps its colour.
//   macro_variation.glsl  Two very large, soft noise patterns tint the ground so wide hills
//                         don't look like one flat colour.
//   dual_scaling.glsl     Small surface detail, finer close up and coarser far away, blended by
//                         distance, so the repeat is hard to spot at any range.
//   projection.glsl       On cliffs, that detail runs along the cliff face instead of being
//                         stretched from above.
//
// Terrain3D blends painted texture sets. Meridian's terrain has no textures (only Blender vertex
// colours, to keep the download small), so here the same maths shapes the vertex colour, and the
// textures are replaced by a tiny procedural noise. The low quality tier switches off the detail
// (dual scaling and projection), which is the costly part.
//
// It plugs into Babylon's StandardMaterial (a MaterialPluginBase), so lights and fog still work.

import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import { ShaderLanguage } from "@babylonjs/core/Materials/shaderLanguage";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import type { Material } from "@babylonjs/core/Materials/material";
import type { MaterialDefines } from "@babylonjs/core/Materials/materialDefines";
import type { UniformBuffer } from "@babylonjs/core/Materials/uniformBuffer";

export interface TerrainLook {
  /** Colour of bare rock on steep slopes. */
  rock: Color3;
  /** The two large-scale tints (white = no tint). */
  macro1: Color3;
  macro2: Color3;
  /** How quickly slopes turn to rock (Terrain3D auto_slope). 0 = never, higher = sooner. */
  autoSlope: number;
  /** Less grass higher up (Terrain3D auto_height_reduction). */
  heightReduction: number;
  /** How much the tints also reach steep faces (Terrain3D macro_variation_slope). */
  macroSlope: number;
  /** Strength of the small detail (0 = none). */
  detail: number;
}

export const DEFAULT_TERRAIN_LOOK: TerrainLook = {
  rock: new Color3(0.44, 0.41, 0.38),
  macro1: new Color3(0.9, 0.95, 0.84),
  macro2: new Color3(0.98, 0.9, 0.84),
  autoSlope: 1,
  heightReduction: 0.1,
  macroSlope: 0.333,
  detail: 0.18,
};

export class TerrainMaterialPlugin extends MaterialPluginBase {
  look: TerrainLook = { ...DEFAULT_TERRAIN_LOOK };
  private _detail = true;
  /** Metres where the near detail starts fading to the far one, and where it is fully far. */
  near = 25;
  far = 90;

  constructor(material: Material, opts: { detail: boolean }) {
    super(material, "Terrain3DLook", 200, { TERRAIN3D: false, TERRAIN3D_DETAIL: false });
    this._detail = opts.detail;
    this._enable(true);
  }

  override getClassName(): string {
    return "TerrainMaterialPlugin";
  }

  override isCompatible(shaderLanguage: ShaderLanguage): boolean {
    return shaderLanguage === ShaderLanguage.GLSL;
  }

  override prepareDefines(defines: MaterialDefines): void {
    defines["TERRAIN3D"] = true;
    defines["TERRAIN3D_DETAIL"] = this._detail;
  }

  override getUniforms() {
    return {
      ubo: [
        { name: "t3dRock", size: 3, type: "vec3" },
        { name: "t3dMacro1", size: 3, type: "vec3" },
        { name: "t3dMacro2", size: 3, type: "vec3" },
        // autoSlope, heightReduction, macroSlope, detail
        { name: "t3dParams", size: 4, type: "vec4" },
        // near, far
        { name: "t3dDist", size: 2, type: "vec2" },
      ],
      fragment: `#ifdef TERRAIN3D
uniform vec3 t3dRock;
uniform vec3 t3dMacro1;
uniform vec3 t3dMacro2;
uniform vec4 t3dParams;
uniform vec2 t3dDist;
#endif`,
    };
  }

  override bindForSubMesh(ubo: UniformBuffer): void {
    const l = this.look;
    ubo.updateColor3("t3dRock", l.rock);
    ubo.updateColor3("t3dMacro1", l.macro1);
    ubo.updateColor3("t3dMacro2", l.macro2);
    ubo.updateFloat4("t3dParams", l.autoSlope, l.heightReduction, l.macroSlope, l.detail);
    ubo.updateFloat2("t3dDist", this.near, this.far);
  }

  override getCustomCode(shaderType: string): { [pointName: string]: string } | null {
    if (shaderType !== "fragment") return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: /* glsl */ `
#ifdef TERRAIN3D
float t3dHash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
// Smooth value noise: stands in for Terrain3D's noise texture.
float t3dNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(t3dHash(i), t3dHash(i + vec2(1.0, 0.0)), u.x), mix(t3dHash(i + vec2(0.0, 1.0)), t3dHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
#endif
`,
      CUSTOM_FRAGMENT_UPDATE_DIFFUSE: /* glsl */ `
#ifdef TERRAIN3D
{
  // The mesh is drawn two-sided; always use the upward-facing normal.
  vec3 tn = normalW.y < 0.0 ? -normalW : normalW;
  vec2 wxz = vPositionW.xz;

  // auto_shader: 1 on flat ground, 0 on steep ground (less grass higher up).
  float autoBlend = clamp(t3dParams.x * 2.0 * (tn.y - 1.0) + 1.0 - t3dParams.y * 0.01 * vPositionW.y, 0.0, 1.0);
  baseColor.rgb = mix(t3dRock, baseColor.rgb, autoBlend);

  // macro_variation: two huge noise patterns, the first one turned a little.
  vec2 r = vec2(cos(0.7), sin(0.7));
  vec2 uv1 = wxz * 0.004 + 0.5;
  float n1 = t3dNoise(vec2(r.x * uv1.x - r.y * uv1.y, r.y * uv1.x + r.x * uv1.y));
  float n2 = t3dNoise(wxz * 0.0076);
  vec3 macrov = mix(t3dMacro1, vec3(1.0), n1) * mix(t3dMacro2, vec3(1.0), n2);
  baseColor.rgb *= mix(vec3(1.0), macrov, clamp(tn.y + t3dParams.z, 0.0, 1.0));

  #ifdef TERRAIN3D_DETAIL
  // projection: on faces steeper than 45°, lay the detail along the face (snapped to 45° steps).
  vec2 duv = wxz;
  if (tn.y <= 0.7071067811865475) {
    vec2 xz = floor(normalize(-tn.xz) * 1.3065629648763765 + 0.5);
    xz *= abs(xz.x) + abs(xz.y) > 1.5 ? 0.7071067811865475 : 1.0;
    xz = vec2(-xz.y, xz.x);
    duv = vec2(dot(wxz, xz), -vPositionW.y);
  }
  // dual_scaling: fine detail near the camera, a 0.3x coarser one far away.
  float farF = smoothstep(t3dDist.x, t3dDist.y, length(vPositionW - vEyePosition.xyz));
  float d = mix(t3dNoise(duv * 0.7), t3dNoise(duv * 0.21), farF);
  baseColor.rgb *= 1.0 + t3dParams.w * (d - 0.5);
  #endif
}
#endif
`,
    };
  }
}
