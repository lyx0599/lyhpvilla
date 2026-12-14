// Run at the repository root with node scripts/generate-unit02-dimensions.mjs.
// --preview DIR writes a clearly marked proof to a temporary directory.
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve, join, relative } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';

const source = 'data/default-workspace.json';
const raw = readFileSync(source);
const data = JSON.parse(raw);
const sha = createHash('sha256').update(raw).digest('hex');
const target = 'UNIT02-20261214-FOUR-FLOOR-DIMENSIONS';
const revision = data.defaultWorkspaceRevision;
const args = process.argv.slice(2);
const preview = args.length === 2 && args[0] === '--preview';
if (args.length && !preview) throw Error('Usage: node scripts/generate-unit02-dimensions.mjs [--preview DIR]');
const out = resolve(preview ? args[1] : 'public/unit02-dimensions');
if (preview && !/^\/(?:private\/)?(?:tmp|var\/folders)\//.test(out) &&
    relative(tmpdir(),out).startsWith('..')) throw Error('Use a temporary directory for previews');
if (!preview && revision !== target) throw Error('Expected defaultWorkspaceRevision ' + target + ', got ' + revision);
const xml = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const ink='#253b3d', soft='#536966', paper='#fcfbf7', wall='#37494a', sea='#197678', clay='#ac512d', fine='#98aaa4';
const n = x => Math.round(x*100)/100;
const vec = p => [p.x,p.y];
const add = ([x,y],[u,v],r=1) => [x+r*u,y+r*v];
const normal = ([x,y]) => [-y,x];
const point = a => a.map(n).join(',');
const bounds = pts => [Math.min(...pts.map(p=>p[0])), Math.min(...pts.map(p=>p[1])), Math.max(...pts.map(p=>p[0])), Math.max(...pts.map(p=>p[1]))];
function axis(w) {
  const a=vec(w.start), b=vec(w.end), dx=b[0]-a[0], dy=b[1]-a[1], length=Math.hypot(dx,dy);
  if (!length || Math.min(Math.abs(dx),Math.abs(dy))>0.1) throw Error('Expected positive orthogonal segment '+w.id);
  const u=[dx/length,dy/length];
  return {a,b,length,u,v:normal(u),at:t=>add(a,u,t)};
}
function sheet(floor) {
  const f=data.houseStructuresByFloor[floor], first=floor==='1F', content=[], labels=[], occupied=[];
  const push = s=>content.push(s);
  const line=(a,b,c=ink,w=12,extra='')=>push(`<line x1="${n(a[0])}" y1="${n(a[1])}" x2="${n(b[0])}" y2="${n(b[1])}" stroke="${c}" stroke-width="${w}" ${extra}/>`);
  const poly=(ps,c,edge='none',width=8)=>push(`<polygon points="${ps.map(point).join(' ')}" fill="${c}" stroke="${edge}" stroke-width="${width}"/>`);
  const rect=(x,y,w,h,color,r=0)=>push(`<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${r}" fill="${color}"/>`);
  const text=([x,y],s,size=158,c=ink,weight=500,align='middle',attrs='')=>push(`<text x="${n(x)}" y="${n(y)}" text-anchor="${align}" font-size="${size}" fill="${c}" font-weight="${weight}" dominant-baseline="central" ${attrs}>${xml(s)}</text>`);
  const group=(id,attrs='')=>push(`<g id="${xml(id)}" ${attrs}>`);
  const end=()=>push('</g>');
  const corners=f.walls.flatMap(w=>[vec(w.start),vec(w.end)]);
  const [L,T,R,B]=bounds(corners);
  const outdoor=first?[]:f.outdoors.filter(o=>o.outdoorType==='balcony'||o.id.includes('BALCONY'));
  const openings = [...f.doors,...f.windows,...f.bayWindows];
  const walls=new Map(f.walls.map(w=>[w.id,{...w,...axis(w),holes:[]}]));
  for(const o of openings) {
    const w=walls.get(o.hostId||o.wallId);
    if(!w || !(o.width>0) || !Number.isFinite(o.positionOnWall))throw Error('Invalid host or opening '+o.id);
    const t=o.positionOnWall*w.length, lo=t-o.width/2,hi=t+o.width/2;
    if(lo<-.5||hi>w.length+.5)console.warn(o.id,'opening extends beyond axis',lo,hi,w.length);
    w.holes.push({o,t,lo,hi,door:f.doors.includes(o),bay:f.bayWindows.includes(o)});
  }
  const faces=[...walls.values()].flatMap(w=>w.holes.filter(h=>h.bay).map(h=>({wall:w,h})));
  const outer=(w,p)=> {
    const mid=[(L+R)/2,(T+B)/2];
    return (p[0]-mid[0])*w.v[0]+(p[1]-mid[1])*w.v[1]>0?w.v:w.v.map(x=>-x);
  };
  const floorPts=outdoor.flatMap(o=>o.polygon.map(vec));
  for (const {wall:w,h} of faces)floorPts.push(add(w.at(h.t),outer(w,w.at(h.t)),h.o.depth+w.thickness/2));
  for(const w of walls.values())if(Math.abs(w.a[1]-T)<1&&Math.abs(w.b[1]-T)<1)
    for(const h of w.holes)if(h.door&&h.o.operation==='swing')floorPts.push([0,T-h.o.width]);
  const top=Math.min(T-160,...floorPts.map(p=>p[1])), bottom=Math.max(B+160,...floorPts.map(p=>p[1]));
  const x0=L-1450,x1=R+1450,y0=top-2400,y1=bottom+2340,W=x1-x0,H=y1-y0;
  const dims=first?'一层':'二层';
  const metadata={source,revision,modelSha256:sha,floor,unit:'mm',preview,scope:'建筑平面图测复核，非施工图'};
  push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${[x0,y0,W,H].map(n).join(' ')}" width="1800" height="${Math.round(1800*H/W)}" role="img" aria-labelledby="title desc">
  <title id="title">02 户 · ${dims}建筑平面</title><desc id="desc">北上东右，轴线尺寸及洞口宽度以毫米表示。图测复核，非施工图。</desc>
  <metadata>${xml(JSON.stringify(metadata))}</metadata>
  <style>text{font-family:"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif;font-variant-numeric:tabular-nums}</style>`);
  rect(x0,y0,W,H,paper);
  text([x0+390,y0+465],`林屿湖畔    /    02 户    ·    建筑核尺`,168,sea,600,'start');
  text([x0+380,y0+960],dims+'平面',398,ink,650,'start');
  text([x1-1200,y0+965],preview?'旧数据试绘    /    图测 · 非施工图':'图测复核    /    非施工图',180,clay,600,'end');
  const ax=x1-690;
  text([ax,y0+390],'北',166,ink,600);
  poly([[ax,y0+565],[ax-155,y0+1090],[ax,y0+976],[ax+155,y0+1090]],ink);
  poly([[ax,y0+650],[ax,y0+944],[ax+106,y0+1030]],paper);
  line([x0+390,y0+1335],[x1-390,y0+1335],fine,9);
  for(const room of f.rooms) {
    group(room.id);
    const fill=/卫/.test(room.name)?'#e4efed':/厨房|玄关|走廊|楼梯/.test(room.name)?'#f0f0e9':'#f6f1e7';
    poly(room.boundary.map(vec),fill);
    end();
  }
  for(const [i,z] of outdoor.entries()){
    const pts=z.polygon.map(vec),[a,b,c,d]=bounds(pts);
    group(z.id);poly(pts,'#e8f1ec');text([(a+c)/2,(b+d)/2+90],`阳台 ${i+1}`,190,soft);end();
  }
  if(outdoor.length)for(const z of f.fences) {
    const a=vec(z.start),b=vec(z.end);
    group(z.id);line(a,b,sea,z.thickness);line(a,b,paper,z.thickness*.56);end();
  }
  // The opening and landing are separate model objects. Break lines are not floor boundaries.
  for(const v of data.stairOpenings.filter(z=>z.floorId===floor)){
    group(v.id);poly(v.polygon.map(vec),'#e3e8e5',fine,12);
    for(const e of v.guardEdges||[])line(vec(e.start),vec(e.end),sea,22);
    end();
  }
  const landings=new Set();
  for(const st of f.stairs){
    const {a,b,u,v,at,length}=axis(st),half=st.width/2;
    group(st.id);poly([add(a,v,half),add(b,v,half),add(b,v,-half),add(a,v,-half)],'#f6f7f3',soft,13);
    for(let i=1;i<st.stepCount;i++){
      const p=at(length*i/st.stepCount);line(add(p,v,half),add(p,v,-half),fine,10);
    }
    const land=data.stairLandings.find(l=>l.id===st.landingId);
    const key=JSON.stringify(land?.polygon);
    if(land&&!landings.has(key)){
      landings.add(key);poly(land.polygon.map(vec),'#ecede7',fine,12);
    }
    const mid=at(length*.5),dir=(st.direction==='up'?'上':'下')+(st.connectedToFloorId||'');
    line(at(length*.08),at(length*.91),sea,19);
    poly([at(length*.93),add(at(length*.93-105),v,55),add(at(length*.93-105),v,-55)],sea);
    rect(mid[0]-174,mid[1]-107,348,214,paper,58);text(mid,dir,138,sea,600);
    end();
  }
  const tag=(s,p,dir,size=143,color=sea)=>labels.push({s,p,dir,size,color});
  function block(ps) {occupied.push(bounds(ps));}
  function wallLine(w,i,j){
    if(j<=i)return;
    const a=w.at(i),b=w.at(j),h=w.thickness/2;
    line(a,b,wall,w.thickness);
    block([add(a,w.v,h),add(a,w.v,-h),add(b,w.v,h),add(b,w.v,-h)]);
  }
  for(const w of walls.values()){
    group(w.id);
    let edge=-w.thickness/2;
    for(const h of w.holes.sort((a,b)=>a.lo-b.lo)){
      wallLine(w,edge,h.lo);
      edge=Math.max(edge,h.hi);
    }
    wallLine(w,edge,w.length+w.thickness/2);end();
  }
  for(const w of walls.values()) for(const h of w.holes){
    const {o,lo,hi,t,door,bay}=h;
    const a=w.at(lo),b=w.at(hi),p=w.at(t),v=w.v;
    const outerV=outer(w,p), labelDir=outerV.map(k=>-k);
    const sibling=w.holes.find(j=>j!==h&&!j.door&&j.bay!==bay&&Math.min(j.hi,hi)-Math.max(j.lo,lo)>Math.min(j.o.width,o.width)*.55);
    if(!door&&!bay&&sibling)continue;
    group(o.id,`data-width="${o.width}"${sibling?' data-paired="'+xml(sibling.o.id)+'"':''}`);
    if(door){
      const open=o.material==='none'||o.visual?.style==='openPassage'||o.visual?.leafCount===0;
      const id=o.id, entry=id==='D-1F-007',wc=id==='D-1F-005';
      if(open)line(a,b,fine,11,'stroke-dasharray="44 34"');
      else if(o.operation==='sliding'){
        for(const k of [-1,1]){
          const q=add(w.at(t-k*54),v,k*31),r=add(k<0?a:b,v,k*31);
          line(r,q,sea,38);line(r,q,paper,13);
        }
      } else {
        const side=o.openDirection||'leftIn';
        const dir=side.endsWith('Out')?-1:1;
        let normalV=v.map(x=>x*dir);
        if(entry)normalV=[1,0];
        if(wc)normalV=[0,-1];
        if(id==='D-1F-003')normalV=[0,dir];
        if(id==='D-1F-002'||id==='D-2F-006')normalV=[0,-dir];
        if(id==='D-2F-003')normalV=[0,dir];
        const double=o.visual?.leafCount===2;
        const main=entry&&double ? (o.visual.primaryLeafWidthMm||0) : 0;
        if(main)line(a,add(b,w.u,-main),clay,32);
        const startHinge=wc?a[0]>b[0]:side.startsWith('left');
        for(const start of main?[false]:double?[true,false]:[startHinge]){
          const hinge=start?a:b,closed=main?add(b,w.u,-main):double?p:start?b:a;
          const len=main||o.width/(double?2:1),tip=add(hinge,normalV,len);
          const cross=(closed[0]-hinge[0])*normalV[1]-(closed[1]-hinge[1])*normalV[0];
          push(`<path d="M${point(closed)} A${n(len)} ${n(len)} 0 0 ${cross>0?1:0} ${point(tip)}" fill="none" stroke="${clay}" stroke-width="12" stroke-dasharray="46 25"/>`);
          line(hinge,tip,clay,32);
          block([hinge,tip,closed]);
        }
      }
      const word=entry?'东入户':wc?'卫门':id==='D-1F-002'?'南院门':open?'开放':o.operation==='sliding'?'移门':'门';
      tag(word+' '+Math.round(o.width),p,entry?[-1,0]:id==='D-2F-008'?[1,0]:wc?[0,1]:labelDir,152,clay);
    }else{
      const glass=(l,r)=>{line(l,r,sea,67);line(l,r,paper,39);line(l,r,sea,9);};
      const depth=o.depth||o.sillDepthMm||o.windowSillDepthMm||0;
      if(bay&&depth>0){
        const z=w.thickness/2+depth,aa=add(a,outerV,z),bb=add(b,outerV,z);
        poly([a,b,bb,aa],'#d4e9e5',sea,14);glass(aa,bb);
        for(const e of [a,b])line(e,add(e,outerV,z),sea,20);
        line(a,b,sea,13);
        for(const fraction of [1/3,2/3]){
          const q=add(aa,w.u,o.width*fraction);line(add(q,outerV,-47),add(q,outerV,47),sea,18);
        }
      } else {
        glass(a,b);
        if(w.u[0]!==0&&outerV[1]<0){
          const sill=w.thickness/2+depth;
          line(add(a,labelDir,sill),add(b,labelDir,sill),sea,17);
        }
      }
      const north=p[1]<T+1000;
      const width=Math.round(sibling?sibling.o.width:o.width);
      const label=bay&&sibling&&north?'窗台':bay?'飘窗':north&&first&&p[0]>R-4300?'北窗台':north?'北窗':'窗';
      const suffix=bay&&(!sibling||Math.abs(o.width-width)<1)?'×'+Math.round(depth):'';
      tag(label+' '+width+suffix,p,labelDir,151);
    }
    end();
  }
  // Room labels follow the polygon, using local positions for stepped rooms.
  for(const rm of f.rooms){
    const [a,b,c,d]=bounds(rm.boundary.map(vec));
    const [fx,fy]=({'ROOM-1F-005':[.44,.51],'ROOM-1F-001':[.51,.45],'ROOM-1F-003':[.5,.42],
      'ROOM-2F-006':[.46,.57],'ROOM-2F-007':[.49,.52],'ROOM-2F-001':[.5,.43]})[rm.id]||[.5,.5];
    if(rm.name.includes('楼梯'))continue;
    const x=a+(c-a)*fx,y=b+(d-b)*fy,size=rm.name.includes('走廊')?167:211;
    text([x,y],rm.name,size,ink,600);
    const half=rm.name.length*size*.52;
    occupied.push([x-half-28,y-size*.6,x+half+28,y+size*.6]);
  }
  for(const {s,p,dir,size,color} of labels){
    const width=[...s].reduce((len,c)=>len+size*(c.charCodeAt(0)>255?1:.59),0)+82;
    let best, score=Infinity;
    for(const flip of [1,-1])for(const distance of [285,430,610,815,1030])for(const shift of [0,260,-260,480,-480]){
      const q=add(add(p,dir,flip*(distance+(dir[0]?width/2-75:0))),normal(dir),shift);
      const [x,y]=q,box=[x-width/2,y-size*.72,x+width/2,y+size*.72];
      const cost=distance+Math.abs(shift)*.62+(flip<0?85:0)+
        occupied.filter(([l,t,r,b])=>l<box[2]+22&&r>box[0]-22&&t<box[3]+22&&b>box[1]-22).length*5000+
        ((box[0]<L-360||box[1]<top-125||box[2]>R+360||box[3]>bottom+130)?9000:0);
      if(cost<score){best={x,y,box,shift,distance};score=cost;}
    }
    const {x,y,box,shift,distance}=best;
    if(score>=5000)console.warn(floor,'check label',s);
    if(shift||distance>=610)line(p,[x,y],color,7);
    occupied.push(box);
    rect(box[0],box[1],width,size*1.44,paper,40);text([x,y],s,size,color,550);
  }
  function dim(i,values,baseline){
    const pt=(a,b)=>i?[b,a]:[a,b];
    const coords=[...new Set(values)].sort((a,b)=>a-b);
    line(pt(coords[0],baseline),pt(coords.at(-1),baseline),fine,10);
    coords.forEach((a,j)=>{
      line(pt(a,baseline-65),pt(a,baseline+65),soft,11);
      line(pt(a-37,baseline+37),pt(a+37,baseline-37),soft,11);
      if(!j)return;
      const len=a-coords[j-1],q=pt(a-len/2,baseline);
      if(len<470)return;
      const sz=len<720?119:158;
      const w=sz*.61*String(Math.round(len)).length+70;
      rect(q[0]-(i?110:w/2),q[1]-(i?w/2:110),i?220:w,i?w:220,paper);
      text(q,Math.round(len),sz,ink,550,'middle',i?`transform="rotate(-90 ${point(q)})"`:'');
    });
  }
  const active=[...walls.values()];
  const chain=(i,edge)=>active.filter(w=>Math.abs(w.u[1-i])>.99&&
    Math.min(w.a[1-i],w.b[1-i])<=edge+1&&Math.max(w.a[1-i],w.b[1-i])>=edge-1).map(w=>w.a[i]);
  dim(0,chain(0,T+1180),top-440);
  dim(0,chain(0,B-330),bottom+380);
  dim(0,[L,R],bottom+810);
  dim(1,chain(1,L+290),L-490);
  dim(1,[T,B],L-956);
  const eastChain=chain(1,R-380);
  if(!first){
    const guest=walls.get('W-2F-001');
    if(guest)eastChain.push(guest.a[1]);
  }
  dim(1,eastChain,R+510);
  if(first){
    const bathDoor=f.doors.find(d=>d.id==='D-1F-005');
    const host=walls.get(bathDoor?.hostId),west=walls.get('W-1F-006');
    if(host&&west){
      const near=host.at(host.length*bathDoor.positionOnWall)[0]-bathDoor.width/2;
      const free=near-west.a[0]-west.thickness/2-18;
      const nx=R-1280,ny=T+780;
      text([nx,ny],'西墙完成面至卫生间门洞',156,soft);
      text([nx,ny+320],'约 '+Math.round(free)+' mm',232,ink,600);
      text([nx,ny+600],'门套未扣',138,soft);
    }
  }
  const fy=bottom+1260;
  line([x0+390,fy],[x1-390,fy],fine,11);
  text([x0+390,fy+310],'墙轴尺寸与洞口标宽均为毫米    ·    北上东右',169,ink,550,'start');
  text([x0+390,fy+650],'蓝绿色为窗与移门轨道    ·    赭色弧线为平开方向',151,soft,450,'start');
  const sx=x1-2600,sy=fy+400;
  for(let i=0;i<4;i++)rect(sx+i*500,sy,500,68,i%2?fine:ink);
  for(const i of [0,1,2])text([sx+i*1000,sy-158],i===2?'2 m':i,148);
  push('</svg>');
  return content.join('\n');
}

// The basement sheets project the same registered inner faces and columns as the scene.
function basementSheet(floor){
  const h=data.houseStructuresByFloor[floor], {origin,innerBoundary,voidBoundary,southWell}=h.basementPlan;
  const first=floor==='B1', parts=[];
  const x=v=>n(v-origin.x),y=v=>n(v-origin.y);
  const pts=ps=>ps.map(p=>x(p.x)+','+y(p.y)).join(' ');
  const label=(a,b,t,size=220,color=ink,anchor='middle')=>parts.push(`<text x="${a}" y="${b}" font-size="${size}" fill="${color}" text-anchor="${anchor}">${xml(t)}</text>`);
  const line=(a,b,c,d,color=ink,w=16)=>parts.push(`<line x1="${a}" y1="${b}" x2="${c}" y2="${d}" stroke="${color}" stroke-width="${w}"/>`);
  const poly=(ps,c,stroke='none',width=0,dash='none')=>parts.push(`<polygon points="${pts(ps)}" fill="${c}" stroke="${stroke}" stroke-width="${width}" stroke-dasharray="${dash}"/>`);
  const meta=xml(JSON.stringify({source,revision,modelSha256:sha,floor,unit:'mm',preview,scope:'建筑轮廓按图校核，非施工图'}));
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1550 -2470 11780 15840" width="1800" height="2420" role="img"><title>02 户 · ${floor} 地下室建筑轮廓</title><metadata>${meta}</metadata><style>text{font-family:"PingFang SC","Microsoft YaHei",sans-serif}</style><rect x="-1550" y="-2470" width="11780" height="15840" fill="${paper}"/>`);
  label(-1070,-1850,'林屿湖畔    /    02 户     ·     建筑核尺',190,sea,'start');
  label(-1070,-1200,first?'B1   夹层与挑空':'B2   地下二层',410,ink,'start');
  label(9350,-1360,'北 ↑',250); label(9350,-1850,'图测复核    /    非施工图',190,clay,'end');
  poly(innerBoundary,'#f1ede4');poly(southWell,'#e3eeea');
  poly(voidBoundary,first?'#fffefa':'#e2eeea',sea,22,'84 48');
  for(const w of h.walls){
    const c=w.barrierType==='railing'?sea:wall;
    line(x(w.start.x),y(w.start.y),x(w.end.x),y(w.end.y),c,w.thickness);
  }
  for(const door of h.doors){
    const w=h.walls.find(w=>w.id===door.hostId);
    const a=x(w.start.x+(w.end.x-w.start.x)*door.positionOnWall),b=y(w.start.y+(w.end.y-w.start.y)*door.positionOnWall);
    const dx=door.width/2*(w.end.x-w.start.x)/w.length,dy=door.width/2*(w.end.y-w.start.y)/w.length;
    line(a-dx,b-dy,a+dx,b+dy,paper,w.thickness+6);
    line(a-dx,b-dy,a+dx,b+dy,clay,24);
    if(w.id==='W-B2-003') label(a+420,b+70,'车库门 · 宽度待核',188,clay,'start');
  }
  const stair=data.stairOpenings.find(o=>o.id==='OPENING-B2-B1').polygon;
  poly(stair,'#e3e3dc',soft,19);
  label(7060,5540,first?'原梯洞':'上方原梯洞',238);
  label(7060,5870,'楼梯与平台保留',170,soft);
  for(const [i,col] of h.columns.entries()){
    poly(col.outline,ink);
    label(x(col.center.x),y(col.center.y)-560,i?'B · 矩形':'A · L 形',200);
  }
  const W=Math.max(...innerBoundary.map(p=>x(p.x))),D=Math.max(...innerBoundary.map(p=>y(p.y)));
  line(0,12100,W,12100,soft);line(0,11960,0,12240);line(W,11960,W,12240);
  label(W/2,12410,'内面总宽   '+W,215);
  line(-590,0,-590,D,soft);line(-720,0,-460,0);line(-720,D,-460,D);
  parts.push(`<text transform="translate(-790 5700) rotate(-90)" text-anchor="middle" font-size="220" fill="${ink}">内面总长   ${D}</text>`);
  label(1980,-455,'北侧净宽   '+x(innerBoundary[1].x),200,soft);
  label(7100,4050,'楼梯北墙',192,soft);
  label(1600,7300,first?'挑空':'上方挑空投影',288,sea);
  label(1600,7740,'约 17.8 ㎡',215,sea);
  label(1600,8180,'至 A 柱外包面  '+x(voidBoundary[1].x)+' mm',172,sea);
  label(5910,11030,'南井范围 · 顶部开口待核',212,sea);
  label(-1070,13020,'单位 mm    ·    柱形按图示，井口及梁板待现场核实。内部家具与拟建隔断不在本图范围内。',170,soft,'start');
  return parts.join('\n')+'\n</svg>';
}

const floors=['1F','2F','B1','B2'];
const index=`<!doctype html>
<html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>02 户 · 室内平面核尺</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#eeefe9;color:#253b3d;font-family:system-ui,"PingFang SC","Microsoft YaHei",sans-serif}main{max-width:1160px;margin:auto;padding:26px clamp(12px,4vw,44px) 48px}
nav,header,.links{display:flex;gap:12px;align-items:center;flex-wrap:wrap}nav,header{justify-content:space-between}
a{color:#136463;text-decoration-thickness:1px;text-underline-offset:4px;padding:10px 0}a:hover{color:#93411e}h1{margin:1em 0 .3em;font-size:clamp(26px,5vw,38px);font-weight:620}
p{color:#506463;font-size:15px;line-height:1.7;margin:0 0 18px}section{background:#fcfbf7;border:1px solid #d3dad0;border-radius:15px;margin-top:22px;overflow:hidden}
header{padding:12px 4%;border-bottom:1px solid #e2e5dd}h2{font-size:19px;margin:0}.links{font-size:15px;gap:20px}img{display:block;width:100%;height:auto}.sheet{display:block;padding:0}footer{margin-top:25px;overflow-wrap:anywhere;font-size:13px;color:#576c68}
@media(max-width:560px){nav{font-size:14px}main{padding-top:12px}.links{gap:14px;font-size:14px}section{margin:18px -6px 0}}
</style></head><body><main>
<nav><a href="../../">返回首页</a><a href="../model-preview/?floor=B1">地下一层</a><a href="../model-preview/?floor=B2">地下二层</a><a href="../model-preview/?floor=YARD">庭院</a></nav>
<h1>02 户 · 室内平面核尺</h1>
<p>${preview?'旧数据试绘。':''}图测复核，非施工图。尺寸单位为毫米。点按平面可打开原图放大查看。</p>
<div class="links"><a href="#1F">一层</a><a href="#2F">二层</a><a href="#B1">地下一层</a><a href="#B2">地下二层</a></div>
${floors.map((id,i)=>`<section id="${id}"><header><h2>${['一层','二层','地下一层','地下二层'][i]}</h2>
<div class="links"><a href="../model-preview/?floor=${id}&amp;audit=1">查看模型</a><a href="./${id}.svg">打开原图 ↗</a></div></header>
<a href="./${id}.svg" class="sheet"><img src="./${id}.svg" alt="${['一层','二层','地下一层','地下二层'][i]}房间、门窗洞口、楼梯及轴线尺寸平面图"></a></section>`).join('\n')}
<footer>图纸版本　${xml(revision)}</footer></main></body></html>`;
const files=floors.map(f=>[f+'.svg',f.startsWith('B')?basementSheet(f):sheet(f)]);
files.push(['index.html',index]);
mkdirSync(out,{recursive:true});
for(const [name,body] of files)writeFileSync(join(out,name),body+'\n');
console.log(JSON.stringify({out,revision,modelSha256:sha,preview}));
