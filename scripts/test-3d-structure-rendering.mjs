import {readHistoricalWorkspace} from "./read-historical-workspace.mjs";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  getDoor3DDisplayHeight,
  getHostedOpeningCuts,
  getStraightHostPanels,
  getWindow3DDisplayMetrics
} from "../lib/structure-3d-geometry.ts";

const workspace = JSON.parse(await readFile(new URL("../data/default-workspace.json", import.meta.url), "utf8"));
const rendererSource = await readFile(new URL("../components/floor-3d-view.tsx", import.meta.url), "utf8");
const renderedOpeningIds = [];

for (const structure of Object.values(workspace.houseStructuresByFloor)) {
  for (const wall of structure.walls.filter((item) => item.kind === "straight")) {
    const length = Math.hypot(wall.end.x - wall.start.x, wall.end.y - wall.start.y);
    const cuts = getHostedOpeningCuts(structure, wall.id, "wall", length, wall.height);
    const panels = getStraightHostPanels(wall.start, wall.end, wall.height, cuts);
    renderedOpeningIds.push(...cuts.map((cut) => cut.id));

    for (const cut of cuts) {
      const sampleOffset = (cut.startMm + cut.endMm) / 2;
      const sampleHeight = Math.max(1, (cut.bottomMm + cut.topMm) / 2);
      const panelCoversOpening = panels.some((panel) => {
        const panelStart = Math.hypot(panel.start.x - wall.start.x, panel.start.y - wall.start.y);
        const panelEnd = Math.hypot(panel.end.x - wall.start.x, panel.end.y - wall.start.y);
        return sampleOffset > panelStart && sampleOffset < panelEnd
          && sampleHeight > panel.bottomMm
          && sampleHeight < panel.bottomMm + panel.heightMm;
      });
      assert.equal(panelCoversOpening, false, `${structure.floorId}: ${cut.id} is still covered by a 3D wall panel.`);
    }
  }
}

const expectedOpeningIds = Object.values(workspace.houseStructuresByFloor)
  .flatMap((structure) => [
    ...structure.doors.map((item) => item.id),
    ...structure.windows.map((item) => item.id),
    ...structure.bayWindows.map((item) => item.id)
  ])
  .sort();
assert.deepEqual(renderedOpeningIds.sort(), expectedOpeningIds, "Every hosted door/window/bay window must produce a 3D wall cut.");

assert.match(rendererSource, /function StraightWallWithOpenings\(/, "3D walls must use hosted opening panels.");
assert.match(rendererSource, /houseStructure\.skylights\.filter[\s\S]*?<SkylightMesh/, "Skylights must be rendered from the structure collection.");
assert.match(rendererSource, /houseStructure\.doors\.filter[\s\S]*?<OpeningMesh/, "Doors must be rendered from the structure collection.");
assert.match(rendererSource, /houseStructure\.windows\.filter[\s\S]*?<OpeningMesh/, "Windows must be rendered from the structure collection.");
assert.equal(getDoor3DDisplayHeight(2100), 2100, "3D doors must use their real opening height.");
assert.deepEqual(
  getWindow3DDisplayMetrics(2800, 1400),
  { heightMm: 1400, sillHeightMm: 900 },
  "Ordinary 3D windows must keep their real height and derived sill."
);

// The two service rooms in the old north wing are not part of the new shell.
const currentB1 = workspace.houseStructuresByFloor.B1;
assert.ok(!currentB1.walls.some(w=>w.id==='W-B1-016'||w.kind==='arc'));
assert.deepEqual(currentB1.columns.map(c=>c.outline), workspace.houseStructuresByFloor.B2.columns.map(c=>c.outline));
assert.deepEqual(currentB1.columns.map(c=>c.outline.length),[6,4]);
assert.ok(renderedOpeningIds.includes('D-B2-001'));
assert.equal(currentB1.basementPlan.voidBoundary[1].x-currentB1.basementPlan.origin.x,3240);

// Keep the original hosted door regression with the matching historical layout.
const historicalWorkspace=readHistoricalWorkspace();
const b1 = historicalWorkspace.houseStructuresByFloor.B1;
const b1Door = b1.doors.find(door=>door.hostId==='W-B1-016');
assert.ok(b1Door, "B1 W-B1-016 door fixture must exist.");
const host=b1.walls.find(w=>w.id===b1Door.hostId);
const panels=getHostedOpeningCuts(b1,host.id,'wall',Math.hypot(host.end.x-host.start.x,host.end.y-host.start.y),host.height);
assert.ok(panels.some(p=>p.id===b1Door.id), "B1 W-B1-016 door must create a visible 3D wall opening.");

const b2 = historicalWorkspace.houseStructuresByFloor.B2;
assert.equal(b2.walls.some((wall) => wall.id === "W-B2-009"), false, "The user-confirmed nonexistent B2 Wall 009 must stay removed.");
assert.ok(b2.walls.some((wall) => wall.id === "W-B2-STORAGE-001"), "The under-stair storage east partition must render.");
assert.ok(b2.walls.some((wall) => wall.id === "W-B2-STORAGE-002"), "The under-stair storage south partition must render.");
const historicalB2OpeningIds=b2.walls.filter(w=>w.kind==="straight").flatMap(w=>getHostedOpeningCuts(b2,w.id,"wall",Math.hypot(w.end.x-w.start.x,w.end.y-w.start.y),w.height)).map(c=>c.id);
assert.ok(historicalB2OpeningIds.includes("D-B2-STORAGE-001"), "The under-stair storage sliding door must cut its host wall.");
const b2StorageDoor = b2.doors.find((door) => door.id === "D-B2-STORAGE-001");
assert.deepEqual({ width: b2StorageDoor?.width, height: b2StorageDoor?.height }, { width: 700, height: 1250 }, "The under-stair storage opening must remain the confirmed low door below the stair slope.");
assert.equal(historicalWorkspace.furniture.filter((item) => item.id.startsWith("furn-b2-under-stair-shelf-")).length, 3, "The under-stair storage must keep its three compact rack runs in addition to the room shell.");

console.log(`3D structure rendering coverage passed: ${expectedOpeningIds.length} wall openings and ${Object.values(workspace.houseStructuresByFloor).flatMap((structure) => structure.skylights).length} skylights.`);
