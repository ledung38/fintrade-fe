import type { Metadata } from "next";
import { siteConfig } from "@/config/site";

export interface BuildMetadataOptions {
  title?: string;
  description?: string;
  path?: string;
  image?: string;
  imageAlt?: string;
  keywords?: string[];
  noIndex?: boolean;
  type?: "website" | "article";
  publishedTime?: string;
  modifiedTime?: string;
  authors?: string[];
  languages?: Record<string, string>;
}

function resolveUrl(pathOrUrl: string): string {
  if (/^https?:\/\//i.test(pathOrUrl)) {
    return pathOrUrl;
  }
  const normalizedPath = pathOrUrl.startsWith("/")
    ? pathOrUrl
    : `/${pathOrUrl}`;
  return normalizedPath === "/"
    ? siteConfig.url
    : `${siteConfig.url}${normalizedPath}`;
}

/**
 * Generates consistent Next.js Metadata (canonical, OpenGraph, Twitter, robots)
 * for any App Router page or `generateMetadata()` function.
 */
export function buildMetadata(options: BuildMetadataOptions = {}): Metadata {
  const {
    title,
    description = siteConfig.description,
    path = "/",
    image = siteConfig.ogImage,
    imageAlt,
    keywords,
    noIndex = false,
    type = "website",
    publishedTime,
    modifiedTime,
    authors,
    languages,
  } = options;

  const canonicalUrl = resolveUrl(path);
  const ogImageUrl = resolveUrl(image);
  const resolvedTitle = title ?? siteConfig.name;
  const resolvedImageAlt = imageAlt ?? resolvedTitle;

  return {
    ...(title ? { title } : {}),
    description,
    ...(keywords && keywords.length > 0 ? { keywords } : {}),
    ...(authors && authors.length > 0
      ? { authors: authors.map((name) => ({ name })) }
      : {}),
    alternates: {
      canonical: canonicalUrl,
      ...(languages ? { languages } : {}),
    },
    robots: noIndex
      ? {
          index: false,
          follow: false,
          googleBot: { index: false, follow: false },
        }
      : {
          index: true,
          follow: true,
          "max-image-preview": "large",
          "max-snippet": -1,
          "max-video-preview": -1,
          googleBot: "index, follow",
        },
    openGraph: {
      type,
      url: canonicalUrl,
      title: resolvedTitle,
      description,
      siteName: siteConfig.name,
      locale: siteConfig.locale,
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          alt: resolvedImageAlt,
        },
      ],
      ...(type === "article"
        ? {
            publishedTime,
            modifiedTime,
            authors,
          }
        : {}),
    },
    twitter: {
      card: "summary_large_image",
      title: resolvedTitle,
      description,
      images: [ogImageUrl],
      ...(siteConfig.creator ? { creator: siteConfig.creator } : {}),
    },
  };
}
