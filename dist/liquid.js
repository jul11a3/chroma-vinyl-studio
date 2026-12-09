export const waterColors = ['#075293','#54c4eb','#ffffff','#073766'];
export const restPose = {x:0,y:0,angle:0,ripple:0,phase:0};
const tau = 2*Math.PI;
const clamp = (value,max) => Math.max(-max,Math.min(value,max));
export function createLiquidMotion() {
  const pose = {...restPose};
  let vx=0,vy=0,omega=0;
  return {
    pose,
    kick(dx,dy,turn) {
      vx=clamp(vx+dx*8,2.2);
      vy=clamp(vy+dy*8,2.2);
      omega=clamp(omega+turn*13,5);
    },
    step(dt,gx,gy,spinning) {
      dt=Math.min(1/30,Math.max(0,dt));
      const drag=Math.exp(-4.6*dt);
      vx=(vx+(gx*.31-pose.x)*19*dt)*drag;
      vy=(vy+(gy*.31-pose.y)*19*dt)*drag;
      pose.x=clamp(pose.x+vx*dt,.46);
      pose.y=clamp(pose.y+vy*dt,.46);
      omega*=Math.exp(-2.35*dt);
      pose.angle=(pose.angle+(omega+(spinning?3.49:0))*dt)%tau;
      const speed=Math.hypot(vx,vy)+Math.abs(omega)*.18;
      pose.ripple=Math.min(1,speed*.62+(spinning?.18:0));
      pose.phase=(pose.phase+dt*(1+3*speed))%tau;
      return spinning || speed>.002 || Math.hypot(gx*.31-pose.x,gy*.31-pose.y)>.002;
    }
  };
}

export function drawLiquidShell(g,design) {
  const [base,light,milk,dark]=design.colors;
  const gradient=g.createRadialGradient(410,380,60,450,450,437);
  [[0,light],[.35,base],[.8,dark],[.885,base],[.947,light],[.98,milk],[1,light]]
    .forEach(([stop,color])=>gradient.addColorStop(stop,color));
  g.save();
  g.beginPath();
  g.arc(450,450,437,0,tau);
  g.globalAlpha=.86;
  g.fillStyle=gradient;
  g.fill();
  g.restore();
}

let snapshot, snapshotKey;
export function drawLiquidBody(g, design, pose) {
  drawLiquidShell(g,design);
  const count = design.ballCount ?? 15;
  const gooeyness = design.gooeyness ?? .75;
  const clumpFactor = design.clumpFactor ?? .8;
  const key = [design.seed, count, gooeyness, clumpFactor, design.colors[2]].join();
  if (snapshotKey !== key) {
    const size = 136;
    snapshot ??= document.createElement('canvas');
    snapshot.width = snapshot.height = size;
    const ctx = snapshot.getContext('2d');
    const pixels = ctx.createImageData(size,size);
    const rgb = [1,3,5].map(i => parseInt(design.colors[2].slice(i,i+2),16));
    const random = i => {
      const v = Math.sin(i*127.1 + (design.seed % 997)*.19)*43758.5453;
      return v-Math.floor(v);
    };
    const balls = Array.from({length:count}, (_,i)=>{
      const angle = random(i*3+1)*tau;
      const radius = (.29 + random(i*3+2)*.44) * clumpFactor / .8;
      return [radius*Math.cos(angle),radius*Math.sin(angle),(.043+random(i*3+3)*.087)**2];
    });
    const gamma = gooeyness<.5 ? 1+(.5-gooeyness)*1.2 : 1-(gooeyness-.5)*.5;
    const threshold = 1.3**gamma;
    for (let row=0;row<size;row++) {
      const y=(row+.5)*2/size-1;
      for (let col=0;col<size;col++) {
        const x=(col+.5)*2/size-1;
        let field=0;
        if (x*x+y*y>.99) continue;
        for (const [bx,by,r2] of balls) {
          const dx=x-bx,dy=y-by;
          field+=(r2/Math.max(.0001,dx*dx+dy*dy))**gamma;
        }
        const i=(row*size+col)*4;
        pixels.data[i]=rgb[0];
        pixels.data[i+1]=rgb[1];
        pixels.data[i+2]=rgb[2];
        pixels.data[i+3]=255*Math.max(0,Math.min(1,(field-threshold)*6+.5));
      }
    }
    ctx.putImageData(pixels,0,0);
    snapshotKey=key;
  }
  g.save();
  g.beginPath();
  g.arc(450,450,437,0,tau);
  g.clip();
  g.translate(450+pose.x*205,450+pose.y*205);
  g.rotate(pose.angle);
  g.drawImage(snapshot,-450,-450,900,900);
  g.restore();
}

export function drawLiquidLabel(g,label) {
  g.save();
  g.beginPath();
  g.arc(450,450,120,0,tau);
  g.fillStyle='#fcfdf9';
  g.fill();
  g.strokeStyle='#a6c7db';
  g.lineWidth=4;
  g.stroke();
  g.fillStyle='#154469';
  g.textAlign='center';
  g.font='18px Georgia, serif';
  g.fillText('A',450,415);
  g.fillRect(333,449,234,1);
  g.font='900 32px system-ui, sans-serif';
  g.fillText(label || 'THE 1975',450,495,204);
  g.font='11px monospace';
  g.fillText('33⅓ RPM',450,515);
  g.globalCompositeOperation='destination-out';
  g.beginPath();
  g.arc(450,450,8,0,tau);
  g.fill();
  g.restore();
}
