/**
 * blog.ts — 블로그 포스트 데이터 접근 모듈 (SEO/AEO/GEO)
 *
 * 실제 데이터는 scripts/gen-blog-data.mjs가 content/blog/*.md에서
 * 생성한 blog-data.generated.ts에 있다. node:fs를 쓰지 않으므로
 * Workers 런타임에서도 안전하게 import된다.
 *
 * 글 추가/수정: content/blog/*.md 편집 → npm run build (자동 재생성)
 */
import GENERATED_POSTS from "./blog-data.generated";

export interface BlogFaq {
  q: string;
  a: string;
}

export interface BlogPost {
  slug: string;
  title: string;
  description: string;
  /** ISO date (YYYY-MM-DD) */
  date: string;
  category: string;
  tags: string[];
  faqs: BlogFaq[];
  /** 렌더링된 HTML 본문 */
  html: string;
  /** 마크다운 원문 텍스트 (검색·발췌용) */
  text: string;
  readingMinutes: number;
}

/** 블로그 단일 카테고리 — SEO 집중을 위해 모든 글이 같은 카테고리를 쓴다 */
export const BLOG_CATEGORY = "四柱推命コラム";

const posts: BlogPost[] = GENERATED_POSTS;

export function getAllPosts(): BlogPost[] {
  return posts;
}

export function getPost(slug: string): BlogPost | undefined {
  return posts.find((p) => p.slug === slug);
}
