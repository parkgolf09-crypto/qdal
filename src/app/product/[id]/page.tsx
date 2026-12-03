import { notFound } from "next/navigation";
import { findProduct } from "../../../lib/catalog";
import ProductClient from "./product-client";

/**
 * 상품 페이지 — 서버 컴포넌트.
 * 카탈로그에 없는 id는 여기서 notFound()를 던져 실제 404 상태를 반환한다.
 * (이전에는 클라이언트 페이지가 "상품が見つかりません"를 200으로 렌더해 soft-404였다)
 */
export default function ProductPage({ params }: { params: { id: string } }) {
  if (!findProduct(params.id)) notFound();
  return <ProductClient id={params.id} />;
}
