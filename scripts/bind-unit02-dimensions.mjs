// Manual, one-time operation. Neither test nor build invokes this script.
// Run at 875a948 with all proposed edits present, before committing them.
// --list > /path/outside/repo/review.json ; inspect before --approve /path/... .
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {git,sha,root,read,revision,parent,encode,lockPath,identityPath,
  currentCatalog,compiledIdentity,fingerprint} from './unit02-dimensions-release.mjs';

const [mode,file,...extra]=process.argv.slice(2);
assert.ok((mode==='--list'&&!file || mode==='--approve'&&file)&&!extra.length,
  'Use --list or --approve /path/to/reviewed.json');
assert.equal(git('rev-parse','HEAD').toString().trim(),parent,'Bind against the exact R12 parent before committing');
assert.ok(!fs.existsSync(path.join(root,lockPath)),'This revision already has a fingerprint. Normal builds only verify it.');
const source=currentCatalog();
const identity=encode(compiledIdentity(source));
const oldIdentity=read(identityPath);
assert.equal(sha(oldIdentity),sha(git('show',parent+':'+identityPath)),'Compiled identity must still equal the R12 parent');
source.set(identityPath,sha(identity));
const tracked=git('diff','--name-only','-z','--no-renames',parent,'--').toString().split('\0');
const added=git('ls-files','-z','--others','--exclude-standard').toString().split('\0');
const paths=[...new Set([...tracked,...added,identityPath].filter(Boolean))].sort();
const basePaths=new Set(git('ls-tree','-r','-z','--name-only',parent).toString().split('\0'));
const changes=paths.map(p=>{
  assert.ok(source.has(p)||basePaths.has(p),'Missing file: '+p);
  const beforeSha256=basePaths.has(p)?sha(git('show',parent+':'+p)):null;
  return {path:p,beforeSha256,afterSha256:source.get(p)??null};
});
const review={revision,parentCommit:parent,changes,generated:[identityPath,lockPath]};
if(mode==='--list'){
  process.stdout.write(encode(review));
}else{
  assert.deepEqual(JSON.parse(fs.readFileSync(file,'utf8')),review,'List or bytes changed since review. Inspect a fresh --list.');
  const lock=fingerprint(source,changes);
  const live=currentCatalog();
  live.set(identityPath,sha(identity));
  assert.deepEqual(live,source,'Working tree changed while checking the reviewed list');
  const output=path.join(root,lockPath);
  fs.writeFileSync(output,encode(lock),{flag:'wx'});
  try{
    fs.writeFileSync(path.join(root,identityPath),identity);
  }catch(e){
    fs.unlinkSync(output);
    throw e;
  }
  console.log('Bound',lock.modelSha256,lock.sourceSha256,'in',lockPath,'and',identityPath);
}
