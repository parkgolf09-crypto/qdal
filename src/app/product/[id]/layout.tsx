import type { ReactNode } from "react";
import { PRODUCTS } from "@/lib/catalog";

// 商品はカタログで固定。全商品をビルド時に静的生成し、
// コールドスタート時の SSR 待ち（TTFB）をなくす。
export function generateStaticParams() {
  return PRODUCTS.map((p) => ({ id: p.id }));
}

export default function ProductLayout({ children }: { children: ReactNode }) {
  return children;
}
