// One set of key bodies moves between three coordinate systems: cover, orbit and keybed.
(() => {
  const art = document.querySelector('.instrument-art'), bed = document.querySelector('.piano-bed');
  if (!art || !bed) return;
  const stage = bed.querySelector('.piano-stage');
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  const narrow = matchMedia('(max-width:700px)');
  const keys = [...stage.querySelectorAll('.piano-key')].map(element => {
    const slot = Number(element.dataset.slot), black = element.classList.contains('black');
    const center = slot + (black ? 1 : .5);
    return {element, body:element.querySelector('.key-body'), black, center, t:center/29, blur:0, opacity:1};
  });
  const tau = 2 * Math.PI, sin = Math.sin, cos = Math.cos;
  const clamp = value => Math.max(0,Math.min(1,value));
  const mix = (a,b,t) => a + (b-a)*t;
  function smooth(value) {
    const t = clamp(value);
    return t*t*(3-2*t);
  }
  let geometry, frame = 0, layoutDirty = true, resting = false;
  function measure() {
    const hero = art.getBoundingClientRect(), dock = bed.getBoundingClientRect();
    const w = document.documentElement.clientWidth, h = innerHeight, scroll = scrollY;
    const padding = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
    const anchor = bed.closest('#download').getBoundingClientRect().top + scroll - padding - 1;
    const end = Math.min(anchor, document.documentElement.scrollHeight-h, dock.top+scroll-h*.69+dock.height*.15);
    const compact = narrow.matches;
    geometry = {
      w,h, heroX:hero.left+hero.width*.50,heroY:hero.top+scroll+hero.height*.50,
      scale:Math.min(hero.width*.92,hero.height*1.24),
      release: Math.min(h*.84,hero.bottom+scroll),
      dockX:dock.left,dockY:dock.top+scroll,dockW:dock.width,dockH:dock.height,
      compact, count:compact ? 15 : 29, first:compact ? 7 : 0, end,
      approach:Math.min(h*.99, end*.26)
    };
    layoutDirty = false;
  }
  function pose(x, y, z, roll, twist, yaw, width, length, thickness) {
    return {x, y, z, roll, twist, yaw, width, length, thickness};
  }
  function ribbon(key, y, turn) {
    const g=geometry, t=key.t, a=-.56, twist=-1.02+5.72*t+turn;
    const axial=(t-.5)*1.04;
    const depth = key.black ? -.083 : 0, raised = key.black ? .032 : 0;
    const cross = depth*cos(twist)-raised*sin(twist)+.045*cos(t*tau+.4);
    const z=depth*sin(twist)+raised*cos(twist)+.07*sin(t*tau-.2);
    const scale=g.scale/(1-z*.48);
    return pose(g.heroX+(axial*cos(a)-cross*sin(a))*scale,
      g.heroY-y+(axial*sin(a)+cross*cos(a))*scale,z*scale,
      a,twist,0,(key.black ? .60 : .97)*scale*1.04/29,(key.black ? .234 : .40)*scale,(key.black ? .10 : .026)*scale);
  }
  function releasedTwist(key) { return -1.02 + 5.72*key.t + 2.95; }
  function orbit(key, journey) {
    const {w,h}=geometry;
    const left=key.t<.5, lane=left ? key.t*2 : (key.t-.5)*2;
    const phase=tau*(lane*1.20 + journey*1.62) + (left ? .45 : 2.85);
    const near=(1+sin(phase))*.5;
    const x=w*((left ? .145 : .855) + cos(phase)*(geometry.compact ? .148 : .18));
    const y=h*(-.20+lane*1.47 + .155*sin(phase) + .09*sin(journey*tau+lane*3.4));
    const width=Math.min(w*.035,29)*(.66+near*.74)*(key.black ? .64 : 1);
    const length=width*(key.black?3.8:4.6);
    return pose(x,y,(near-.5)*100, (left?-1:1)*(.51+cos(phase)*.84)+journey*.74,
      releasedTwist(key)+1.18*sin(phase), .46*sin(phase+.62),width,length,Math.max(2.8,width*.40));
  }
  function dock(key, y) {
    const g=geometry, unit=g.dockW/g.count;
    const length=g.dockH*(key.black ? .61 : 1);
    return pose(g.dockX+(key.center-g.first)*unit,g.dockY-y+length*.5,key.black?8:0,
      0,tau*Math.round(releasedTwist(key)/tau),0,unit*(key.black ? .60 : .97),length,key.black?6:5);
  }
  function transition(a, b, t) {
    if (t<=0) return a;
    if (t>=1) return b;
    return pose(mix(a.x,b.x,t),mix(a.y,b.y,t),mix(a.z,b.z,t),
      mix(a.roll,b.roll,t),mix(a.twist,b.twist,t),mix(a.yaw,b.yaw,t),
      mix(a.width,b.width,t),mix(a.length,b.length,t),mix(a.thickness,b.thickness,t));
  }
  function paint(key, p, distance) {
    // Local X spans the key, local Y its length, local Z its thickness.
    const {x,y,z}=p;
    // Include the full rotated body and its blur before culling a key.
    const reach=(p.width+p.length)/2+p.thickness+12;
    const outside=x < -reach || y < -reach || x > geometry.w+reach || y > geometry.h+reach;
    if (key.outside !== outside) {
      key.outside=outside;
      key.element.style.visibility=outside ? 'hidden' : '';
    }
    if (outside) return;
    const cr=cos(p.roll), sr=sin(p.roll), ct=cos(p.twist), st=sin(p.twist), cy=cos(p.yaw), sy=sin(p.yaw);
    const w=p.width/16, l=p.length/100, d=p.thickness/5;
    const values=[cr*cy*w,sr*cy*w,-sy*w,0,
      (cr*sy*st-sr*ct)*l,(sr*sy*st+cr*ct)*l,cy*st*l,0,
      (cr*sy*ct+sr*st)*d,(sr*sy*ct-cr*st)*d,cy*ct*d,0,0,0,0,1];
    // Focus the projected body as a whole, keeping its six faces in one 3D context.
    key.body.style.transform='matrix3d('+values.join(',')+')';
    key.element.style.transform=`translate3d(${x}px,${y}px,${z}px)`;
    const blur = Math.round(distance * (geometry.compact ? 20 : 36)) / 10;
    const opacity = Math.round(100 - 63*distance) / 100;
    if (blur !== key.blur) {
      key.blur=blur;
      key.element.style.filter=blur ? `blur(${blur}px)` : '';
    }
    if (opacity !== key.opacity) {
      key.opacity=opacity;
      key.element.style.opacity=opacity === 1 ? '' : opacity;
    }
  }
  function land() {
    if (resting) return;
    stage.classList.remove('airborne');
    stage.style.removeProperty('opacity');
    stage.style.removeProperty('--orbit-tone');
    for (const key of keys) {
      const {element,body}=key;
      key.outside=false;
      key.blur=0;
      key.opacity=1;
      element.style.removeProperty('visibility');
      body.style.removeProperty('transform');
      element.style.removeProperty('transform');
      element.style.removeProperty('filter');
      element.style.removeProperty('opacity');
    }
    stage.inert=false;
    resting=true;
  }
  // Both ends light up together and meet at the opening note, including on the shorter mobile keyboard.
  const opening = keys.find(key => key.element.classList.contains('expected'));
  let armed = true, played = false;
  function illuminate() {
    const {first,count} = geometry;
    for (const {element,center} of keys) {
      const edge = center < opening.center ? first + .5 : first + count - .5;
      const progress = clamp((center - edge) / (opening.center - edge));
      element.style.setProperty('--light-delay', Math.round(600 * progress) + 'ms');
    }
    stage.classList.add('illuminated');
    armed = false;
  }
  stage.addEventListener('click', event => {
    if (!event.target.closest('.key-action')) return;
    played = true;
    stage.classList.remove('illuminated');
  });
  function draw() {
    frame=0;
    if (document.hidden) return;
    if (layoutDirty) measure();
    const y=Math.max(0,scrollY), g=geometry;
    document.body.classList.toggle('has-flight',motion.matches);
    if (!motion.matches) {
      stage.classList.remove('illuminated');
      land();
      return;
    }
    if (y>=g.end) {
      land();
      if (armed && !played && g.dockY-y+g.dockH*.6 <= g.h) illuminate();
      return;
    }
    if (y < g.end - g.approach*.5) armed = true;
    if (resting || !stage.classList.contains('airborne')) {
      stage.classList.remove('illuminated');
      resting=false;
      stage.classList.add('airborne');
      stage.inert=true;
    }
    const exit=clamp(y/g.release), turn=smooth(exit)*2.95;
    const journey=clamp((y-g.release*.45)/(g.end-g.release*.45));
    const arrival=clamp(1-(g.end-y)/g.approach);
    const orbitWeight=smooth(exit)*(1-smooth(arrival));
    stage.style.opacity=String(1-.48*orbitWeight);
    stage.style.setProperty('--orbit-tone',Math.round(100*orbitWeight)+'%');
    for (const key of keys) {
      // The treble end unzips first; the bass locks into the keybed first.
      const peel=smooth((exit-.018-(1-key.t)*.29)/.64);
      const seat=smooth((arrival-key.t*.29)/.71);
      const traveling=orbit(key,journey);
      let p=peel===1 ? traveling : transition(ribbon(key,y,turn),traveling,peel);
      if (seat) p=transition(p,dock(key,y),seat);
      const distance = smooth((26 - traveling.z) / 76) * peel * (1-seat);
      paint(key,p,distance);
    }
  }
  function schedule() {
    if (!frame && !document.hidden) frame=requestAnimationFrame(draw);
  }
  function layout() { layoutDirty=true; schedule(); }
  addEventListener('scroll',schedule,{passive:true});
  addEventListener('resize',layout);
  addEventListener('pageshow',layout);
  document.addEventListener('visibilitychange',layout);
  motion.addEventListener('change',layout);
  const observer=new ResizeObserver(layout);
  for (const box of [document.querySelector('main'),art,bed]) observer.observe(box);
  document.fonts?.ready.then(layout);
  layout();
})();
