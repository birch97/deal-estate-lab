/* Deal Estate — graphics: what sits between three.js and the game's models. Loaded before kit.js.
   - Shader changes every material gets: soft shadows that sharpen where things touch (PCSS), haze that lies low and
     catches the sun, and a mark on glowing surfaces so only they bloom.
   - Hooks for the materials in kit.js, cosmetics.js and skylines.js: painted-in-code surface detail, baked ambient
     occlusion, leaves, water that follows a flow map, and planar reflections.
   - GPU particles, light shafts, and the final picture (bloom), with a tier that steps down on a slow phone. */
(function () {
  'use strict';
  const T = window.THREE, C = T.ShaderChunk, small = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
  const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h || w; return c; };

  // ---------- values shared by every shader: one object, passed by reference ----------
  const u = { mask: 0, haze: 0, sunk: 0, sun: new T.Color('#ffffff'), dir: new T.Vector3(.62, .2, .76).normalize() };
  const uTime = { value: 0 }, uNoise = { value: null }, uWave = { value: null };
  ['physical', 'standard', 'basic', 'points'].forEach(k => { if (T.ShaderLib[k]) T.ShaderLib[k].uniforms.gfx = { value: u }; });
  const STRUCT = '\n#ifndef GFX_S\n#define GFX_S\nstruct Gfx { float mask; float haze; float sunk; vec3 sun; vec3 dir; };\nuniform Gfx gfx;\n#endif\n';

  // haze: the old distance fog, plus a low layer near the ground, both warmed where you look toward the light
  C.fog_pars_vertex = C.fog_pars_vertex.replace('varying float vFogDepth;', 'varying float vFogDepth;\n varying vec3 vGfxW;');
  C.fog_vertex = C.fog_vertex.replace('vFogDepth = - mvPosition.z;', 'vFogDepth = - mvPosition.z;\n vGfxW = mvPosition.xyz * mat3( viewMatrix ) + cameraPosition;');
  C.fog_pars_fragment = STRUCT + C.fog_pars_fragment.replace('varying float vFogDepth;', 'varying float vFogDepth;\n varying vec3 vGfxW;');
  C.fog_fragment = `
  #ifdef USE_FOG
    float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
    fogFactor = max( fogFactor, gfx.haze * exp( - max( vGfxW.y + 3.2, 0.0 ) * 0.3 ) * smoothstep( 24.0, 62.0, vFogDepth ) );
    vec3 gfxV = normalize( vGfxW - cameraPosition );
    float gfxS = gfx.sunk * pow( max( dot( gfxV, gfx.dir ), 0.0 ), 5.0 );
    gl_FragColor.rgb = mix( gl_FragColor.rgb, mix( fogColor, gfx.sun, gfxS ), clamp( fogFactor + gfxS * .35 * smoothstep( 22.0, 80.0, vFogDepth ), 0.0, 1.0 ) );
  #endif`;

  // glow mark: opaque glowing surfaces write how much they glow into alpha; the last step blooms only those.
  // mask is 0 except while the table is drawn, so pictures and the Locker keep a normal alpha.
  C.opaque_fragment += `
  #ifdef OPAQUE
  { float gfxG = 0.0;
    #if defined( STANDARD )
      gfxG = smoothstep( .12, 1.0, max( max( totalEmissiveRadiance.r, totalEmissiveRadiance.g ), totalEmissiveRadiance.b ) );
    #elif defined( GFX_SKY )
      gfxG = .55 * smoothstep( .72, 1.0, dot( outgoingLight, vec3( .3, .59, .11 ) ) );
    #elif defined( GFX_BASIC )
      gfxG = .8 * smoothstep( .1, .8, max( max( outgoingLight.r, outgoingLight.g ), outgoingLight.b ) );
    #endif
    gl_FragColor.a = 1.0 - gfx.mask * gfxG; }
  #endif`;
  T.ShaderLib.basic.fragmentShader = '#define GFX_BASIC\n' + T.ShaderLib.basic.fragmentShader;

  // ---------- PCSS: look for what blocks the light, then blur by how far away it is ----------
  // About as many texture reads as the PCFSoft filter it replaces.
  const s0 = C.shadowmap_pars_fragment, a = s0.indexOf('float getShadow('), b = s0.indexOf('vec2 cubeToUV(');
  if (a > 0 && b > a) C.shadowmap_pars_fragment = s0.slice(0, a) + `
    #define PCSS_B ${small ? 6 : 10}
    #define PCSS_N ${small ? 11 : 20}
    vec2 gfxDisc( int i, float n, float phi ) { float r = sqrt( ( float( i ) + .5 ) / n ), t = float( i ) * 2.399963 + phi; return r * vec2( cos( t ), sin( t ) ); }
    float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
      vec3 sc = shadowCoord.xyz / shadowCoord.w;
      // the slope of the surface in the shadow map, so a wide blur never shades the surface itself
      vec3 dx = dFdx( sc ), dy = dFdy( sc ); float det = dx.x * dy.y - dx.y * dy.x;
      vec2 sl = abs( det ) > 1e-14 ? vec2( dy.y * dx.z - dx.y * dy.z, dx.x * dy.z - dy.x * dx.z ) / det : vec2( 0.0 ); sl = clamp( sl, -1.6, 1.6 );
      if ( sc.x < 0.0 || sc.x > 1.0 || sc.y < 0.0 || sc.y > 1.0 || sc.z > 1.0 ) return 1.0;
      float z = sc.z + shadowBias, phi = 6.2831853 * fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) );
      float sum = 0.0, n = 0.0;
      for ( int i = 0; i < PCSS_B; i ++ ) { vec2 o = gfxDisc( i, float( PCSS_B ), phi ) * .02; float d = unpackRGBAToDepth( texture2D( shadowMap, sc.xy + o ) ); if ( d < z + dot( o, sl ) ) { sum += d; n += 1.0; } }
      if ( n < .5 ) return 1.0;
      float w = clamp( ( z - sum / n ) * .42, 1.1 / shadowMapSize.x, .024 ), lit = 0.0;
      for ( int i = 0; i < PCSS_N; i ++ ) { vec2 o = gfxDisc( i, float( PCSS_N ), phi ) * w; lit += step( z + dot( o, sl ), unpackRGBAToDepth( texture2D( shadowMap, sc.xy + o ) ) ); }
      return lit / float( PCSS_N );
    }
  ` + s0.slice(b);

  // ---------- noise painted once: R = soft clouds, G = streaks along x (wood, brushed metal), B = fine grain ----------
  function lattice(n, seed) { const L = new Float32Array(n * n); let s = seed; for (let i = 0; i < n * n; i++) { s = (s * 16807) % 2147483647; L[i] = s / 2147483647; } return L; }
  const vn = (L, n, x, y) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy), q = (i, j) => L[((j % n) + n) % n * n + ((i % n) + n) % n]; return (q(xi, yi) * (1 - ux) + q(xi + 1, yi) * ux) * (1 - uy) + (q(xi, yi + 1) * (1 - ux) + q(xi + 1, yi + 1) * ux) * uy; };
  function paint(S, f) { const c = cv(S), g = c.getContext('2d'), im = g.createImageData(S, S), d = im.data; for (let y = 0, k = 0; y < S; y++) for (let x = 0; x < S; x++, k += 4) { const q = f(x / S, y / S, x, y); d[k] = q[0] * 255; d[k + 1] = q[1] * 255; d[k + 2] = q[2] * 255; d[k + 3] = 255; } g.putImageData(im, 0, 0); return c; }
  function texOf(c, rep) { const t = new T.CanvasTexture(c); if (rep) t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; t.userData = { kit: 1 }; return t; }
  function noiseTex() {
    if (uNoise.value) return uNoise.value; const A = lattice(8, 11), B = lattice(16, 23), D = lattice(32, 37), E = lattice(64, 51), F = lattice(128, 77);
    const c = paint(256, (x, y) => { const f = vn(A, 8, x * 8, y * 8) * .5 + vn(B, 16, x * 16, y * 16) * .27 + vn(D, 32, x * 32, y * 32) * .15 + vn(E, 64, x * 64, y * 64) * .08, w = vn(A, 8, x * 8 + 3, y * 8) * .5; return [f, vn(B, 16, x * 2 + 5, y * 16 + w) * .45 + vn(E, 64, x * 4, y * 64 + w * 3) * .35 + vn(F, 128, x * 8, y * 128) * .2, vn(F, 128, x * 128, y * 128) * .6 + vn(E, 64, x * 64, y * 64) * .4]; });
    return (uNoise.value = texOf(c, 1));
  }
  // waves as a normal map (R, G) with their height in B
  function waveTex() {
    if (uWave.value) return uWave.value; const S = 256, TAU = Math.PI * 2, H = new Float32Array(S * S), W = [[1, 2, .9], [3, 1, .7], [-2, 3, .6], [4, -3, .4], [5, 4, .3], [-6, 3, .24], [7, 6, .16], [-9, 5, .12], [11, -8, .08]], A = lattice(8, 5);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const n = vn(A, 8, x / S * 8, y / S * 8) * 3; let h = 0; W.forEach((w, i) => { const q = .5 + .5 * Math.sin((w[0] * x / S + w[1] * y / S) * TAU + n * .7 + i * 1.7); h += q * q * (1.5 - .5 * q) * w[2]; }); H[y * S + x] = h / 2.4; }
    const at = (x, y) => H[((y + S) % S) * S + (x + S) % S];
    return (uWave.value = texOf(paint(S, (_, __, x, y) => { const dx = (at(x + 1, y) - at(x - 1, y)) * 14, dy = (at(x, y + 1) - at(x, y - 1)) * 14, l = 1 / Math.hypot(dx, dy, 1); return [.5 - dx * l * .5, .5 - dy * l * .5, Math.min(1, at(x, y))]; }), 1));
  }

  // ---------- material hooks ----------
  const VARY = 'varying vec3 vGfxO; varying vec3 vGfxN; varying vec2 vGfxA;';
  const vert = (s, extra) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 gfxA;\nuniform float gfxT;\n' + VARY).replace('#include <begin_vertex>', '#include <begin_vertex>\nvGfxO = position; vGfxN = normal; vGfxA = gfxA;' + (extra || '')); s.uniforms.gfxT = uTime; };
  // bend a normal by a height that only exists in the shader
  const BUMP = `
    vec3 gfxBump( vec3 N, float h, float fd ) { vec3 px = dFdx( - vViewPosition ), py = dFdy( - vViewPosition ), r1 = cross( py, N ), r2 = cross( N, px ); float dt = dot( px, r1 ) * fd;
      vec3 g = sign( dt ) * ( dFdx( h ) * r1 + dFdy( h ) * r2 ); return normalize( abs( dt ) * N - g ); }`;
  // k = kind of surface: [how it reads the noise, color change, bump, roughness change]. n is .5 on average.
  const KINDS = {
    clay: 'n = tri( q * .9 ).r * .6 + tri( q * 4.0 ).b * .4; dc = .10; db = .0016; dr = .22;',
    cloth: 'n = tri( q * 5.0 ).b * .75 + tri( q * 1.2 ).r * .25; dc = .22; db = .006; dr = .10;',
    wood: 'n = grain( q * vec3( 1.1 ) ); dc = .55; db = .005; dr = .30;',
    rock: 'n = tri( q * .8 ).r * .55 + tri( q * 3.2 ).r * .3 + tri( q * 7.0 ).b * .15; dc = .42; db = .016; dr = .10;',
    metal: 'n = grain( q * vec3( 2.2 ) ); dc = .05; db = .0; dr = .35;',
    none: 'n = .5;',
  };
  /** The standard hook for a kit material: surface detail, baked occlusion and (rim) the edge light. */
  function surface(kind, rim) {
    const f = s => {
      vert(s); s.uniforms.gfxNoise = uNoise; noiseTex();
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D gfxNoise;\n' + VARY + BUMP + `
        vec3 gW; vec3 tri( vec3 p ) { return texture2D( gfxNoise, p.zy ).rgb * gW.x + texture2D( gfxNoise, p.xz ).rgb * gW.y + texture2D( gfxNoise, p.xy ).rgb * gW.z; }
        float grain( vec3 p ) { return texture2D( gfxNoise, p.yz * vec2( .5, 1.6 ) ).g * gW.x + texture2D( gfxNoise, p.xz * vec2( .5, 1.6 ) ).g * gW.y + texture2D( gfxNoise, p.yx * vec2( .5, 1.6 ) ).g * gW.z; }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
        float n = .5, dc = 0.0, db = 0.0, dr = 0.0;
        if ( vGfxA.y > 0.0 ) { gW = pow( abs( normalize( vGfxN ) ), vec3( 3.0 ) ); gW /= gW.x + gW.y + gW.z; vec3 q = vGfxO * vGfxA.y; ${KINDS[kind] || KINDS.none} diffuseColor.rgb *= 1.0 + ( n - .5 ) * 2.0 * dc; }`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp( roughnessFactor + ( n - .5 ) * 2.0 * dr * ( roughnessFactor + .15 ), .02, 1.0 );')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif ( db > 0.0 ) normal = gfxBump( normal, n * db / vGfxA.y, faceDirection );')
        .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        { float ao = 1.0 - vGfxA.x; reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= ao * ao; reflectedLight.directDiffuse *= mix( 1.0, ao, .55 ); reflectedLight.directSpecular *= ao;
          #ifdef USE_CLEARCOAT
            clearcoatSpecularIndirect *= ao; clearcoatSpecularDirect *= ao;
          #endif
        }`);
      if (rim) s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>
        { float rimF = pow( 1.0 - clamp( dot( normalize( vViewPosition ), normal ), 0.0, 1.0 ), 2.8 ); gl_FragColor.rgb += ( diffuseColor.rgb * 0.75 + vec3( .10, .13, .18 ) ) * rimF * 0.6 * ( 1.0 - vGfxA.x ); }`);
    };
    f.key = 'gs' + kind + (rim ? 1 : 0); return f;
  }
  /** Leaves on flat cards: shaded like the round crown they make up, a little light coming through, moved by wind. */
  function leaves() {
    const f = s => {
      vert(s, `\n{ vec4 wp = vec4( position, 1.0 );\n#ifdef USE_INSTANCING\n wp = instanceMatrix * wp;\n#endif\n float w = sin( gfxT * 1.3 + wp.x * .5 + wp.z * .4 ) + .5 * sin( gfxT * 3.1 + wp.x * 1.7 + position.y * 2.0 ); transformed.xz += vec2( .035, .025 ) * w * smoothstep( .3, 3.0, position.y ); }`);
      s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal;')
        .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= 1.25; reflectedLight.directDiffuse += diffuseColor.rgb * .10;');
    };
    f.key = 'gleaf'; return f;
  }
  // a mirror's picture, laid over a surface where it lies on the screen. strength: head on .. at a glancing angle
  const mirU = m => ({ gfxMirT: m.uT, gfxMirM: m.uM, gfxMirOn: m.uOn });
  const MIRPARS = 'uniform sampler2D gfxMirT; uniform mat4 gfxMirM; uniform float gfxMirOn;\n';
  const mirMix = (o, wob) => `
    { vec4 mc = gfxMirM * vec4( vGfxP, 1.0 ); vec2 muv = mc.xy / mc.w${wob ? ' + ' + wob : ''}; float fr = pow( 1.0 - clamp( dot( normalize( vViewPosition ), normal ), 0.0, 1.0 ), 2.0 );
      if ( gfxMirOn > 0.0 ) { vec3 rf = texture2D( gfxMirT, muv, ${(o.blur || 0).toFixed(1)} ).rgb; gl_FragColor.rgb = mix( gl_FragColor.rgb, rf, gfxMirOn * mix( ${(+o.k * .45).toFixed(3)}, ${(+o.k).toFixed(3)}, fr )${o.mask || ''} ); } }`;
  /** Ground and table tops: fine detail over a painted picture. o: { bump, tone, scale, mirror, k, blur, edge } */
  function ground(o) {
    o = o || {}; const f = s => {
      noiseTex(); s.uniforms.gfxNoise = uNoise; if (o.mirror) Object.assign(s.uniforms, mirU(o.mirror));
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGfxP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGfxP = ( modelMatrix * vec4( position, 1.0 ) ).xyz;');
      const S = (o.scale || .22).toFixed(3); let F = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D gfxNoise; varying vec3 vGfxP;\n' + (o.mirror ? MIRPARS : '') + BUMP)
        .replace('#include <map_fragment>', `#include <map_fragment>\nfloat gn = texture2D( gfxNoise, vGfxP.xz * ${S} ).r * .5 + texture2D( gfxNoise, vGfxP.zx * ${S} * 5.3 ).${o.fine || 'b'} * .5; diffuseColor.rgb *= 1.0 + ( gn - .5 ) * ${(o.tone == null ? .5 : o.tone).toFixed(3)};` + (o.edge ? `\nfloat gr = length( vGfxP.xz ); float gEdge = smoothstep( 7.9, 9.3, gr ); diffuseColor.rgb *= 1.0 - .5 * gEdge * gEdge;` : ''))
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\nnormal = gfxBump( normal, gn * ${(o.bump == null ? .05 : o.bump).toFixed(4)}, 1.0 );`);
      if (o.mirror) F = F.replace('#include <fog_fragment>', mirMix(o, '( normal.xy - ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xy ) * .05') + '\n#include <fog_fragment>');
      s.fragmentShader = F;
    };
    f.key = 'gg' + JSON.stringify([o.bump, o.tone, o.scale, o.k, o.blur, o.edge, o.fine, o.mask, !!o.mirror]); return f;
  }
  /** Water. Its ripples and foam are carried along a flow map: two copies slide with the current and fade into each other.
      o: { flow: texture (RG = direction, B = how close to something it breaks on), span, scale, speed, wave, paint: 1 = keep the painted picture and only bend it, mirror, k } */
  function water(o) {
    const f = s => {
      waveTex(); s.uniforms.gfxT = uTime; s.uniforms.gfxWave = uWave; s.uniforms.gfxFlow = { value: o.flow }; if (o.mirror) Object.assign(s.uniforms, mirU(o.mirror));
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGfxP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGfxP = ( modelMatrix * vec4( position, 1.0 ) ).xyz;');
      const flow = `
        vec4 fm = texture2D( gfxFlow, vGfxP.xz / ${o.span.toFixed(1)} + .5 ); vec2 fl = ( fm.rg * 2.0 - 1.0 ) * ${(o.speed || .5).toFixed(2)}; vec2 wq = vGfxP.xz * ${(o.scale || .12).toFixed(3)};
        float p0 = fract( gfxT * .22 ), p1 = fract( p0 + .5 ), pw = abs( 1.0 - 2.0 * p0 );
        vec3 wa = mix( texture2D( gfxWave, wq - fl * p0 ).rgb, texture2D( gfxWave, wq + .37 - fl * p1 ).rgb, pw ), wb = texture2D( gfxWave, wq * 2.7 - fl * 1.7 * p1 + gfxT * .012 ).rgb;
        vec2 wn = ( wa.rg - .5 ) * 2.0 + ( wb.rg - .5 ) * 1.1; float wh = wa.b * .65 + wb.b * .35;`;
      let F = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float gfxT; uniform sampler2D gfxWave, gfxFlow; varying vec3 vGfxP;\n' + (o.mirror ? MIRPARS : ''))
        .replace('#include <map_fragment>', flow + (o.paint ? `
        #ifdef USE_MAP
          diffuseColor *= texture2D( map, vMapUv + wn * ${(o.bend || .006).toFixed(4)} );
        #endif
        diffuseColor.rgb *= .9 + wh * .3; diffuseColor.rgb += vec3( .10, .13, .13 ) * smoothstep( .62, 1.0, wh ) * ${(o.crest == null ? 1 : o.crest).toFixed(2)};` : `
        diffuseColor.rgb *= .62 + wh * .75;`) + `
        float foam = smoothstep( .0, .3, fm.b * 1.15 + wh * .75 + .07 * sin( gfxT * .9 + fm.b * 14.0 ) - 1.05 ) * ( .45 + .55 * wh ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .93, .98, 1.0 ), foam * ${(o.foam == null ? .9 : o.foam).toFixed(2)} );`)
        .replace('#include <normal_fragment_maps>', `normal = normalize( ( viewMatrix * vec4( wn.x * ${(o.wave || .3).toFixed(3)}, 1.0, wn.y * ${(o.wave || .3).toFixed(3)}, 0.0 ) ).xyz );`);
      if (o.paint) F = F.replace('#include <emissivemap_fragment>', '#ifdef USE_EMISSIVEMAP\n totalEmissiveRadiance *= texture2D( emissiveMap, vEmissiveMapUv + wn * .006 ).rgb;\n#endif');
      if (o.mirror) F = F.replace('#include <fog_fragment>', mirMix({ k: o.k, blur: o.blur, mask: ' * ( 1.0 - foam )' }, 'wn * vec2( .03, .05 )') + '\n#include <fog_fragment>');
      s.fragmentShader = F;
    };
    f.flow = o.flow; f.key = 'gw' + JSON.stringify([o.span, o.scale, o.speed, o.wave, o.paint, o.bend, o.foam, o.crest, o.k, o.blur, !!o.mirror]); return f;
  }
  /** Paint a flow map: fn(x, z) gives [dx, dz, foam 0..1] in world units across span. */
  function flowMap(span, fn, S) {
    S = S || 128; const c = paint(S, (x, y) => { const q = fn((x - .5) * span, (y - .5) * span), l = Math.max(1, Math.hypot(q[0], q[1])); return [q[0] / l * .5 + .5, q[1] / l * .5 + .5, Math.max(0, Math.min(1, q[2] || 0))]; });
    const t = texOf(c); t.flipY = false; t.userData = {}; return t;
  }
  const hook = (m, f) => { if (f.flow) m.gfxFlow = f.flow; m.onBeforeCompile = f; m.customProgramCacheKey = () => f.key; return m; };

  // ---------- ambient occlusion, baked into a model once when it is built ----------
  // The model is dropped into a coarse grid of filled cells; each point then looks outward and counts how much is in the way.
  /** Bakes corners and contact shade into a group. ref = the size (in its own units) that surface detail is scaled to. */
  function occlude(root, ref, floorY) {
    root.updateMatrixWorld(true); const inv = new T.Matrix4().copy(root.matrixWorld).invert(), M = new T.Matrix4(), v = new T.Vector3(), L = [], lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    root.traverse(o => { if (!o.isMesh || !o.geometry.attributes.normal || o.isInstancedMesh) return; const m = o.material; if (Array.isArray(m)) return; const P = o.geometry.attributes.position, W = new Float32Array(P.count * 3); M.multiplyMatrices(inv, o.matrixWorld);
      for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(M); W[i * 3] = v.x; W[i * 3 + 1] = v.y; W[i * 3 + 2] = v.z; if (!m.transparent) for (let k = 0; k < 3; k++) { const q = W[i * 3 + k]; if (q < lo[k]) lo[k] = q; if (q > hi[k]) hi[k] = q; } }
      L.push({ o, W, M: M.clone(), solid: !m.transparent && !m.alphaTest }); });
    if (!L.length || hi[0] < lo[0]) return root;
    const size = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) || 1, N = 26, cs = size / N, dim = [0, 1, 2].map(k => Math.max(1, Math.ceil((hi[k] - lo[k]) / cs)) + 2), G = new Uint8Array(dim[0] * dim[1] * dim[2]);
    const cell = (x, y, z) => { const i = Math.floor((x - lo[0]) / cs) + 1, j = Math.floor((y - lo[1]) / cs) + 1, k = Math.floor((z - lo[2]) / cs) + 1; return i < 0 || j < 0 || k < 0 || i >= dim[0] || j >= dim[1] || k >= dim[2] ? -1 : (k * dim[1] + j) * dim[0] + i; };
    L.forEach(({ o, W, solid }) => { if (!solid) return; const I = o.geometry.index, n = I ? I.count : W.length / 3;
      for (let t = 0; t + 2 < n; t += 3) { const a = (I ? I.getX(t) : t) * 3, b = (I ? I.getX(t + 1) : t + 1) * 3, c = (I ? I.getX(t + 2) : t + 2) * 3;
        const e = Math.max(Math.abs(W[a] - W[b]) + Math.abs(W[a + 1] - W[b + 1]) + Math.abs(W[a + 2] - W[b + 2]), Math.abs(W[a] - W[c]) + Math.abs(W[a + 1] - W[c + 1]) + Math.abs(W[a + 2] - W[c + 2])), q = Math.min(24, Math.max(1, Math.ceil(e / cs)));
        for (let i = 0; i <= q; i++) for (let j = 0; j <= q - i; j++) { const s = i / q, r = j / q, w = 1 - s - r, k = cell(W[a] * w + W[b] * s + W[c] * r, W[a + 1] * w + W[b + 1] * s + W[c + 1] * r, W[a + 2] * w + W[b + 2] * s + W[c + 2] * r); if (k >= 0) G[k] = 1; } } });
    const n3 = new T.Matrix3(), nn = new T.Vector3(), t1 = new T.Vector3(), t2 = new T.Vector3(), fy = floorY == null ? lo[1] : floorY, sc = 1 / (ref || size);
    const R = [[1, 0, 0], [.62, .78, 0], [.62, -.78, 0], [.62, 0, .78], [.62, 0, -.78]], D = [2, 3.4, 5.2], WT = [.5, .32, .18];
    L.forEach(({ o, W, M, solid }) => { const Q = o.geometry.attributes.normal, A = new Float32Array(Q.count * 2); n3.getNormalMatrix(M);
      for (let i = 0; i < Q.count; i++) { A[i * 2 + 1] = sc; if (!solid) continue; nn.fromBufferAttribute(Q, i).applyMatrix3(n3).normalize(); t1.set(nn.y, nn.z, -nn.x).cross(nn).normalize(); t2.crossVectors(nn, t1); let s = 0; const x = W[i * 3], y = W[i * 3 + 1], z = W[i * 3 + 2];
        for (let r = 0; r < 5; r++) { const q = R[r], dx = nn.x * q[0] + t1.x * q[1] + t2.x * q[2], dy = nn.y * q[0] + t1.y * q[1] + t2.y * q[2], dz = nn.z * q[0] + t1.z * q[1] + t2.z * q[2]; for (let d = 0; d < 3; d++) { const l = D[d] * cs, yy = y + dy * l, k = cell(x + dx * l, yy, z + dz * l); if (yy < fy - cs * .5 || (k >= 0 && G[k])) { s += WT[d]; break; } } }
        A[i * 2] = Math.min(.82, s / 5 * 1.5); }
      o.geometry.setAttribute('gfxA', new T.BufferAttribute(A, 2)); });
    return root;
  }
  // one soft dark disc: the contact shade under anything that stands on the ground
  let blobT = null; const blobTex = () => blobT || (blobT = (() => { const c = cv(64), g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(0,0,0,1)'); q.addColorStop(.45, 'rgba(0,0,0,.62)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); return texOf(c); })());
  let blobM = null; const blobMat = () => blobM || (blobM = Object.assign(new T.MeshBasicMaterial({ map: blobTex(), transparent: true, opacity: .5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), { userData: { kit: 1 } }));

  // ---------- particles: all the movement is in the shader, so a thousand of them cost the phone's processor nothing ----------
  /** o: { n, place(r) -> [x, z], y0, h (height of the column), v (units a second, down is negative), sway, size, tex, cols, op, add, twinkle, near: [fade out from, to], grow, seed } */
  function points(parent, o) {
    const n = o.n, P = new Float32Array(n * 3), S = new Float32Array(n * 4), K = new Float32Array(n * 3), c = new T.Color(); let s = (o.seed || 17) * 7919; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; r(); r();
    for (let i = 0; i < n; i++) { const q = o.place(r); P.set([q[0], 0, q[1]], i * 3); S.set([r(), .6 + r() * .8, r(), Math.pow(r(), 2)], i * 4); c.set(o.cols[i % o.cols.length]); K.set([c.r, c.g, c.b], i * 3); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('seed', new T.BufferAttribute(S, 4)); g.setAttribute('tint', new T.BufferAttribute(K, 3)); const nr = o.near || [3, 8];
    const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: o.add ? T.AdditiveBlending : T.NormalBlending, uniforms: { gfxT: uTime, map: { value: o.tex }, uH: uView, uA: { value: new T.Vector4(o.y0, o.h, o.v || 0, o.sway || 0) }, uB: { value: new T.Vector4(o.size, o.op == null ? 1 : o.op, o.twinkle || 0, o.grow || 0) } },
      vertexShader: `attribute vec4 seed; attribute vec3 tint; uniform float gfxT, uH; uniform vec4 uA, uB; varying vec4 vC; varying vec2 vG;
        void main() { float u = fract( seed.x + gfxT * uA.z * seed.y / uA.y ); vec3 p = position; p.y = uA.x + u * uA.y;
          p.x += sin( gfxT * .6 + seed.z * 30.0 ) * uA.w; p.z += cos( gfxT * .5 + seed.z * 50.0 ) * uA.w; vec4 mv = viewMatrix * modelMatrix * vec4( p, 1.0 );
          float life = uA.z < 0.0 ? 1.0 - u : u; gl_Position = projectionMatrix * mv; gl_PointSize = min( 420.0, uB.x * ( .7 + .9 * seed.w ) * ( 1.0 + uB.w * life ) * uH * projectionMatrix[1][1] * .5 / - mv.z );
          float al = uB.y * smoothstep( 0.0, .08, u ) * smoothstep( 1.0, .85, u ) * smoothstep( ${nr[0].toFixed(1)}, ${nr[1].toFixed(1)}, - mv.z ); if ( uB.w > 0.0 ) al *= 1.0 - life; al *= 1.0 - uB.z * ( .5 + .5 * sin( gfxT * ( 1.5 + seed.y * 2.0 ) + seed.z * 40.0 ) ); vC = vec4( tint, al ); vG = vec2( p.y + 3.2, uB.x * ( .7 + .9 * seed.w ) * viewMatrix[1][1] ); }`,
      fragmentShader: 'uniform sampler2D map; varying vec4 vC; varying vec2 vG; void main() { vec4 t = texture2D( map, gl_PointCoord );' + (o.size > 2 ? ' t.a *= smoothstep( .1, 1.6, vG.x + ( .5 - gl_PointCoord.y ) * vG.y );' : '') + ' gl_FragColor = vec4( vC.rgb * t.rgb, vC.a * t.a ); if ( gl_FragColor.a < .004 ) discard;\n#include <colorspace_fragment>\n}' });
    const p = new T.Points(g, m); p.frustumCulled = false; p.renderOrder = o.order || 5; parent.add(p); return p;
  }
  const uView = { value: 1000 };
  let puffT = null; const puffTex = () => puffT || (puffT = (() => { const A = lattice(8, 91), B = lattice(16, 17), c = cv(128), g = c.getContext('2d'), im = g.createImageData(128, 128), d = im.data; for (let y = 0, k = 0; y < 128; y++) for (let x = 0; x < 128; x++, k += 4) { const e = Math.max(0, 1 - Math.hypot(x - 64, y - 64) / 63), n = vn(A, 8, x / 24, y / 24) * .65 + vn(B, 16, x / 10, y / 10) * .35; d[k] = d[k + 1] = d[k + 2] = 255; d[k + 3] = 255 * Math.min(1, e * e * (3 - 2 * e) * (.35 + n)); } g.putImageData(im, 0, 0); return texOf(c); })());

  // ---------- light shafts: hollow cones that glow softly, thin at the edges, with the haze drifting through them ----------
  let shaftMs = new Map();
  function shaftMat(color, k, fadeTop) {
    const key = [color, k, fadeTop].join(); if (shaftMs.has(key)) return shaftMs.get(key); noiseTex();
    const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { gfxT: uTime, gfxNoise: uNoise, uC: { value: new T.Color(color) }, uK: { value: k } },
      vertexShader: `varying vec2 vU; varying vec3 vN, vV, vW; void main() { mat4 M = modelMatrix;\n#ifdef USE_INSTANCING\n M = M * instanceMatrix;\n#endif\n vec4 w = M * vec4( position, 1.0 ), mv = viewMatrix * w; vU = uv; vW = w.xyz; vN = normalize( mat3( viewMatrix ) * mat3( M ) * normal ); vV = - mv.xyz; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform float gfxT, uK; uniform vec3 uC; uniform sampler2D gfxNoise; varying vec2 vU; varying vec3 vN, vV, vW; void main() { float f = abs( dot( normalize( vN ), normalize( vV ) ) ); f *= f;
        float h = texture2D( gfxNoise, vec2( vW.x + vW.z, vW.y ) * .035 + vec2( gfxT * .012, - gfxT * .006 ) ).r; float a = uK * f * smoothstep( 0.0, .35, vU.y ) * ${fadeTop ? 'smoothstep( 1.0, .6, vU.y ) * ( 1.0 - smoothstep( .35, .72, abs( normalize( vW - cameraPosition ).y ) ) )' : '( .35 + .65 * vU.y )'} * smoothstep( .15, .85, h ) * smoothstep( 9.0, 18.0, length( vV ) );
        gl_FragColor = vec4( uC, a );\n#include <colorspace_fragment>\n}` });
    m.userData.kit = 1; shaftMs.set(key, m); return m;
  }
  const uTimeSet = t => { uTime.value = t; };

  // ---------- planar reflections ----------
  class Mirror {
    constructor(y, div) { this.y = y; this.div = div; this.rt = null; this.cam = new T.PerspectiveCamera(); this.uT = { value: null }; this.uM = { value: new T.Matrix4() }; this.uOn = { value: 0 }; }
    size(w, h) { w = Math.max(8, w / this.div | 0); h = Math.max(8, h / this.div | 0); if (this.rt && this.rt.width === w && this.rt.height === h) return; if (this.rt) this.rt.dispose(); this.rt = target(w, h, 0, 1); this.uT.value = this.rt.texture; }
    free() { if (this.rt) this.rt.dispose(); this.rt = null; this.uT.value = null; this.uOn.value = 0; }
    draw(R, scene, cam, hide) {
      const c = this.cam, y = this.y; if (cam.position.y < y + .2) return false;
      const e = cam.matrixWorld.elements, p = cam.position, f = new T.Vector3(-e[8], -e[9], -e[10]), up = new T.Vector3(e[4], e[5], e[6]);
      c.position.set(p.x, 2 * y - p.y, p.z); c.up.set(up.x, -up.y, up.z); c.lookAt(p.x + f.x, 2 * y - p.y - f.y, p.z + f.z); c.near = cam.near; c.far = cam.far; c.updateMatrixWorld(); c.projectionMatrix.copy(cam.projectionMatrix); c.matrixWorldInverse.copy(c.matrixWorld).invert();
      // lookAt can't mirror left and right, so the picture comes out flipped across x; the lookup matrix is built from the same camera, so it lines up
      this.uM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
      // cut away everything below the mirror (oblique near plane, Lengyel)
      const n = new T.Vector3(0, 1, 0).transformDirection(c.matrixWorldInverse), q0 = new T.Vector3(0, y + .03, 0).applyMatrix4(c.matrixWorldInverse), pl = new T.Vector4(n.x, n.y, n.z, -n.dot(q0)), E = c.projectionMatrix.elements;
      const q = new T.Vector4((Math.sign(pl.x) + E[8]) / E[0], (Math.sign(pl.y) + E[9]) / E[5], -1, (1 + E[10]) / E[14]); pl.multiplyScalar(2 / pl.dot(q)); E[2] = pl.x; E[6] = pl.y; E[10] = pl.z + 1; E[14] = pl.w; c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
      const was = hide.map(o => o.visible), au = R.shadowMap.autoUpdate; hide.forEach(o => { o.visible = false; }); R.shadowMap.autoUpdate = false; R.setRenderTarget(this.rt); R.clear(); R.render(scene, c); R.setRenderTarget(null); R.shadowMap.autoUpdate = au; hide.forEach((o, i) => { o.visible = was[i]; }); return true;
    }
  }
  // A target that holds finished, display-ready colors in 8 bits, exactly what would have gone to the screen
  // (isXRRenderTarget is how three.js r158 is told to tone-map into a texture).
  function target(w, h, samples, mips) {
    const rt = new T.WebGLRenderTarget(w, h, { samples, generateMipmaps: !!mips, minFilter: mips ? T.LinearMipmapLinearFilter : T.LinearFilter, magFilter: T.LinearFilter, stencilBuffer: false });
    rt.isXRRenderTarget = true; rt.texture.colorSpace = T.SRGBColorSpace; rt.texture.internalFormat = 'RGBA8'; return rt;
  }

  // ---------- the final picture ----------
  const post = { on: false, rt: null, lv: [] }, quad = { s: null, cam: null, m: null };
  const VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';
  const pass = (fs, un) => new T.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: un, depthTest: false, depthWrite: false });
  let mPick, mBlur, mOut;
  function setup() {
    quad.s = new T.Scene(); quad.cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.m = new T.Mesh(new T.PlaneGeometry(2, 2), null); quad.m.frustumCulled = false; quad.s.add(quad.m);
    mPick = pass(`uniform sampler2D t; uniform vec2 px; uniform float first; varying vec2 vUv; vec3 g( vec2 o ) { vec4 c = texture2D( t, vUv + o * px ); return c.rgb * mix( 1.0, 1.0 - c.a, first ); }
      void main() { gl_FragColor = vec4( ( g( vec2( -1.0, -1.0 ) ) + g( vec2( 1.0, -1.0 ) ) + g( vec2( -1.0, 1.0 ) ) + g( vec2( 1.0, 1.0 ) ) ) * .25, 1.0 ); }`, { t: { value: null }, px: { value: new T.Vector2() }, first: { value: 0 } });
    mBlur = pass(`uniform sampler2D t; uniform vec2 px; varying vec2 vUv; void main() { vec3 c = texture2D( t, vUv ).rgb * .227; c += ( texture2D( t, vUv + px * 1.385 ).rgb + texture2D( t, vUv - px * 1.385 ).rgb ) * .3162; c += ( texture2D( t, vUv + px * 3.231 ).rgb + texture2D( t, vUv - px * 3.231 ).rgb ) * .0703; gl_FragColor = vec4( c, 1.0 ); }`, { t: { value: null }, px: { value: new T.Vector2() } });
    mOut = pass(`uniform sampler2D t, b0, b1, b2; uniform float k; varying vec2 vUv; void main() { vec3 c = texture2D( t, vUv ).rgb, b = ( texture2D( b0, vUv ).rgb * .55 + texture2D( b1, vUv ).rgb * .75 + texture2D( b2, vUv ).rgb * .9 ) * k;
      c = 1.0 - ( 1.0 - c ) * ( 1.0 - clamp( b, 0.0, 1.0 ) ); vec2 d = vUv - .5; c *= 1.0 - dot( d, d ) * .22; c += ( fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) ) - .5 ) / 255.0; gl_FragColor = vec4( c, 1.0 ); }`, { t: { value: null }, b0: { value: null }, b1: { value: null }, b2: { value: null }, k: { value: .95 } });
  }
  const run = (R, m, to) => { quad.m.material = m; R.setRenderTarget(to); R.render(quad.s, quad.cam); };
  function sizePost(w, h) {
    if (post.rt && post.rt.width === w && post.rt.height === h) return; freePost(); if (!quad.s) setup(); post.rt = target(w, h, 4);
    const p = (k) => { const o = { minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false, stencilBuffer: false, generateMipmaps: false }; return [0, 1].map(() => new T.WebGLRenderTarget(Math.max(4, w / k | 0), Math.max(4, h / k | 0), o)); }; post.lv = [p(4), p(8), p(16)];
  }
  function freePost() { if (post.rt) post.rt.dispose(); post.rt = null; post.lv.forEach(l => l.forEach(q => q.dispose())); post.lv = []; }

  // tiers: 0 = everything, 1 = no reflections, 2 = also a slightly softer picture, 3 = straight to the screen, as before
  let tier = 0, mode = 'auto', S = null, frameNo = 0; const listen = [];
  const LS = { get() { try { return localStorage.getItem('de-gfx'); } catch (e) { return null; } }, set(v) { try { localStorage.setItem('de-gfx', v); } catch (e) { } } };
  { const v = LS.get(); if (v === 'high' || v === 'low') mode = v; tier = mode === 'low' ? 3 : 0; }
  const dpr = () => Math.min(window.devicePixelRatio || 1, small ? 1.5 : 2) * (tier >= 2 ? .84 : 1);
  function setTier(k) { if (k === tier) return; tier = k; if (tier >= 1) mirrors().forEach(m => m.m.free()); if (tier >= 3) freePost(); if (S) { S.R.setPixelRatio(dpr()); S.R.setSize(S.w, S.h); } listen.forEach(f => f(tier)); }
  const mirrors = () => S ? S.mirrors : [];
  /** Watches real frame times while something is moving, and steps down one tier when the phone can't keep up. */
  const watch = { sum: 0, n: 0, last: 0, cap: 0 };
  function pace(now, busy) {
    const d = now - watch.last; watch.last = now; if (mode !== 'auto' || !busy || d > 400 || d <= 0) { if (!busy || d > 400) { watch.sum = watch.n = watch.cap = 0; } return; }
    watch.sum += d; watch.n++; if (Math.abs(d - 33.3) < 2.5) watch.cap++; if (watch.n < 75) return; const avg = watch.sum / watch.n, capped = watch.cap > watch.n * .9; watch.sum = watch.n = watch.cap = 0;
    // a steady 30 is the phone saving power, not struggling: one step is enough
    if (avg > 23 && tier < (capped ? 1 : 3)) setTier(tier + 1);
  }
  function render(R, scene, cam, hide) {
    if (!S) S = { R, w: 1, h: 1, mirrors: [] }; frameNo++; const c = R.domElement, w = c.width, h = c.height; uView.value = h;
    if (tier < 1) mirrors().slice(0, small ? 1 : 2).forEach((m, i) => { m.m.size(w, h); if (small && m.m.uOn.value && (frameNo + i) & 1) return; const on = mirrors().map(q => q.m.uOn.value); mirrors().forEach(q => { q.m.uOn.value = 0; }); const ok = m.m.draw(R, scene, cam, hide.concat(m.hide)); mirrors().forEach((q, j) => { q.m.uOn.value = on[j]; }); m.m.uOn.value = ok ? 1 : 0; });
    if (tier >= 3) { R.setRenderTarget(null); R.render(scene, cam); return; }
    sizePost(w, h); u.mask = 1; R.setRenderTarget(post.rt); R.render(scene, cam); u.mask = 0;
    const L = post.lv; for (let i = 0; i < 3; i++) { const src = i ? L[i - 1][0] : post.rt; mPick.uniforms.t.value = src.texture; mPick.uniforms.first.value = i ? 0 : 1; mPick.uniforms.px.value.set(1 / src.width, 1 / src.height); run(R, mPick, L[i][0]);
      mBlur.uniforms.t.value = L[i][0].texture; mBlur.uniforms.px.value.set(1 / L[i][0].width, 0); run(R, mBlur, L[i][1]); mBlur.uniforms.t.value = L[i][1].texture; mBlur.uniforms.px.value.set(0, 1 / L[i][0].height); run(R, mBlur, L[i][0]); }
    const o = mOut.uniforms; o.t.value = post.rt.texture; o.b0.value = L[0][0].texture; o.b1.value = L[1][0].texture; o.b2.value = L[2][0].texture; run(R, mOut, null);
  }

  window.GFX = {
    small, surface, leaves, ground, water, flowMap, hook, occlude, blobMat, points, puffTex, shaftMat, Mirror, render, pace, dpr, noiseTex, time: uTimeSet,
    /** Reflecting surfaces in the room now, most important first: [{ m: Mirror, hide: [objects the mirror must not draw] }] */
    setMirrors(R, list) { if (!S) S = { R, w: 1, h: 1, mirrors: [] }; S.mirrors.forEach(o => { if (!list.includes(o)) o.m.free(); }); S.mirrors = list; },
    resize(R, w, h) { if (!S) S = { R, w, h, mirrors: [] }; S.w = w; S.h = h; R.setPixelRatio(dpr()); R.setSize(w, h); },
    /** The air of a skyline: haze near the ground, and light catching it. */
    air(x) { u.haze = x && x.haze || 0; u.sunk = x && x.sun ? x.sun[1] : 0; if (x && x.sun) { const c = new T.Color(x.sun[0]); u.sun.copy(c).convertLinearToSRGB(); } },
    get mirrors() { return mirrors(); }, get tier() { return tier; }, get mode() { return mode; }, onTier(f) { listen.push(f); },
    setMode(v) { mode = v === 'high' || v === 'low' ? v : 'auto'; LS.set(mode); watch.sum = watch.n = watch.cap = 0; setTier(mode === 'low' ? 3 : 0); },
  };
})();
