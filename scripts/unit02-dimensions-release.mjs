// Explicit review step and read-only verification share these invariants.
// The complete parent tree can be verified on a shallow Pages checkout.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

export const root=fileURLToPath(new URL('../',import.meta.url));
export const revision='UNIT02-20261214-FOUR-FLOOR-DIMENSIONS';
export const lockPath='scripts/fixtures/unit02-20261214-dimensions.lock.json';
export const parent='875a948faa307145b82dcda399d587c4f19902ff';
const parentCatalog='745a64a4a31f905dc4a28ff4b75bc0b1694526ebe1757982e6b6259929f0c28b';
const parentModel='16001f8ad88fc22da3ed7343a0002ce3907f1339f45eddf0009f190b767a1c83';
const archive='public/model-releases/2026-11-29-r12-publication.json';
const archiveHash='170a901cfcc92f446d11b562fa3b5098cdd4d502da3e324986096fd4c1a33d00';
const modelPath='data/default-workspace.json';
const plans='public/unit02-dimensions/';
const levels=['B2','B1','1F','2F','YARD'];
const protectedModelHash='c1baea4a52dd05163547879bd7311eac2a53d762aaf17e5528289f2143646eea';
export const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const digest=data=>sha(JSON.stringify(data));
const stable=value=>JSON.stringify(value,(_k,v)=>v&&typeof v==='object'&&!Array.isArray(v)
  ?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
export const git=(...args)=>execFileSync('git',['--no-optional-locks',...args],{cwd:root,maxBuffer:32*1024*1024});
export const read=p=>fs.readFileSync(path.join(root,p));
const text=p=>read(p).toString('utf8');
const json=p=>JSON.parse(text(p));
export function immutableModel(model){
  const copy=structuredClone(model);
  for(const k of ['defaultWorkspaceRevision','updatedAt','savedAt'])delete copy[k];
  for(const floor of ['1F','2F']){
    const h=copy.houseStructuresByFloor[floor];
    for(const k of ['walls','doors','windows','bayWindows','rooms','partitions','columns'])delete h[k];
    if(floor==='2F')for(const k of ['fences','outdoors','outdoorSurfaces','outdoorZones'])delete h[k];
  }
  return sha(stable(copy));
}

export function currentCatalog(){
  const names=git('ls-files','-z','--cached','--others','--exclude-standard').toString().split('\0')
    .filter(p=>p && p!==lockPath).sort();
  assert.equal(names.length,new Set(names).size,'Conflicted git index');
  return new Map(names.map(p=>{
    assert.ok(fs.lstatSync(path.join(root,p)).isFile(),'Expected a regular file: '+p);
    return [p,sha(read(p))];
  }));
}
function validateParent(current,changes){
  const before=new Map(current);
  for(const {path:p,beforeSha256:old,afterSha256:now} of changes){
    // A removed file is allowed only for retired copies. Rebuild the entire
    // parent digest below, including every removed byte's original hash.
    if (/^public\/(?:home-walk|model-plans|unit02-plans)\//.test(p) ||
        ['data/unit02-source-model.json','data/unit02-canonical-layout.json','public/renders/four-level-villa-3d-cover.png','public/renders/four-level-villa-3d-cover.previous.png'].includes(p)) {
      assert.match(old,/^[a-f0-9]{64}$/);
      if(p.endsWith('/index.html')){
        assert.equal(current.get(p),now);
        assert.ok(text(p).includes('http-equiv="refresh"'));
      }else{
        assert.equal(now,null);
        assert.ok(!current.has(p));
      }
      before.set(p,old);
      continue;
    }
    assert.equal(current.get(p),now,'Not the approved bytes: '+p);
    assert.notEqual(old,now,'No change: '+p);
    assert.ok(/^(?:data|components|app|lib|scripts|types)\/|^public\/unit02-dimensions\//.test(p),'Outside calibration scope: '+p);
    assert.ok(!/^(?:data\/unit02-|data\/(?:south-registered-stair|r02-continuous-stair)|scripts\/(?:fixtures\/|(?:test|write)-r12-|read-historical-workspace)|lib\/unit02-mirror)/.test(p),'Frozen input: '+p);
    if(old===null)before.delete(p);
    else before.set(p,old);
  }
  assert.equal(new Set(changes.map(a=>a.path)).size,changes.length,'Duplicate change');
  assert.equal(current.get(archive),archiveHash,'R12 publication record changed');
  const r12=json(archive);
  assert.equal(r12.modelSha256,parentModel);
  assert.equal(digest(r12.publicationSourceFiles),r12.publicationSourceSha256);
  for(const file of r12.publicationSourceFiles)
    assert.equal(before.get(file.path),file.sha256,'R12 publication mismatch: '+file.path);
  assert.equal(before.get(modelPath),parentModel);
  assert.equal(digest([...before].sort(([a],[b])=>a<b?-1:a>b?1:0)),parentCatalog,'Unexpected path or bytes outside the reviewed changes relative to 875a948');
}
function checkModel(m){
  assert.equal(m.defaultWorkspaceRevision,revision);
  assert.equal(m.furniture.length,160);
  assert.equal(new Set(m.furniture.map(f=>f.id)).size,160);
  assert.ok(m.furniture.every(f=>f.position.flipX===true),'Missing 02 furniture reflection');
  assert.equal(immutableModel(m),protectedModelHash,
    'Reviewed inventory, basement, yard, stair or reference data changed');
  const visible=m.furniture.filter(f=>!f.hidden&&f.visible!==false&&f.render3d?.visibleIn3d!==false);
  for(const [floor,total] of [['B1',27],['B2',31]]){
    const items=visible.filter(f=>f.floorId===floor);
    assert.equal(items.length,total);
    assert.ok(items.every(f=>f.render3d.variantId.startsWith('basement-')));
    assert.ok(items.every(f=>!f.id.includes('bike-trainer')));
  }
  const table=visible.find(f=>f.id==='module-1f-table-001');
  assert.equal(table.render3d.seatCount,4);
  assert.deepEqual(table.render3d.festival.centerMm,[5100,5900]);
  assert.equal(table.render3d.festival.diameterMm,1800);
  assert.equal(visible.filter(f=>f.render3d.variantId==='salon-chair').length,4);
  assert.equal(visible.filter(f=>f.floorId==='B2'&&f.render3d.variantId==='basement-chair').length,5);
  const mirror=json('data/unit02-mirror.json');
  assert.ok(mirror.enabled && mirror.axisPlanXmm===6000 && mirror.targetFrame==='unit02-world');
  for(const id of levels){
    const c=m.houseStructuresByFloor[id].coordinateSystem;
    assert.equal(c.width,12000);
    assert.equal(c.height,9000);
  }
  for(const floor of ['1F','2F']){
    const h=m.houseStructuresByFloor[floor];
    const exact=json('data/'+(floor==='1F'?'joint-1f':'area2f')+'-exact-floor.json');
    const holes=m.stairOpenings.filter(o=>o.floorId===floor).map(({id,polygon})=>({id,polygon}));
    assert.equal(JSON.stringify(exact.openings),JSON.stringify(holes),floor+' stair cut contract');
    assert.deepEqual(exact.rooms.map(r=>r.id).sort(),h.rooms.map(r=>r.id).sort());
    for(const room of h.rooms){
      const g=exact.rooms.find(r=>r.id===room.id);
      assert.equal(JSON.stringify(g.boundary),JSON.stringify(room.boundary),'Exact floor mismatch: '+room.id);
      assert.ok(g.position.length>=9 && g.position.length%9===0 && g.position.every(Number.isFinite),room.id+' triangles');
    }
    for(const r of json('data/stair-ceiling-apertures.json').records.filter(r=>r.floorId===floor)){
      assert.deepEqual(r.boundary,h.rooms.find(x=>x.id===r.roomId)?.boundary,'Ceiling mismatch: '+r.roomId);
    }
  }
  const [b1,b2]=['B1','B2'].map(k=>m.houseStructuresByFloor[k]);
  assert.deepEqual(b1.basementPlan,b2.basementPlan);
  assert.deepEqual(b1.columns.map(c=>c.outline),b2.columns.map(c=>c.outline));
  assert.deepEqual(b1.columns.map(c=>c.outline.length),[6,4]);
  assert.deepEqual(b1.walls.filter(w=>w.barrierType==='railing'&&w.start.x===w.end.x).map(w=>w.start.x),[5500,5500]);
  assert.ok(b1.walls.every(w=>w.kind!=='arc'));
  const slab=json('data/b1-reflow-floor.json');
  for(const room of b1.rooms)assert.ok(slab.rooms[room.id].positions.length>=9,room.id);
  // The legacy build and Pages commands start Node without TS flags.
  execFileSync(process.execPath,['--experimental-strip-types','scripts/check-unit02-dimension-data.mjs'],{cwd:root,stdio:['ignore','pipe','inherit']});
}
function checkPlans(modelSha){
  const index=text(plans+'index.html');
  assert.ok(index.includes(revision) && index.includes('非施工'),'Missing estimate/version note in plan index');
  assert.doesNotMatch(index,/(?:href|src)=["']\/|旧数据试绘/);
  for(const floor of ['1F','2F','B1','B2']){
    const svg=text(plans+floor+'.svg');
    const raw=svg.match(/<metadata\b[^>]*>([\s\S]*?)<\/metadata>/)?.[1];
    assert.ok(raw && svg.includes(modelSha),floor+' SVG missing model binding');
    const meta=JSON.parse(raw.replaceAll('&quot;','"').replaceAll('&amp;','&'));
    assert.deepEqual([meta.floor,meta.modelSha256,meta.revision,meta.unit,meta.preview,meta.source],
      [floor,modelSha,revision,'mm',false,modelPath],floor+' SVG metadata');
    assert.match(svg,/<svg\b[^>]*viewBox=/);
    assert.match(svg,/<(?:path|line|polygon)\b/);
    assert.doesNotMatch(svg,/NaN|Infinity|旧数据试绘|<script\b|\/Users\//);
    for(const link of ['src="./'+floor+'.svg"','href="./'+floor+'.svg"','model-preview/?floor='+floor])
      assert.ok(index.includes(link),'Missing projection link '+link);
  }
  for(const file of ['components/model-preview.tsx','components/editor/top-navigation.tsx','components/space-planner.tsx']){
    const ui=text(file);
    assert.ok(ui.includes('unit02-dimensions'),file+' still lacks the new gallery');
    assert.doesNotMatch(ui,/model-plans\/index\.html[^<\n]{0,40}当前平面图|R12 · 02户镜像方案｜PMO已采用/);
  }
}
export const identityPath='data/b1-reflow-identity.json';
const excluded=[identityPath,lockPath,'public/release-manifest.json'];
export const encode=data=>JSON.stringify(data,null,2)+'\n';
export function compiledIdentity(source){
  const input=[...source].filter(([p])=>!excluded.includes(p));
  return {revision,modelFileSha256:source.get(modelPath),sourceBundleSha256:digest(input),
    sourceFileCount:input.length,parentModelSha256:parentModel,
    rootDataRevision:json(modelPath).dataRevision,rootDefaultWorkspaceRevision:revision,
    scope:'02 户 四层按图核尺，尺寸为推定值，非施工定尺。',
    status:'UNIT02_PLAN_DIMENSIONS_ESTIMATED',sourceIdentityExclusions:excluded};
}
export function fingerprint(source,changes){
  const identity=compiledIdentity(source);
  assert.equal(source.get(identityPath),sha(encode(identity)),'Stale or inconsistent compiled identity');
  validateParent(source,changes);
  const model=json(modelPath);
  const modelSha256=source.get(modelPath);
  checkModel(model);
  checkPlans(modelSha256);
  const files=['index.html','1F.svg','2F.svg','B1.svg','B2.svg'].map(file=>{
    const sha256=source.get(plans+file);
    assert.ok(sha256,'Missing gallery file from Git inventory: '+file);
    return {file,sha256};
  });
  return {revision,parentCommit:parent,parentModelSha256:parentModel,parentPublicationSha256:archiveHash,
    modelSha256,axisPlanXmm:6000,sourceSha256:identity.sourceBundleSha256,sourceFileCount:identity.sourceFileCount,
    fingerprintExclusions:excluded,changes,files};
}
export function verify(){
  const lock=json(lockPath);
  const proof=fingerprint(currentCatalog(),lock.changes);
  assert.equal(text(lockPath),encode(proof),'Fingerprint is stale or not canonically encoded');
  assert.deepEqual(proof,lock,'Source differs from the approved dimensions fingerprint');
  console.log('Verified 02 dimensions',proof.modelSha256,'parent R12, protected model fields, source inventory and four floor plans');
  return proof;
}
export function release(proof){
  const model=json(modelPath);
  return {
    sourceCommit:process.env.GITHUB_SHA||git('rev-parse','HEAD').toString().trim(),
    workingTreeDirty:git('status','--porcelain','--untracked-files=all').length>0,
    modelRevision:revision,modelSha256:proof.modelSha256,productionModelSha256:proof.modelSha256,
    parentCommit:parent,parentModelSha256:parentModel,sourceBundleSha256:proof.sourceSha256,
    sourceFileCount:proof.sourceFileCount,fingerprintSha256:sha(read(lockPath)),axisPlanXmm:6000,
    integrationStatus:'unit02-plan-dimensions-estimated',
    scope:'02 户 四层建筑图测复核。地下室按内面与原梯对齐，冲突家具暂隐藏，楼梯和院面保持。图测推定，非施工定尺。',
    plans:{path:'unit02-dimensions/',files:proof.files},
    floors:Object.fromEntries(levels.map(id=>[id,{walls:model.houseStructuresByFloor[id].walls.length,
      furniture:model.furniture.filter(item=>item.floorId===id).length}]))
  };
}
export function writeRelease(){
  const manifest={...release(verify()),generatedAt:new Date().toISOString()};
  fs.writeFileSync(path.join(root,'public/release-manifest.json'),JSON.stringify(manifest,null,2)+'\n');
}

export function checkOutput(){
  const proof=verify();
  const {generatedAt,...actual}=json('out/release-manifest.json');
  assert.ok(Number.isFinite(Date.parse(generatedAt)),'Missing manifest timestamp');
  // The checkout may become dirty after a local build. The core Pages test
  // separately rejects a dirty CI build and checks the exact commit.
  assert.deepEqual(actual,{...release(proof),workingTreeDirty:actual.workingTreeDirty});
  assert.equal(sha(read('out/release-manifest.json')),sha(read('public/release-manifest.json')));
  for(const {file,sha256} of proof.files)
    assert.equal(sha(read('out/unit02-dimensions/'+file)),sha256,'Built projection differs: '+file);
  const history=json(archive).publicationSourceFiles.filter(f=>
    f.path.startsWith('public/model-releases/2026-11-29-r12-'));
  for(const f of [...history,{path:archive,sha256:archiveHash}])
    assert.equal(sha(read('out/'+f.path.slice(7))),f.sha256,'Archived asset differs: '+f.path);
  for(const dir of ['home-walk','model-plans','unit02-plans']){
    assert.deepEqual(fs.readdirSync(path.join(root,'out',dir)),['index.html']);
    const target=dir==='home-walk'?'../model-preview/?floor=1F':'../unit02-dimensions/';
    assert.ok(text('out/'+dir+'/index.html').includes('content="0; url='+target+'"'));
  }
  for(const p of ['data/unit02-source-model.json','data/unit02-canonical-layout.json'])
    assert.ok(!fs.existsSync(path.join(root,p)),'Duplicate model: '+p);
  assert.doesNotMatch(text('out/unit02-dimensions/index.html'),/unit02-plans|model-plans|home-walk/);
  const index=text('out/index.html');
  assert.ok(index.includes('发布代码版本'),'Missing published version label');
  assert.doesNotMatch(index,/浏览器草稿待保存|检测到浏览器中有未写入代码文件的草稿/);
  // Suspense can leave the route's actual menu only in its hydration chunks.
  for(const p of ['out/index.html','out/model-preview/index.html']){
    const html=text(p);
    const chunks=[...html.matchAll(/<script\b[^>]*\bsrc="\/lyhpvilla\/(_next\/static\/[^"?]+\.js)(?:\?[^"]*)?"/g)];
    const site=[html,...chunks.map(m=>text('out/'+decodeURIComponent(m[1])))].join('\n');
    assert.ok(site.includes('unit02-dimensions'),p+' missing new gallery in menu');
    assert.ok(site.includes(revision),p+' missing model revision in compiled page');
    assert.doesNotMatch(html,/href="\/(?:unit02-dimensions|unit02-plans|model-preview|model-plans)\//);
  }
  console.log('Verified dimensions Pages menus, release identity, four floor projections and immutable R12 archive');
}
