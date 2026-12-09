import { siteConfig } from "@/config/site";

export type JsonLdObject = Record<string, unknown>;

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
 * Safely serializes JSON-LD while escaping `<` to prevent script-tag XSS.
 */
export function serializeJsonLd(data: JsonLdObject | JsonLdObject[]): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export interface OrganizationSchemaOptions {
  name?: string;
  url?: string;
  logo?: string;
  description?: string;
  sameAs?: string[];
  email?: string;
  telephone?: string;
}

export function buildOrganizationSchema(
  options: OrganizationSchemaOptions = {},
): JsonLdObject {
  const defaultSameAs = Object.values(siteConfig.socials).filter(Boolean);
  const sameAs = options.sameAs ?? defaultSameAs;

  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: options.name ?? siteConfig.name,
    url: options.url ?? siteConfig.url,
    logo: resolveUrl(options.logo ?? siteConfig.ogImage),
    description: options.description ?? siteConfig.description,
    ...(options.email || siteConfig.contact.email
      ? { email: options.email ?? siteConfig.contact.email }
      : {}),
    ...(options.telephone || siteConfig.contact.phone
      ? { telephone: options.telephone ?? siteConfig.contact.phone }
      : {}),
    ...(sameAs.length > 0 ? { sameAs } : {}),
  };
}

export interface WebsiteSchemaOptions {
  name?: string;
  url?: string;
  description?: string;
  /** Optional search URL template, e.g. `/search?q={search_term_string}` */
  searchUrlTemplate?: string;
}

export function buildWebsiteSchema(
  options: WebsiteSchemaOptions = {},
): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: options.name ?? siteConfig.name,
    url: options.url ?? siteConfig.url,
    description: options.description ?? siteConfig.description,
    ...(options.searchUrlTemplate
      ? {
          potentialAction: {
            "@type": "SearchAction",
            target: {
              "@type": "EntryPoint",
              urlTemplate: resolveUrl(options.searchUrlTemplate),
            },
            "query-input": "required name=search_term_string",
          },
        }
      : {}),
  };
}

export interface BreadcrumbItem {
  name: string;
  path: string;
}

export function buildBreadcrumbSchema(items: BreadcrumbItem[]): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: resolveUrl(item.path),
    })),
  };
}

export interface ArticleSchemaOptions {
  headline: string;
  description: string;
  path: string;
  image?: string;
  datePublished: string;
  dateModified?: string;
  authorName?: string;
}

export function buildArticleSchema(
  options: ArticleSchemaOptions,
): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: options.headline,
    description: options.description,
    mainEntityOfPage: resolveUrl(options.path),
    image: resolveUrl(options.image ?? siteConfig.ogImage),
    datePublished: options.datePublished,
    dateModified: options.dateModified ?? options.datePublished,
    author: {
      "@type": "Organization",
      name: options.authorName ?? siteConfig.name,
    },
    publisher: {
      "@type": "Organization",
      name: siteConfig.name,
      logo: {
        "@type": "ImageObject",
        url: resolveUrl(siteConfig.ogImage),
      },
    },
  };
}

export interface FaqItem {
  question: string;
  answer: string;
}

export function buildFaqSchema(items: FaqItem[]): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };
}
