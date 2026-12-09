#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying mediump vec2 vPoint;
uniform float sprayDensity, sprayLength, colorIntensity;
uniform vec2 randomSeed;
uniform vec3 sprayColor;
const float TAU = 6.28318530718;
const float LANES = 66.;
float hash(vec2 p) {
  vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1099,.0973));
  q+=dot(q,q.yzx+19.19);
  return fract((q.x+q.y)*q.z);
}
float noise(vec2 p) {
  vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
    mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
}
float fbm(vec2 p) {
  return (noise(p)+.5*noise(p*2.03+3.4)+.25*noise(p*4.07+8.2))/1.75;
}
void main() {
  float r=length(vPoint);
  if(r<.265 || r>=.974 || sprayDensity<=0. || colorIntensity<=0.) discard;
  float theta=atan(vPoint.y,vPoint.x);
  float tangential=fract(theta/TAU+.5)*LANES;
  float radial=(r-.26)*24.;
  float lane=floor(tangential), row=floor(radial);
  vec2 dir=vec2(cos(theta),sin(theta));
  float sector=noise(dir*3.7+randomSeed);
  float extension=smoothstep(.66,1.,sprayLength);
  float reach=mix(.24,2.30,sprayLength)+9.50*extension;
  float texture=fbm(vec2(dir.x*10.+dir.y*6., radial/(mix(.8,4.9,sprayLength)+4.2*extension))+randomSeed);
  float sharp=0., haze=0., cutoff=pow(sprayDensity,1.7);
  for(int i=-1;i<=12;i++) {
    float candidate=row+float(i);
    if(candidate+.18>radial+reach || candidate+.18>(.974-.26)*24.) break;
    vec2 id=vec2(lane,row+float(i))+randomSeed;
    float chance=mix(hash(id),sector,.24);
    float active=1.-smoothstep(cutoff-.014,cutoff+.014,chance);
    float head=candidate+.18+.64*hash(id+11.7);
    if(head>(.974-.26)*24.) continue;
    float along=radial-head;
    float across=fract(tangential)-(.5+.28*(hash(id+37.2)-.5));
    float size=mix(.12,.29,hash(id+7.4));
    float width=size*mix(.68,1.04,texture);
    float core=length(vec2(along/(size*1.23),across/width));
    sharp=max(sharp,active*(1.-smoothstep(.53,1.,core)));
    float tailLength=reach*mix(.52,1.,hash(id+3.2));
    float t=clamp(-along/tailLength,0.,1.);
    float taper=width*mix(1.30,.24,t);
    float softEdge=1.-smoothstep(taper*.18,taper,abs(across));
    float tail=softEdge*(1.-smoothstep(.06,1.,t))*(1.-smoothstep(.035,.18,along));
    haze=max(haze,active*tail*mix(.29,.72,texture)*sprayLength);
  }
  float mask=(1.-smoothstep(.965,.974,r))*smoothstep(.265,.295,r);
  vec3 softPink=mix(sprayColor,vec3(1.,.52,.84),.34);
  gl_FragColor=vec4(mix(softPink,sprayColor,sharp),max(haze,sharp)*mask*colorIntensity);
}
