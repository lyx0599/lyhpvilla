import outlines from "@/data/current-furniture-plan-outlines.json";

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
  if (item.render3d?.variantId?.startsWith("basement-") || item.render3d?.variantId?.startsWith("salon-")) {
    const shape = item.render3d.variantId.split("-")[1];
    const round = ["ovalRug", "round", "swivel", "tea", "lamp", "table"].includes(shape);
    return {
      floorId: item.floorId, originalDimensions: {}, originalPosition: {},
      normalizedPath: round ? "M0 50a50 50 0 1 0 100 0a50 50 0 1 0 -100 0Z" :
        shape === "lounge" ? "M0 32 Q0 0 34 0 H66 Q100 0 100 32 V84 Q100 100 82 100 H18 Q0 100 0 84 Z M14 74 V38 Q14 15 34 15 H66 Q86 15 86 38 V74" :
        shape === "chair" ? "M0 0H100V100H0Z M0 12H100" : "M0 0H100V100H0Z"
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
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className="absolute inset-0 block h-full w-full min-h-0 min-w-0 overflow-visible"
      data-current-native-outline={item.id}
      data-model-sha256={outline.originalPosition.x === undefined ? undefined : outlines.modelSha256}
      aria-label={`${item.name} · 当前模型实际投影`}
      role="img"
    >
      <path d={outline.normalizedPath} fill={item.color || "#ead8bc"} fillOpacity={0.8} stroke="#75654e" strokeWidth={1} vectorEffect="non-scaling-stroke" fillRule="evenodd" strokeLinejoin="round" />
    </svg>
  );
}
