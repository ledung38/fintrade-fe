import { cache } from "react";
import { serverFetch } from "@/services/http/server-fetch";

export interface ExampleArticle {
  id: string;
  slug: string;
  title: string;
  description: string;
  publishedAt: string;
}

export const CACHE_TAGS = {
  ARTICLES: "articles",
  articleBySlug: (slug: string) => `article-${slug}`,
} as const;

/**
 * Reference Server Component data fetching pattern:
 * - Uses native `serverFetch` for Next.js Data Cache + On-Demand ISR (`tags`)
 * - Wrapped with `React.cache()` to deduplicate calls between `generateMetadata()` and `Page`
 * - Graceful fallback so SSR pages never crash if CMS/API is temporarily unavailable
 */
export const getArticleBySlug = cache(
  async (slug: string): Promise<ExampleArticle | null> => {
    try {
      return await serverFetch<ExampleArticle>(`/api/articles/${slug}`, {
        revalidate: 3600,
        tags: [CACHE_TAGS.ARTICLES, CACHE_TAGS.articleBySlug(slug)],
      });
    } catch (error) {
      console.error(`Failed to fetch article "${slug}":`, error);
      return null;
    }
  },
);
