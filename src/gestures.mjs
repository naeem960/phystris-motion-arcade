const mean = (a,b) => (a + b) / 2;
const visible = (p,i) => p[i] && Number.isFinite(p[i].x) && Number.isFinite(p[i].y) && (p[i].visibility ?? 1) >= .55;
const median=items=>[...items].sort((a,b)=>a-b)[Math.floor(items.length/2)];
export function measure(p, aspect = 1) {
  if (![11,12].every(i => visible(p,i))) return null;
  const l = p[11], r = p[12];
  const width = Math.hypot((l.x-r.x)*aspect,l.y-r.y);
  if (width < .045) return null;
  const x = mean(l.x,r.x), y = mean(l.y,r.y);
  const hip = [23,24].every(i => visible(p,i)) ? mean(p[23].y,p[24].y) : null;
  const full = hip !== null && [25,26,27,28].every(i => visible(p,i));
  const left = visible(p,15) ? p[15] : null, right = visible(p,16) ? p[16] : null;
  const hand = (w,s) => w ? (s.y - w.y) / width : -2;
  return { x, y, width, full, hip, leftSeen:!!left, rightSeen:!!right, left: hand(left,l), right: hand(right,r),
    crossed: !!(left && right && (l.x-r.x)*(left.x-right.x)<0 && left.y>y && right.y>y &&
      Math.abs(left.y-y) < width && Math.abs(right.y-y) < width),
    wide: !!(left && right && Math.abs(left.x-right.x)*aspect > width*2.1 &&
      Math.abs(left.y-y) < width*.4 && Math.abs(right.y-y) < width*.4) };
}

export class Gestures {
  constructor({ sensitivity = 1, mirrored = true, upper = true, repeat = 125 } = {}) {
    Object.assign(this,{ sensitivity, mirrored, upper, repeat, base: null, current: null,
      samples: [], active: '', candidate: '', candidateAt: 0, last: -Infinity, lastSeen: -Infinity, neutral: true });
  }
  setBase(frame,noise=0) {
    this.base={...frame,noise};this.current=null;this.candidate=this.active='';
    this.neutral=false;this.neutralAt=null;
  }
  calibrate(frame,aspect=1) {
    if(!frame)return false;
    this.samples.push(frame);
    if(this.samples.length<12)return false;
    const middle=key=>median(this.samples.map(sample=>sample[key]));
    const x=middle('x'),width=middle('width');
    const fullFrames=this.samples.filter(sample=>sample.full);
    const noise=Math.min(.22,median(this.samples.map(sample=>Math.abs(sample.x-x)*aspect/width))*3);
    this.setBase({...frame,x,y:middle('y'),width,hip:fullFrames.length>=8?median(fullFrames.map(sample=>sample.hip)):null},noise);
    this.samples.length=0;
    // A completed multi-frame calibration already establishes neutral when hands are down.
    this.neutral=frame.left<.2&&frame.right<.2;
    return true;
  }
  update(frame, now, aspect = 1) {
    const gap=now-this.lastSeen;
    if(!frame || Number.isFinite(gap)&&gap>550){
      this.active=this.candidate='';
      this.current=null;
      this.neutral=false;
      this.neutralAt=null;
    }
    if(!frame)return '';
    this.lastSeen=now;
    if (!this.base) return '';
    const v = this.current ??= { ...frame };
    for (const key of ['x','y','left','right']) v[key] += (frame[key]-v[key])*.46;
    const scale=Math.max(this.base.width*.7,Math.min(this.base.width*1.4,frame.width));
    const lean = (v.x-this.base.x)*aspect/scale*(this.mirrored ? -1 : 1);
    const height = (v.y-this.base.y)/scale;
    const t = this.sensitivity;
    const left=frame.leftSeen===false?-2:v.left,right=frame.rightSeen===false?-2:v.right;
    const both=left>.42/t&&right>.42/t;
    const drag = this.active === 'left' || this.active === 'right' ? .24 : .4;
    let next = '';
    if (!this.upper && frame.full && this.base.hip !== null && height > .47/t &&
      (frame.hip-this.base.hip)/scale > .36/t) next = 'down';
    else if (!this.upper && frame.full && this.base.hip !== null && height < -.38/t &&
      (frame.hip-this.base.hip)/scale < -.3/t) next = 'drop';
    else if (both) next = 'drop';
    else if (frame.crossed) next = 'hold';
    else if (frame.wide) next = 'down';
    else if (left > .48/t) next = 'ccw';
    else if (right > .48/t) next = 'cw';
    else if (Math.abs(lean) > drag/t+(this.base.noise??0)) next = lean > 0 ? 'right' : 'left';
    if (!next) {
      this.neutralAt??=now;
      this.neutral=true;
      if(now-this.neutralAt>650&&Math.abs(lean)<.24&&Math.abs(height)<.24){
        this.base.x+=(v.x-this.base.x)*.012;
        this.base.y+=(v.y-this.base.y)*.012;
      }
      this.active = this.candidate = '';
      return '';
    }
    this.neutralAt=null;
    if (!this.neutral) return '';
    if (next !== this.candidate) {
      this.candidate = next;
      this.candidateAt = now;
      return '';
    }
    const held = ['left','right','down'].includes(next);
    if (now-this.candidateAt < (next==='drop'?140:next==='cw'||next==='ccw'?140:78)) return '';
    if (next !== this.active && now-this.last >= 240) {
      this.active = next;
      this.last = now;
      if (!held) this.neutral = false;
      return next;
    }
    if (next === this.active && held && now-this.last >= this.repeat) {
      this.last = now;
      return next;
    }
    return '';
  }
}
