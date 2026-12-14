import outlines from "@/data/current-furniture-plan-outlines.json";
import tableStates from "@/data/unit02-canonical-table-states.json";
import type { Furniture } from "@/types/space";

type Outline = {
  floorId: string;
  originalPosition: Record<string, unknown>;
  originalDimensions: Record<string, unknown>;
  normalizedPath: string;
};
const items = outlines.items as Record<string, Outline>;

export function getCurrentFurniturePlanOutline(item: Furniture): Outline | null {
  // The current basement layout is already registered in 02 coordinates.
  // The outline is the local footprint, rotated exactly once by PlanCanvas.
  if (item.render3d?.variantId?.startsWith("basement-")) {
    const shape = item.render3d.variantId.slice("basement-".length);
    const round = ["ovalRug", "round", "swivel"].includes(shape);
    return {
      floorId: item.floorId, originalDimensions: {}, originalPosition: {},
      normalizedPath: round ? "M0 50a50 50 0 1 0 100 0a50 50 0 1 0 -100 0Z" : "M0 0H100V100H0Z"
    };
  }
  const outline = items[item.id];
  if (!outline || outline.floorId !== item.floorId) return null;
  for (const [key, value] of Object.entries(outline.originalPosition)) {
    if ((item.position as unknown as Record<string, unknown>)[key] !== value) return null;
  }
  for (const key of ["flipX", "flipY"]) {
    if (Boolean((item.position as unknown as Record<string, unknown>)[key]) !== Boolean(outline.originalPosition[key])) return null;
  }
  // Runtime height synchronization does not change the horizontal footprint.
  for (const key of ["width", "depth", "unit"]) {
    const value = outline.originalDimensions[key];
    if ((item.dimensions as unknown as Record<string, unknown>)[key] !== value) return null;
  }
  return outline;
}

export function CurrentFurniturePlanOutline({ item, outline }: { item: Furniture; outline: Outline }) {
  // The cached outline predates the four-seat arrangement. Mirror the chair
  // footprints about the same table origin used by Research1FContract.
  if (item.id === "module-1f-table-001" && item.render3d?.seatCount === 4) {
    const seats = (item.render3d as { authoredSeatLayoutsMm?: { daily?: {id: string; polygonMm: number[][]}[] } }).authoredSeatLayoutsMm?.daily;
    const origin = tableStates.closed.position;
    if (seats?.length === 4) {
      const project = ([x, y]: number[]) => [
        50 - (x - origin.x * 120) * 10 / item.dimensions.width,
        50 + (y - origin.y * 90) * 10 / item.dimensions.depth,
      ].join(",");
      return (
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 block h-full w-full min-h-0 min-w-0 overflow-visible"
          data-current-native-outline={item.id} aria-label={item.name} role="img" stroke="#75654e" fill={item.color || "#ead8bc"}>
          {seats.map(seat => <polygon key={seat.id} data-dining-chair={seat.id} points={seat.polygonMm.map(project).join(" ")} vectorEffect="non-scaling-stroke" />)}
          <circle cx="50" cy="50" r="50" vectorEffect="non-scaling-stroke" />
        </svg>
      );
    }
  }
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className="absolute inset-0 block h-full w-full min-h-0 min-w-0 overflow-visible"
      data-current-native-outline={item.id}
      data-model-sha256={item.render3d?.variantId?.startsWith("basement-") ? undefined : outlines.modelSha256}
      aria-label={`${item.name} · 当前模型实际投影`}
      role="img"
    >
      <path d={outline.normalizedPath} fill={item.color || "#ead8bc"} fillOpacity={0.8} stroke="#75654e" strokeWidth={1} vectorEffect="non-scaling-stroke" fillRule="evenodd" strokeLinejoin="round" />
    </svg>
  );
}
