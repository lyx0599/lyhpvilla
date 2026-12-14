import { access, readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";

const OUT_DIR = path.resolve("out");
const BASE_PATH = "/lyhpvilla";
const errors = [];

async function fileExists(filePath) {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function directoryExists(directoryPath) {
  try {
    return (await stat(directoryPath)).isDirectory();
  } catch {
    return false;
  }
}

async function checkHtml(fileName) {
  const filePath = path.join(OUT_DIR, fileName);
  if (!(await fileExists(filePath))) {
    errors.push(`${fileName} is missing`);
    return;
  }

  const html = await readFile(filePath, "utf8");
  if (!html.includes(`${BASE_PATH}/_next/`)) {
    errors.push(`${fileName} does not contain ${BASE_PATH}/_next/`);
  }
  if (/\b(?:src|href)=["']\/_next\//.test(html)) {
    errors.push(`${fileName} contains a root-relative /_next/ resource`);
  }
  const assetPaths = Array.from(html.matchAll(/(?:src|href)=["'](\/lyhpvilla\/_next\/static\/[^"']+)["']/g), (match) => match[1]);
  if (assetPaths.length === 0) errors.push(`${fileName} does not reference any built Next.js static assets`);
  for (const assetPath of assetPaths) {
    const relativePath = decodeURIComponent(assetPath.slice(BASE_PATH.length + 1));
    if (!(await fileExists(path.join(OUT_DIR, relativePath)))) errors.push(`${fileName} references missing asset ${assetPath}`);
  }
}

await checkHtml("index.html");
await checkHtml("404.html");
await checkHtml(path.join("preview", "index.html"));
await checkHtml(path.join("yard-preview", "index.html"));

const releaseIdentityPath = path.join(OUT_DIR, "release-manifest.json");
if (!(await fileExists(releaseIdentityPath))) {
  errors.push("release-manifest.json is missing");
} else {
  try {
    const identity = JSON.parse(await readFile(releaseIdentityPath, "utf8"));
    const modelBytes = await readFile(path.resolve("data/default-workspace.json"));
    const model = JSON.parse(modelBytes);
    const expectedCommit = process.env.GITHUB_SHA || execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
    if (identity.sourceCommit !== expectedCommit) errors.push("release-manifest.json source commit does not match this build");
    if (typeof identity.workingTreeDirty !== "boolean") errors.push("release-manifest.json must declare its working tree state");
    if (process.env.GITHUB_ACTIONS === "true" && identity.workingTreeDirty !== false) errors.push("published Pages artifact must be built from a clean source tree");
    if (identity.modelSha256 !== createHash("sha256").update(modelBytes).digest("hex")) errors.push("release-manifest.json model hash does not match source data");
    if (identity.modelRevision !== model.defaultWorkspaceRevision) errors.push("release-manifest.json model revision does not match source data");
    for (const id of ["B2", "B1", "1F", "2F", "YARD"]) {
      if (identity.floors?.[id]?.walls !== model.houseStructuresByFloor[id].walls.length || identity.floors?.[id]?.furniture !== model.furniture.filter(item => item.floorId === id).length) errors.push(`release-manifest.json ${id} inventory does not match source data`);
    }
  } catch (error) {
    errors.push(`release-manifest.json cannot be verified: ${error.message}`);
  }
}

const indexPath = path.join(OUT_DIR, "index.html");
const isDimensions = JSON.parse(await readFile(path.resolve("data/default-workspace.json"),"utf8")).defaultWorkspaceRevision === "UNIT02-20261214-FOUR-FLOOR-DIMENSIONS";
if (isDimensions) {
  try {
    await checkHtml("model-preview/index.html");
    const {checkOutput} = await import('./unit02-dimensions-release.mjs');
    checkOutput();
  } catch (error) {
    errors.push("02 dimensions publication verification: " + error.message);
  }
}
if (!isDimensions && await fileExists(indexPath) && !JSON.parse(await readFile(path.resolve("data/default-workspace.json"),"utf8")).defaultWorkspaceRevision.includes("R12-UNIT02-MIRROR")) {
  const indexHtml = await readFile(indexPath, "utf8");
  if (!indexHtml.includes(`${BASE_PATH}/floor-plans/`)) {
    errors.push(`index.html does not contain ${BASE_PATH}/floor-plans/`);
  }
  const floorPlanPaths = Array.from(indexHtml.matchAll(/\/lyhpvilla\/(floor-plans\/[^"'\\<\s]+)/g), (match) => match[1]);
  if (floorPlanPaths.length === 0) errors.push("index.html does not reference a concrete floor plan asset");
  for (const floorPlanPath of new Set(floorPlanPaths)) {
    if (!(await fileExists(path.join(OUT_DIR, decodeURIComponent(floorPlanPath))))) errors.push(`index.html references missing /lyhpvilla/${floorPlanPath}`);
  }
  if (indexHtml.includes('"/floor-plans/') || indexHtml.includes('\\"/floor-plans/')) {
    errors.push("index.html contains a root-relative /floor-plans/ resource");
  }
  if (indexHtml.includes("浏览器草稿待保存") || indexHtml.includes("检测到浏览器中有未写入代码文件的草稿")) {
    errors.push("index.html contains browser-draft UI that must not be published");
  }
  if (!indexHtml.includes("发布代码版本")) {
    errors.push("index.html does not identify the published code version");
  }
}

const previewPath = path.join(OUT_DIR, "preview", "index.html");
if (await fileExists(previewPath)) {
  const previewHtml = await readFile(previewPath, "utf8");
  if (!previewHtml.includes("yard-preview")) {
    errors.push("preview/index.html does not expose the yard-preview entry");
  }
}

if (!(await fileExists(path.join(OUT_DIR, ".nojekyll")))) {
  errors.push("out/.nojekyll is missing");
}

if (await directoryExists(path.join(OUT_DIR, "renders"))) {
  const allowedHistoricalCovers = new Set([
    "four-level-villa-3d-cover.png",
    "four-level-villa-3d-cover.previous.png"
  ]);
  const renderEntries = await readdir(path.join(OUT_DIR, "renders"));
  const unexpectedRenderEntries = renderEntries.filter((entry) => !allowedHistoricalCovers.has(entry));
  if (unexpectedRenderEntries.length > 0) {
    errors.push(`out/renders contains local high-resolution render output: ${unexpectedRenderEntries.join(", ")}`);
  }
}

for (const directory of ["development", "webpack"]) {
  const directoryPath = path.join(OUT_DIR, "_next", "static", directory);
  if (await directoryExists(directoryPath)) {
    errors.push(`out/_next/static/${directory}/ must not be published`);
  }
}

// Current published2D plans must remain tied to the same frozen runtime model.
try {
 const model=JSON.parse(await readFile(path.resolve("data/default-workspace.json"),"utf8"));
 if(model.defaultWorkspaceRevision==="UNIFIED-JOINT-20261114-R09-GUARD-FOOT-FIT-CANDIDATE"){
  const plans=JSON.parse(await readFile(path.join(OUT_DIR,"model-plans/r09/manifest.json"),"utf8"));
  const modelSha=createHash("sha256").update(await readFile(path.resolve("data/default-workspace.json"))).digest("hex");
  if(plans.modelSha256!==modelSha||plans.revision!==model.defaultWorkspaceRevision)errors.push("Current2D plans model identity differs from runtime model");
  if(JSON.stringify(plans.files.map(x=>x.floor).sort())!==JSON.stringify(["1F","2F","B1","B2"]))errors.push("Current four-floor plan inventory incomplete");
  for(const f of plans.files){
   const expected=model.furniture.filter(x=>x.floorId===f.floor&&x.visible!==false&&!x.hidden&&x.render3d?.visibleIn3d!==false).map(x=>x.id).sort();
   if(JSON.stringify(f.furnitureSourceOwnersIncluded)!==JSON.stringify(expected))errors.push("Current2D plan omits visible furniture or child ownership: "+f.floor);
   if(f.floor==="1F"&&JSON.stringify(f.contractChairIdsIncluded)!==JSON.stringify(["R1","R2","R3","R4","R5","R6"]))errors.push("1F current2D plan omits actual six-chair contract geometry");
  }
  for(const f of plans.files){const b=await readFile(path.join(OUT_DIR,f.file));if(createHash("sha256").update(b).digest("hex")!==f.sha256||!b.toString().includes(modelSha))errors.push("Current2D plan identity mismatch: "+f.file);}
  if(!(await fileExists(path.join(OUT_DIR,"model-plans/index.html"))))errors.push("Current model plan gallery is missing");
 }
 if(model.defaultWorkspaceRevision==="UNIFIED-JOINT-20261115-R11-1F-B-2F-REANCHOR-CANDIDATE"){
  const plans=JSON.parse(await readFile(path.join(OUT_DIR,"model-plans/r11/manifest.json"),"utf8"));
  const modelSha=createHash("sha256").update(await readFile(path.resolve("data/default-workspace.json"))).digest("hex");
  if(plans.modelSha256!==modelSha||plans.revision!==model.defaultWorkspaceRevision)errors.push("R11 plans/runtime identity mismatch");
  if(JSON.stringify(plans.files.map(x=>x.floor+":"+x.state).sort())!==JSON.stringify(["B2:default","B1:default","1F:closed","2F:closed-entry","1F:expanded"].sort()))errors.push("R11 four floors plus expanded state incomplete");
  for(const f of plans.files){
   const expected=model.furniture.filter(x=>x.floorId===f.floor&&x.visible!==false&&!x.hidden&&x.render3d?.visibleIn3d!==false).map(x=>x.id).sort();
   if(JSON.stringify(f.metadata.furnitureOwners)!==JSON.stringify(expected))errors.push("R11 plan furniture coverage mismatch: "+f.file);
   if(f.floor==="1F"&&JSON.stringify(f.metadata.chairIds)!==JSON.stringify(["R1","R2","R3","R4","R5","R6"]))errors.push("R11 six native chairs missing: "+f.file);
   const b=await readFile(path.join(OUT_DIR,"model-plans/r11",f.file));if(createHash("sha256").update(b).digest("hex")!==f.sha256||!b.toString().includes(modelSha))errors.push("R11 plan asset mismatch: "+f.file);
  }
  if(!(await fileExists(path.join(OUT_DIR,"model-plans/index.html"))))errors.push("R11 gallery missing");
 }
}catch(error){errors.push("Current model plan verification failed: "+error.message);}

if(JSON.parse(await readFile(path.resolve("data/default-workspace.json"),"utf8")).defaultWorkspaceRevision==="UNIFIED-JOINT-20261128-R12-UNIT02-MIRROR-CANDIDATE"){
 try{await import('./test-r12-unit02-publication.mjs');
 const index=await readFile(indexPath,"utf8");if(!index.includes("发布代码版本"))errors.push("R12 published-code label missing");
 const gallery=await readFile(path.join(OUT_DIR,"unit02-plans/index.html"),"utf8");
 for(const f of JSON.parse(await readFile("public/unit02-plans/manifest.json","utf8")).files){
  if(!gallery.includes(f.file))errors.push("Gallery missing "+f.file);
  if(createHash("sha256").update(await readFile(path.join(OUT_DIR,"unit02-plans",f.file))).digest("hex")!==f.sha256)errors.push("Built plan hash differs: "+f.file);
 }
 const preview=await readFile(path.join(OUT_DIR,"model-preview/index.html"),"utf8");if(/href="\/(?:unit02-plans|model-preview)\//.test(preview))errors.push("R12 root-relative navigation");
 }catch(error){errors.push("R12 publication verification: "+error.message)}
}
if (errors.length > 0) {
  console.error("GitHub Pages build check failed:");
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}

console.log(`GitHub Pages build is valid for ${BASE_PATH}.`);
