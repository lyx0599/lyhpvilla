export const floorIds = ["B2", "B1", "1F", "2F", "YARD"];
export function isBenchmarkFloorSelect(ariaLabel: string | null, labelTexts: string[], values: string[]) {
  const options = values.map(value => value.toUpperCase());
  return (ariaLabel === "楼层" || labelTexts.some(label => label.includes("楼层")))
    && ["B2", "B1", "1F", "2F"].every(value => options.includes(value));
}
export type BenchmarkSwitch = {
  requestedAt: number;
  floor: string;
  requestSource: "native-select" | "native-button" | "commit-only";
  committedAt?: number;
  firstRenderedAt?: number;
  latencyMs?: number | null;
  commitToSecondCallbackMs?: number;
  superseded?: boolean;
};
export function requestBenchmarkFloor(records: BenchmarkSwitch[], floor: string, time: number, source: BenchmarkSwitch["requestSource"]) {
  floor = floor.toUpperCase();
  if (!floorIds.includes(floor)) return;
  for (const record of records) if (record.firstRenderedAt === undefined) record.superseded = true;
  records.push({requestedAt: time, floor, requestSource: source});
}
export function commitBenchmarkFloor(records: BenchmarkSwitch[], floor: string, time: number) {
  let record = [...records].reverse().find(item => !item.superseded && item.firstRenderedAt === undefined && item.floor === floor);
  if (!record) {
    requestBenchmarkFloor(records, floor, time, "commit-only");
    record = records[records.length - 1];
  }
  record.committedAt = time;
}
export function finishBenchmarkFloor(records: BenchmarkSwitch[], floor: string, time: number) {
  for (const record of records) {
    if (record.superseded || record.floor !== floor || record.committedAt === undefined || record.firstRenderedAt !== undefined) continue;
    record.firstRenderedAt = time;
    record.commitToSecondCallbackMs = time - record.committedAt;
    record.latencyMs = record.requestSource === "commit-only" ? null : time - record.requestedAt;
  }
}
