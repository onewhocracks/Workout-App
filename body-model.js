/* Gym Companion · original anatomical surface model, dimensions in cm.
 * A profile describes [height from crown, lateral center, half width,
 * front depth, rear depth, optional slope]. Curved sections are lofted
 * along each profile, then mirrored across the sagittal plane. */
(function () {
  'use strict';
  const TAU = 2 * Math.PI;
  const palette = {
    rest: [255, 78, 82], recovering: [255, 188, 42], ready: [58, 222, 158],
    unknown: [160, 174, 191], shell: [88, 101, 117], suit: [47, 55, 67],
    target: [255, 218, 30]
  };
  const groups = ['shell', 'suit', ...Object.keys(window.GymRecovery.MUSCLES)];
  const legs = ['quads', 'hamstrings', 'glutes', 'calves'];
  const posterior = ['upperBack', 'lowerBack', 'triceps', 'glutes', 'hamstrings', 'calves'];
  let geometry;

  function build() {
    const vertices = [], triangles = [];
    function loft(name, keys, power = 1, mirror = true, sides = 20) {
      const rows = [];
      for (let i = 0; i < keys.length - 1; i++) {
        const a = keys[Math.max(0, i - 1)], b = keys[i], c = keys[i+1], d = keys[Math.min(keys.length - 1, i + 2)];
        const steps = Math.min(5, Math.max(2, Math.ceil((c[0] - b[0]) / 2)));
        for (let j = 0; j < steps; j++) {
          const t = j / steps;
          rows.push(Array.from({length: 6}, (_, k) => {
            const start = b[k] || 0, end = c[k] || 0;
            const m = (end - (a[k] || 0)) * .46, n = ((d[k] || 0) - start) * .46;
            return start + t * (m + t * (3 * (end - start) - 2 * m - n + t * (2 * (start - end) + m + n)));
          }));
        }
      }
      rows.push(keys.at(-1));
      const curve = x => Math.sign(x) * Math.abs(x) ** power;
      const rings = rows.map(([y, x, w, f, b, slope = 0]) => Array.from({ length: sides }, (_, i) => {
        const u = curve(Math.cos(TAU * i / sides)), v = curve(Math.sin(TAU * i / sides));
        return [x + Math.max(.015, w) * u, y, (f + b) / 2 + Math.max(.015, (f - b) / 2) * v + slope * u];
      }));
      const group = groups.indexOf(name);
      for (const sign of mirror ? [-1, 1] : [1]) {
        const base = vertices.length / 7;
        rings.forEach((ring, j) => ring.forEach(([x, y, z], i) => {
          const prev = ring[(i + sides - 1) % sides], next = ring[(i + 1) % sides];
          const top = rings[Math.max(0, j-1)][i], bottom = rings[Math.min(rings.length-1, j+1)][i];
          const a = next[0]-prev[0], b = next[2]-prev[2];
          const dx = bottom[0]-top[0], dy = bottom[1]-top[1], dz = bottom[2]-top[2];
          const nx = b*dy, ny = a*dz-b*dx, nz = -a*dy;
          const length = Math.hypot(nx, ny, nz) || 1;
          vertices.push(x*sign, y, z, nx*sign/length, ny/length, nz/length, group);
          if (!j) return;
          const u = base + (j-1)*sides+i, v = base + (j-1)*sides+(i+1)%sides;
          if (sign > 0) triangles.push(u,v,u+sides, v,v+sides,u+sides);
          else triangles.push(u,u+sides,v, v,u+sides,v+sides);
        }));
      }
    }
    const center = (id, keys, power) => loft(id, keys.map(([y, ...rest]) => [y, 0, ...rest]), power, false, 32);
    // Helmet-like neutral face, mandible, neck and clavicles.
    center('shell', [[0,0,0,0],[.8,3.8,4.8,-4.6],[3.5,6.75,8,-8],[7.5,7.6,9.2,-9.4],[10.4,7.3,9.6,-9.3],[12,7,9,-8.6],[14,6.9,9.1,-7.4],[17.6,5.9,8.6,-4.9],[20,4.1,8.9,.9],[21.3,2.3,8.2,5.4],[21.7,0,6.7,6.7]],.86);
    loft('shell',[[10.2,7,0,0,0],[11.3,7.6,.95,1.9,-1.9],[14.8,7.4,.83,1.7,-1.2],[16.2,7,0,.4,.4]]);
    center('shell', [[12,3,4,-4],[18,5.6,5.3,-7],[24,5.8,5.6,-7.5],[29,8.7,6.4,-8.7],[34,14,7,-9],[38,0,0,0]]);
    loft('shell',[[17,6,0,0,0],[21,5.25,.82,4.6,1.5],[27,3.6,1,6.3,3.5],[31,1,0,7,7]]);
    // Rib cage, waist and fitted shorts.
    center('shell',[[25.5,5,3,-5],[29,15.5,6.5,-8],[33,20.2,8.4,-9],[40,20,10,-10],[48,18.3,10.4,-10],[55,16.3,9.9,-9.3],[63,14.2,9,-8],[70,13.75,9.6,-8.4],[78,15.7,9.5,-9],[84,15,8,-9],[90,9,5,-6],[94,0,-1,-1]],.91);
    center('suit',[[74,13,8.9,-8],[75.4,15.8,10,-9.7],[78,16.1,10.4,-10],[85,17.6,10.2,-10.8],[89,16.3,10.2,-10],[94.5,8.6,9,-6],[97,2.5,6,0],[97.4,0,3,3]],.86);
    // Fan-shaped pecs, serratus, external obliques and rectus abdominis.
    loft('chest',[[30.7,14,0,6.7,6.7],[31.8,11.1,6.3,9,4,-1],[34.5,10.4,9.5,11.4,4.3,-1.65],[39,9,8.6,13.5,6,-1],[44.6,8.7,8.2,13.75,7.3,-1.5],[47,7.7,7.2,13.4,8.5,-1.4],[48.5,6.4,5.7,12.6,9.1,-.6],[49.2,5.8,2,11.4,10.1],[49.4,5,0,10.5,10.5]],.72);
    for(let i=0;i<3;i++) {
      const y=46+i*4.2, x=16-i*1.18;
      loft('core',[[y,x,0,5,5],[y+2,x-1,1.9,8.8,4.3,-1.4],[y+5.5,x-3.8,2.6,9.7,5.1,-1.25],[y+9,x-6.9,0,8,8]]);
    }
    loft('core',[[54,15,0,2,2],[60,12,3.9,8.4,-2,-2.5],[66,11,3.7,9.2,-1,-2],[70,11.15,4.1,9.3,-1.6,-2],[74,10.2,4.45,9.6,2,-1.9],[79,7,0,8,8]],.91);
    for (const [y,h,w,z] of [[48,6.4,4.2,12.4],[54,6.4,4.1,12.1],[60.2,6.3,3.75,11.6],[66.5,11.6,3.52,11.2]]) {
      loft('core',[[y,w,0,9,9],[y+.85,w+.3,w*.93,z-1,8,-.4],[y+h*.45,w+.26,w,z,7.8,-.45],[y+h*.84,w+.1,w*.93,z-.44,8,-.63],[y+h,w+.2,0,9,9]],.81);
    }
    // Trapezius, infraspinatus, lats, lumbar columns and gluteals.
    loft('upperBack',[[18,4,0,-4,-4],[23,4,2.7,-3,-7.5,.7],[27,6.3,5.9,0,-9.5,1],[30,9.1,8.9,1,-10.1,2.1],[33.5,8.6,8.35,-3,-11.2,2],[38,5.7,5.35,-6.5,-12.4,.9],[47,3.45,3.2,-7,-12,.3],[54,1,0,-9,-9]],.86);
    loft('upperBack',[[31,16,0,-6,-6],[34.5,15,4,-4,-9.5,1],[39,13.3,6,-5,-11.84,1.3],[44,10.6,4.65,-7.2,-11.94,.4],[48,6,0,-9,-9]]);
    loft('upperBack',[[37.7,19,0,-3,-3],[42.2,16.9,4,1.6,-8.7,2],[46.2,13.9,6.4,2.5,-11.3,2.6],[51,12.6,6.6,1,-11.57,2.1],[59,10,5.8,-1.4,-10.3,1.65],[65,8.3,4.4,-3.6,-9,1.5],[70,5,0,-7,-7]],.83);
    loft('lowerBack',[[45,4.6,0,-9,-9],[53,3.6,3,-6,-11.4,.25],[63,3.4,3.1,-6,-10,.4],[72,4.1,3.8,-5,-10.5,1],[80,1.9,0,-8,-8]]);
    loft('glutes',[[73,13,0,-5,-5],[77,11.4,5,-1,-10.4,1.3],[82,9,8.4,0,-13.1,1.1],[88.7,9.3,9.1,0,-14.7,1.5],[93.1,8.8,8.4,-2,-13,1],[96,8.1,6.7,-2,-10,.7],[97,7.2,0,-6,-6]],.83);
    // Humerus, three-dimensional shoulder cap and the front and rear arm compartments.
    loft('shell',[[32,19,0,0,0],[36,21.5,5.7,5.4,-5.7],[43,23,5.1,4.2,-5.7],[55,26,4.4,3.3,-5.7],[61,27.2,4.1,2.7,-5.8],[65,28.1,4.16,3.3,-5],[75,31,3.5,4.2,-3.3],[88,34.7,2.6,5,-.5],[91,35,0,2,2]]);
    loft('shoulders',[[29.4,18,0,-2,-2],[30.9,20.8,4.6,5.8,-6.7],[34,22,6.3,8.3,-8.4],[38.5,23.35,6.4,8,-8.2],[42.4,24.9,4.9,5.4,-7.3],[46.8,26.6,2.7,1.8,-4.5],[49.5,27.1,0,-1,-1]],.91);
    loft('biceps',[[38.7,21,0,3,3],[43.5,22.9,3.7,6,-.6],[50.4,24.3,4.77,7.6,-1.9,-.75],[55.5,25.25,4.12,6.2,-2.5,-.9],[59.3,25.6,2.4,3.97,-1],[63.8,27,0,1,1]]);
    loft('triceps',[[36.8,20,0,-4,-4],[43,22.1,4.6,0,-8.2],[49.3,24.2,5.75,.6,-9.1,.3],[54.4,25.9,5,-.2,-8.75],[59.8,27.2,3.45,-1,-6.8],[64,28,0,-3,-3]]);
    loft('forearms',[[53.8,29.1,0,-2,-2],[60.6,30.5,2.4,3,-3.7],[65.9,29.7,5,5.58,-5.4],[70.5,30.94,4.82,5.5,-4.8],[79,33.2,3.5,5.3,-2.1],[86.8,34.3,2.7,5,-.5],[89,35,0,2,2]]);
    loft('forearms',[[58.8,25,0,0,0],[64,26.1,2.5,3.8,-4.4],[68.6,27.11,2.72,4.8,-4],[78,31.6,1.7,4.8,-2],[85.2,34,0,2,2]]);
    // Hands with a thumb and individually tapered fingers.
    loft('shell',[[85,34.6,0,2,2],[87,34.8,2.58,4.9,-.55],[91,35.4,3.02,6.4,-.75],[95,36,3.2,6.7,-1.2],[98.4,36,2.81,6.39,-.5],[99.6,36,0,3,3]],.79);
    loft('shell',[[90,34,0,5,5],[92,33.3,1.6,7.55,4],[96,32.6,1.25,9,5.9],[99,32.5,.96,9.6,7.2],[100,32.6,0,8.2,8.2]]);
    for (let i=0;i<4;i++) {
      const x=34.3+i*1.22, z=5.68-i*1.63, y=[105,106,105,103.3][i];
      loft('shell',[[96,x,0,z,z],[97.8,x,1.02,z+.91,z-1],[101,x+.2,.88,z+.87,z-.81],[y-1,x-.52,.78,z+.69,z-.66],[y,x-1,0,z,z]],.88,true,10);
    }
    // Thighs. Several individually profiled heads keep the knee and hip transitions distinct.
    loft('shell',[[81,9,0,0,0],[87,9.3,8.85,9,-9],[100,10.6,9.2,9.2,-9],[114,11.1,7.5,8.2,-7],[124,11.7,5.52,7.7,-4.5],[129,12,5.7,7.4,-4.6],[137,12.45,5,5.2,-5],[145,13,4.5,3.38,-6],[162,13.6,3.18,2,-5.4],[172,14,3.36,2.3,-5.5],[176,14,0,-1,-1]]);
    loft('suit',[[80,9,0,0,0],[85,9.6,8.64,10.2,-9],[91,9.5,9.62,11.11,-9.7],[96,9.85,9.98,11.32,-10.05],[98,10,9.96,11.33,-10.3],[100,10,7,8,-7],[101,10,0,0,0]],.9);
    loft('quads',[[90,15,0,3,3],[96,15.3,4.2,6.61,-5,-1.4],[102.8,15,5.69,8.53,-4.65,-1.4],[111,15.1,5.18,8.2,-4,-1.5],[118,15.4,3.81,6.8,-2,-1.5],[123,14.5,2.18,5.4,0],[126,13,0,3,3]]);
    loft('quads',[[91,11,0,6,6],[97,11.7,4,10.73,4],[103.5,11.9,5.38,12,4,-.6],[112.5,11.55,4.4,10.9,3],[119,11.63,3.25,9,4],[125.3,12,0,7,7]]);
    loft('quads',[[96,4,0,4,4],[102.5,5.3,4.44,9.4,-1,1],[110,5.7,3.78,9.43,-.4,1],[118,6.86,3.95,9.66,1.2,1],[122,7.81,3.43,9.3,4,.5],[125,9,0,6,6]]);
    loft('hamstrings',[[91,14,0,-4,-4],[96.5,14.65,4.92,0,-8,1],[104.4,14.6,5.76,1,-10.47,1],[114,14,5,0,-8.7,.5],[124,15.3,2.2,0,-4.3],[129,16,0,-2,-2]]);
    loft('hamstrings',[[92,6,0,-6,-6],[97,5.8,4.7,1,-9.45,-1],[104,6.35,5.2,1,-10.15,-.7],[112,6.96,4.5,1,-8.6,-.5],[119.7,8,3.25,0,-6.7],[127,9,0,-2,-2]]);
    loft('shell',[[122,12,0,6,6],[125,12,3.6,8.8,3],[129.8,12.2,3.35,8.37,4],[134.6,12,0,5,5]],.83);
    loft('calves',[[128,15,0,-2,-2],[134,15,3.4,1,-7],[141.5,15.2,4.64,0,-10],[148,15.8,3.72,-1,-9.4],[159,14.3,1.82,-2,-6.5],[168,14,0,-4,-4]]);
    loft('calves',[[129,10,0,-2,-2],[134,10,3.38,0,-6],[141,9.7,4.09,1,-10.9],[146,10.1,4.1,0,-10.4],[152,11.4,2.55,0,-8.5],[161,13.5,0,-5,-5]]);
    loft('calves',[[130,16,0,2,2],[136.3,15.63,3.18,4.61,-3,-1],[144,15.4,3.82,4,-4,-1],[153,15,2.87,3,-3,-.6],[165,14,0,1,1]]);
    loft('suit',[[165,14,0,-2,-2],[167,14,3.41,2.6,-5.8],[170,14,3.95,4.4,-6.9],[174,14.45,4.4,10.5,-7.1],[176.4,15.3,5.03,14.92,-7],[179.5,15.2,5.14,15.3,-7.06],[180,15.2,0,3,3]],.72);
    return { vertices: new Float32Array(vertices), triangles: new Uint32Array(triangles) };
  }
  // A depth buffer also doubles as our hit map. Render only on interaction or change.
  // Interpolating normals per pixel keeps shading smooth without a WebGL dependency.
  function raster(canvas) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const {vertices: v, triangles: t} = geometry ??= build();
    const points = new Float32Array(v.length);
    let pixels, depth, ids, normals, w, h;
    function draw({angle, zoom, statuses, selection, motion, preview}) {
      const width=canvas.clientWidth, height=canvas.clientHeight;
      if (!width || !height) return;
      const scale = Math.min(Math.max(1.5, window.devicePixelRatio || 1), motion ? 1 : preview ? 1.75 : 2.5, Math.sqrt((preview?200000:620000) / (width * height)));
      w=Math.round(width*scale); h=Math.round(height*scale);
      if (!pixels || pixels.width!==w || pixels.height!==h) {
        canvas.width=w; canvas.height=h;
        pixels=ctx.createImageData(w,h);
        depth=new Float32Array(w*h); ids=new Uint8Array(w*h);
        normals=new Float32Array(w*h*3);
      } else pixels.data.fill(0);
      depth.fill(-1000); ids.fill(0);
      const c=Math.cos(angle), s=Math.sin(angle);
      const [cy, extent, across] = zoom==='upper' ? [47,101,79] : zoom==='lower' ? [127,115,61] : [90,191,86];
      const size=Math.min(w/across,h/extent), center=h/2-cy*size;
      for(let i=0;i<v.length;i+=7){
        points[i]=w*.5+(v[i]*c+v[i+2]*s)*size;
        points[i+1]=center+v[i+1]*size;
        points[i+2]=v[i+2]*c-v[i]*s;
        points[i+3]=v[i+3]*c+v[i+5]*s;
        points[i+4]=v[i+4];
        points[i+5]=v[i+5]*c-v[i+3]*s;
      }
      for(let i=0;i<t.length;i+=3) {
        const a=t[i]*7, b=t[i+1]*7, d=t[i+2]*7;
        const x=points[a], y=points[a+1], bx=points[b]-x, by=points[b+1]-y, dx=points[d]-x, dy=points[d+1]-y;
        const det=bx*dy-by*dx;
        if(det>=-.0001)continue;
        const minX=Math.max(0,Math.ceil(x+Math.min(0,bx,dx))), maxX=Math.min(w-1,Math.floor(x+Math.max(0,bx,dx)));
        const minY=Math.max(0,Math.ceil(y+Math.min(0,by,dy))), maxY=Math.min(h-1,Math.floor(y+Math.max(0,by,dy)));
        const du=dy/det, dv=-by/det;
        for(let py=minY;py<=maxY;py++) {
          let u=((minX-x)*dy-(py-y)*dx)/det, f=((py-y)*bx-(minX-x)*by)/det;
          for(let px=minX;px<=maxX;px++,u+=du,f+=dv){
            const g=1-u-f;
            if(g<-.00001||u<-.00001||f<-.00001)continue;
            const k=py*w+px, z=g*points[a+2]+u*points[b+2]+f*points[d+2];
            if(depth[k]>=z)continue;
            depth[k]=z;
            ids[k]=v[a+6]+1;
            for(let m=0;m<3;m++)normals[k*3+m]=g*points[a+3+m]+u*points[b+3+m]+f*points[d+3+m];
          }
        }
      }
      const colors=groups.map((id,i)=>i<2?palette[id]:palette[statuses[id]]||palette.unknown);
      const data=pixels.data, selected=groups.indexOf(selection)+1;
      const edge=Math.max(1,Math.round(scale*1.15)), step=Math.max(1,Math.round(size*1.75));
      const neighbors=[-step,step,-w*step,w*step];
      for(let k=0;k<ids.length;k++) {
        const id=ids[k];
        if(!id) continue;
        const rgb=colors[id-1], p=k*4;
        const active=id===selected;
        const boundary=active && (ids[k-edge]!==id||ids[k+edge]!==id||ids[k-w*edge]!==id||ids[k+w*edge]!==id);
        let x=normals[3*k], y=normals[3*k+1], z=normals[3*k+2];
        const inv=1/Math.sqrt(x*x+y*y+z*z+.00001);
        x*=inv; y*=inv; z=Math.max(0,z*inv);
        let occlusion=0;
        for(let j=0;j<4;j++){
          const dz=depth[k+neighbors[j]]-depth[k];
          if(dz>1.4)occlusion+=Math.min(.145,(dz-1.4)*.055);
        }
        const key=Math.max(0,-x*.48-y*.66+z*.58);
        const rim=(1-z)**3, fill=Math.max(0,x*.86-y*.27+z*.24);
        const shine=Math.max(0,-x*.36-y*.47+z*.8)**17;
        const value=(.33+key*.69+fill*.24+(active ? .14 : 0))*(1-occlusion);
        const spec=(shine*46+rim*69+fill**7*43)*(1-occlusion);
        for(let j=0;j<3;j++){
          const photon=rgb[j]*value+spec*(.86+.09*j);
          data[p+j]=boundary ? [.98,.87,.36][j]*255 : photon;
        }
        data[p+3]=255;
      }
      ctx.putImageData(pixels,0,0);
    }
    function pick(x,y) {
      if (!ids) return;
      // A small tolerance helps a fingertip on a narrow forearm or calf.
      const cx=Math.round(x*w/canvas.clientWidth),cy=Math.round(y*h/canvas.clientHeight);
      const radius=Math.ceil(8*w/canvas.clientWidth);
      let chosen, distance=radius**2+1;
      for(let i=-radius;i<=radius;i++)for(let j=-radius;j<=radius;j++){
        const d=i*i+j*j;
        if(d>=distance||cx+i<0||cx+i>=w)continue;
        const id=ids[(cy+j)*w+cx+i];
        if(id>2){distance=d;chosen=groups[id-1]}
      }
      return chosen;
    }
    return {draw,pick};
  }

  // Small static renders share geometry with the interactive viewer.
  function thumbnail(canvas, statuses, zoom='full', angle=-.33) {
    raster(canvas)?.draw({angle,zoom,statuses,preview:true});
  }
  function mount(canvas, onSelect, onView = () => {}) {
    const renderer=raster(canvas);
    const state={angle:0,zoom:'full',selection:null,statuses:{}};
    const events=new AbortController();
    let drag, frame;
    function draw(motion=false) {
      renderer?.draw({...state, motion});
      const direction=Math.cos(state.angle);
      onView(state.zoom,direction>.95?'front':direction<-.95?'back':'side');
    }
    function stop() { cancelAnimationFrame(frame); frame=undefined; }
    function face(target) {
      stop();
      const start=state.angle, delta=Math.atan2(Math.sin(target-start),Math.cos(target-start));
      const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if(reduced || Math.abs(delta)<.04){state.angle=target;draw();return}
      const begin=performance.now();
      function move(time) {
        const pct=Math.max(0,Math.min(1,(time-begin)/300));
        state.angle=start+delta*(1-(1-pct)**3);
        draw(pct<1);
        frame=pct<1?requestAnimationFrame(move):undefined;
      }
      frame=requestAnimationFrame(move);
    }
    function rotate(view) {
      if(['full','upper','lower'].includes(view)){state.zoom=view;draw();return}
      face(view==='front'?0:view==='back'?Math.PI:state.angle+(view==='left'?-.52:.52));
    }
    function listen(type, handler) {canvas.addEventListener(type, handler, {signal:events.signal})}
    listen('pointerdown', event => {
      if(!event.isPrimary||event.button!==0)return;
      stop();
      drag={x:event.clientX,y:event.clientY,angle:state.angle,moved:false};
      canvas.setPointerCapture(event.pointerId);
    });
    listen('pointermove',event=>{
      if(!drag||!event.isPrimary)return;
      const delta=event.clientX-drag.x;
      if(Math.abs(delta)>4)drag.moved=true;
      if(!drag.moved)return;
      state.angle=drag.angle+delta*TAU/Math.max(canvas.clientWidth,1);
      if(!frame)frame=requestAnimationFrame(()=>{frame=undefined;draw(true)});
    });
    listen('pointerup',event=>{
      if(!drag||!event.isPrimary)return;
      const tap=!drag.moved&&Math.abs(event.clientY-drag.y)<8;
      drag=null;
      stop();
      if(tap){
        const bounds=canvas.getBoundingClientRect();
        const id=renderer?.pick(event.clientX-bounds.left,event.clientY-bounds.top);
        if(id){onSelect(id);return}
      }
      draw();
    });
    listen('pointercancel',()=>{if(drag){drag=null;stop();draw()}});
    listen('keydown',event=>{
      const view={ArrowLeft:'left',ArrowRight:'right',Home:'front',End:'back'}[event.key];
      if(view){event.preventDefault();rotate(view)}
    });
    const observer=new ResizeObserver(()=>draw());
    observer.observe(canvas);
    return {
      update(id,statuses,reveal=false) {
        state.selection=id;state.statuses=statuses;
        if(!reveal){draw();return}
        if(state.zoom!=='full')state.zoom=legs.includes(id)?'lower':'upper';
        face(posterior.includes(id)?Math.PI:0);
      },
      rotate,
      destroy(){stop();observer.disconnect();events.abort()}
    };
  }
  window.GymBodyModel = { mount, thumbnail };
})();
