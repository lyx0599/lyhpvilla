import assert from 'node:assert/strict';
import {isBenchmarkFloorSelect,requestBenchmarkFloor,commitBenchmarkFloor,finishBenchmarkFloor} from '../lib/performance-benchmark-events.ts';
const options=['B2','B1','1F','2F','YARD'];
assert.equal(isBenchmarkFloorSelect(null,['楼层 b2 b1 1f 2f 院子'],options),true,'Actual wrapped native label without aria-label must work');
assert.equal(isBenchmarkFloorSelect('楼层',[],options),true);
assert.equal(isBenchmarkFloorSelect('房间',['房间'],['ROOM-1F-001']),false);
const records=[];
for(const [i,floor]of ['B1','B2','2F','1F','B1','B2','2F','1F','B1','B2','2F','1F'].entries()){
 requestBenchmarkFloor(records,floor,i*100,'native-select');commitBenchmarkFloor(records,floor,i*100+10);finishBenchmarkFloor(records,floor,i*100+30);
}
assert.equal(records.length,12);assert.ok(records.every(x=>x.latencyMs===30));
commitBenchmarkFloor(records,'B1',1500);finishBenchmarkFloor(records,'B1',1520);assert.equal(records.at(-1).latencyMs,null,'Commit-only fallback cannot manufacture input latency');
requestBenchmarkFloor(records,'B2',1600,'native-button');requestBenchmarkFloor(records,'2F',1610,'native-button');commitBenchmarkFloor(records,'2F',1620);finishBenchmarkFloor(records,'2F',1630);finishBenchmarkFloor(records,'B2',1700);
assert.equal(records.at(-2).superseded,true);assert.equal(records.at(-2).firstRenderedAt,undefined);assert.equal(records.at(-1).latencyMs,20);
console.log('PASS: wrapped label detection,12 native switches,commit-only missing-input classification,superseded requests.');
