export function spraySettings(design) {
  return {
    sprayDensity: Math.max(0, Math.min(.5, design.sprayDensity ?? (design.density ?? 35) / 100)),
    sprayLength: design.sprayLength ?? .68,
    randomSeed: design.randomSeed ?? ((design.seed ?? 0) & 65535),
    colorIntensity: design.colorIntensity ?? .96
  };
}

export const sprayFragment = [
  '#ifdef GL_FRAGMENT_PRECISION_HIGH',
  'precision highp float;',
  '#else',
  'precision mediump float;',
  '#endif',
  'varying mediump vec2 vPoint;',
  'uniform float sprayDensity, sprayLength, colorIntensity;',
  'uniform vec2 randomSeed;',
  'uniform vec3 sprayColor;',
  'const float TAU = 6.28318530718;',
  'const float LANES = 66.;',
  'float hash(vec2 p) {',
  '  vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1099,.0973));',
  '  q+=dot(q,q.yzx+19.19);',
  '  return fract((q.x+q.y)*q.z);',
  '}',
  'float noise(vec2 p) {',
  '  vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);',
  '  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),',
  '    mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);',
  '}',
  'float fbm(vec2 p) {',
  '  return (noise(p)+.5*noise(p*2.03+3.4)+.25*noise(p*4.07+8.2))/1.75;',
  '}',
  'void main() {',
  '  float r=length(vPoint);',
  '  if(r<.265 || r>=.974 || sprayDensity<=0. || colorIntensity<=0.) discard;',
  '  float theta=atan(vPoint.y,vPoint.x);',
  '  float tangential=fract(theta/TAU+.5)*LANES;',
  '  float radial=(r-.26)*24.;',
  '  float lane=floor(tangential), row=floor(radial);',
  '  vec2 dir=vec2(cos(theta),sin(theta));',
  '  float sector=noise(dir*3.7+randomSeed);',
  '  float extension=smoothstep(.66,1.,sprayLength);',
  '  float reach=mix(.24,2.30,sprayLength)+9.50*extension;',
  '  float texture=fbm(vec2(dir.x*10.+dir.y*6., radial/(mix(.8,4.9,sprayLength)+4.2*extension))+randomSeed);',
  '  float sharp=0., haze=0., cutoff=pow(sprayDensity,1.7);',
  '  for(int i=-1;i<=12;i++) {',
  '    float candidate=row+float(i);',
  '    if(candidate+.18>radial+reach || candidate+.18>(.974-.26)*24.) break;',
  '    vec2 id=vec2(lane,row+float(i))+randomSeed;',
  '    float chance=mix(hash(id),sector,.24);',
  '    float active=1.-smoothstep(cutoff-.014,cutoff+.014,chance);',
  '    float head=candidate+.18+.64*hash(id+11.7);',
  '    if(head>(.974-.26)*24.) continue;',
  '    float along=radial-head;',
  '    float across=fract(tangential)-(.5+.28*(hash(id+37.2)-.5));',
  '    float size=mix(.045,.43,pow(hash(id+7.4),2.1));',
  '    float width=size*mix(.68,1.04,texture);',
  '    float core=length(vec2(along/(size*mix(.8,2.4,hash(id+9.1))),across/width));',
  '    sharp=max(sharp,active*(1.-smoothstep(.53,1.,core)));',
  '    float tailLength=reach*mix(.52,1.,hash(id+3.2));',
  '    float t=clamp(-along/tailLength,0.,1.);',
  '    float taper=width*mix(1.30,.24,t);',
  '    float softEdge=1.-smoothstep(taper*.18,taper,abs(across));',
  '    float tail=softEdge*(1.-smoothstep(.06,1.,t))*(1.-smoothstep(.035,.18,along));',
  '    haze=max(haze,active*tail*mix(.29,.72,texture)*sprayLength);',
  '  }',
  '  float mask=(1.-smoothstep(.965,.974,r))*smoothstep(.265,.295,r);',
  '  vec3 softPink=mix(sprayColor,vec3(1.),.12);',
  '  gl_FragColor=vec4(mix(softPink,sprayColor,sharp),max(haze,sharp)*mask*colorIntensity);',
  '}'
].join('\n');

const vertex = [
  'attribute vec2 position;',
  'varying mediump vec2 vPoint;',
  'void main(){ gl_Position=vec4(position,0.,1.); vPoint=vec2(position.x,-position.y); }'
].join('\n');

function createRenderer(gl) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,sprayFragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader,source);
    gl.compileShader(shader);
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  gl.bindAttribLocation(program,0,'position');
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  gl.useProgram(program);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
  const uniforms = Object.fromEntries(['sprayDensity','sprayLength','randomSeed','colorIntensity','sprayColor']
    .map(name => [name,gl.getUniformLocation(program,name)]));
  return (settings, color) => {
    gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
    gl.uniform1f(uniforms.sprayDensity,settings.sprayDensity);
    gl.uniform1f(uniforms.sprayLength,settings.sprayLength);
    gl.uniform1f(uniforms.colorIntensity,settings.colorIntensity);
    gl.uniform2f(uniforms.randomSeed,(settings.randomSeed&255)*.37,(settings.randomSeed>>>8)*.41);
    gl.uniform3fv(uniforms.sprayColor,[1,3,5].map(offset => parseInt(color.slice(offset,offset+2),16)/255));
    gl.clearColor(0,0,0,0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES,0,3);
  };
}

function drawSpray2D(g, settings, color) {
  let seed = settings.randomSeed;
  const random = () => {
    seed = (Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  };
  const u = Math.max(0, (settings.sprayLength - .66) / .34);
  const extension = u*u*(3-2*u);
  g.save();
  for (let lane=0;lane<66;lane++) {
    const angle = (lane+random()*.58)*Math.PI/33;
    const cos = Math.cos(angle), sin = Math.sin(angle);
    for (let row=0;row<17;row++) {
      const chance = random();
      const radius = 124+18*(row+random());
      const size = .7+Math.pow(random(),2.1)*13;
      const tail = size*(4+8*settings.sprayLength)*settings.sprayLength + (80+size*12)*extension;
      if (chance >= settings.sprayDensity ** 1.7) continue;
      g.save();
      g.translate(450+radius*cos,450+radius*sin);
      g.rotate(angle);
      if (tail > .1) {
        const fade = g.createLinearGradient(-tail,0,0,0);
        fade.addColorStop(0,color+'00');
        fade.addColorStop(1,color+'a0');
        g.fillStyle = fade;
        g.globalAlpha = settings.colorIntensity*settings.sprayLength;
        g.beginPath();
        g.ellipse(-tail/2,0,tail/2,size,0,0,2*Math.PI);
        g.fill();
      }
      g.globalAlpha = settings.colorIntensity;
      g.fillStyle = color;
      g.beginPath();
      g.ellipse(0,0,size*1.15,size*.78,0,0,2*Math.PI);
      g.fill();
      g.restore();
    }
  }
  g.restore();
}

// Keep preview and thumbnails on separate buffers to avoid resizing per input event.
const surfaces = new Map();
export function drawSpray(g, design, resolution) {
  const settings = spraySettings(design);
  const color = design.colors[1];
  if (settings.sprayDensity <= 0 || settings.colorIntensity <= 0) return;
  const size = resolution <= 150 ? 128 : resolution <= 480 ? 480 : 900;
  let entry = surfaces.get(size);
  if (!entry) {
    const surface = document.createElement('canvas');
    surface.width = surface.height = size;
    entry = {surface, render:null};
    const setup = () => {
      try {
        const gl = surface.getContext('webgl',{alpha:true,antialias:false,premultipliedAlpha:false});
        entry.render = gl && createRenderer(gl);
      } catch { entry.render = null; }
    };
    setup();
    surface.addEventListener('webglcontextlost', event => { event.preventDefault(); entry.render = null; });
    surface.addEventListener('webglcontextrestored', setup);
    surfaces.set(size,entry);
  }
  if (!entry.render) {
    drawSpray2D(g,settings,color);
    return;
  }
  entry.render(settings,color);
  g.drawImage(entry.surface,0,0,900,900);
}
