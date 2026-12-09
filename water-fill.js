const vertex = [
  'attribute vec2 position;',
  'varying mediump vec2 p;',
  'void main() { gl_Position = vec4(position, 0., 1.); p = vec2(position.x, -position.y); }'
].join('\n');

const fragment = [
  '#ifdef GL_FRAGMENT_PRECISION_HIGH',
  'precision highp float;',
  '#else',
  'precision mediump float;',
  '#endif',
  'varying mediump vec2 p;',
  'uniform vec3 base, light, milk, dark;',
  'uniform vec2 shift;',
  'uniform float angle, seed, phase, ripple, density, opacity;',
  'float hash(vec2 p) {',
  '  vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q,q.yzx+33.33);',
  '  return fract((q.x+q.y)*q.z);',
  '}',
  'float noise(vec2 p) {',
  '  vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);',
  '  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);',
  '}',
  'float lobe(vec2 p,vec2 c,vec2 s) { return 1.-smoothstep(.12,1.23,length((p-c)/s)); }',
  'void main() {',
  '  float r=length(p); if(r>=.973) discard;',
  '  float a=angle+seed+.33*sin(5.1*r+seed), c=cos(a), s=sin(a);',
  '  vec2 q=mat2(c,-s,s,c)*(p-shift*(.68+.42*r));',
  '  q+=vec2(noise(q*3.4+seed),noise(q*3.4-seed+6.1))*.27-.135;',
  '  q+=ripple*.16*vec2(sin(q.y*7.+phase),cos(q.x*6.-phase));',
  '  float field=lobe(q,vec2(-.46,-.39),vec2(.57,.34))',
  '      +lobe(q,vec2(.36,-.44),vec2(.50,.32))',
  '      +lobe(q,vec2(.47,.38),vec2(.38,.49))',
  '      +lobe(q,vec2(-.46,.48),vec2(.50,.29));',
  '  float detail=noise(q*8.+seed); field+=(detail-.5)*(.12+.12*density);',
  '  float cut=mix(.77,.42,density);',
  '  float pool=smoothstep(cut-.022,cut+.049,field);',
  '  float edge=1.-smoothstep(.009,.084,abs(field-cut));',
  '  float white=smoothstep(.68,.87,field+.075*sin(15.*q.y+q.x*6.));',
  '  float upper=clamp(.48-.51*p.y-.24*p.x,0.,1.);',
  '  float rim=smoothstep(.841,.949,r), shell=smoothstep(.889,.956,r);',
  '  vec3 color=mix(dark,base,clamp(.64+.24*upper+.13*detail,0.,1.));',
  '  color=mix(color,light,pool*(.58+.26*upper));',
  '  color=mix(color,milk,white*(.51+.37*upper));',
  '  color=mix(color,milk,edge*(.13+.29*upper));',
  '  color=mix(color,light,rim*.30);',
  '  color=mix(color,mix(light,milk,.64),shell*(.65+.31*upper));',
  '  color+=.016*sin((r+.004*pool)*550.)*(1.-shell)+.21*pow(upper,4.);',
  '  float alpha=mix(.16+.83*opacity,.43+.39*upper,shell);',
  '  gl_FragColor=vec4(color,alpha*(1.-smoothstep(.966,.973,r)));',
  '}'
].join('\n');

function createRenderer(gl) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.bindAttribLocation(program, 0, 'position');
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  gl.useProgram(program);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,3,-1,-1,3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
  const channels = ['base','light','milk','dark'];
  const uniforms = Object.fromEntries([...channels,'shift','angle','seed','phase','ripple','density','opacity']
    .map(key => [key, gl.getUniformLocation(program,key)]));
  let lastColors, palette;
  return (design, pose) => {
    gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
    if (lastColors !== design.colors) {
      palette = design.colors.map(hex => [1,3,5].map(i => parseInt(hex.slice(i,i+2),16)/255));
      lastColors = design.colors;
    }
    channels.forEach((key,i) => gl.uniform3fv(uniforms[key],palette[i]));
    gl.uniform2f(uniforms.shift, pose.x, pose.y);
    gl.uniform1f(uniforms.angle, pose.angle);
    gl.uniform1f(uniforms.phase, pose.phase);
    gl.uniform1f(uniforms.ripple, pose.ripple);
    gl.uniform1f(uniforms.seed, (design.seed%997)/157);
    gl.uniform1f(uniforms.density, design.density/100);
    gl.uniform1f(uniforms.opacity, design.opacity/100);
    gl.clearColor(0,0,0,0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES,0,3);
  };
}

const tau = Math.PI*2;
const lobes = [[-.46,-.39,.57,.34],[.36,-.44,.50,.32],[.47,.38,.38,.49],[-.46,.48,.50,.29]];
const contour = Array.from({length:64}, (_,i) => {
  const a = i*tau/64;
  return [a,Math.cos(a),Math.sin(a),.15*Math.sin(a*3+.8)+.078*Math.cos(a*5-.7)+.03*Math.sin(a*9)];
});

function drawWater2D(g, design, pose) {
  const [base,light,milk,dark] = design.colors;
  g.save();
  g.beginPath();
  g.arc(450,450,437,0,tau);
  g.clip();
  const shell = g.createRadialGradient(450,450,288,450,450,437);
  [[0,base],[.62,dark],[.87,light],[.97,milk],[1,light]].forEach(([stop,color]) => shell.addColorStop(stop,color));
  g.globalAlpha = .21+.77*design.opacity/100;
  g.fillStyle = shell;
  g.fillRect(0,0,900,900);
  g.translate(450+pose.x*410,450+pose.y*410);
  g.rotate((design.seed%997)/157+pose.angle);
  for (const [x,y,w,h] of lobes) {
    const cx=x*420, cy=y*420, rw=w*420, rh=h*420;
    const wash = g.createLinearGradient(cx-rw/2,cy-rh,cx+rw/2,cy+rh);
    [[0,milk],[.32,light],[.54,light],[.73,milk],[1,light]].forEach(([stop,color]) => wash.addColorStop(stop,color));
    g.beginPath();
    contour.forEach(([a,ux,uy,noise],i) => {
      const size = (.71+.53*design.density/100)*(1+noise+.16*pose.ripple*Math.sin(4*a+pose.phase));
      const px=cx+ux*rw*size, py=cy+uy*rh*size;
      if (i===0) g.moveTo(px,py);
      else g.lineTo(px,py);
    });
    g.closePath();
    g.globalAlpha = .27+.57*design.opacity/100;
    g.fillStyle = wash;
    g.fill();
    g.globalAlpha *= .53;
    g.strokeStyle = milk;
    g.lineWidth = 2.6;
    g.stroke();
  }
  g.restore();
}

let surface, render;
export function drawWaterFill(g, design, pose, resolution) {
  if (!surface) {
    surface = document.createElement('canvas');
    const setup = () => {
      try {
        const gl = surface.getContext('webgl', {alpha:true,antialias:false,premultipliedAlpha:false});
        render = gl && createRenderer(gl);
      } catch { render = null; }
    };
    setup();
    surface.addEventListener('webglcontextlost', event => { event.preventDefault(); render = null; });
    surface.addEventListener('webglcontextrestored', setup);
  }
  if (!render) {
    drawWater2D(g,design,pose);
    return;
  }
  if (surface.width !== resolution || surface.height !== resolution) surface.width = surface.height = resolution;
  render(design,pose);
  g.drawImage(surface,0,0,900,900);
}
