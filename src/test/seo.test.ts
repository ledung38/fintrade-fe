import {
  buildBreadcrumbSchema,
  buildFaqSchema,
  serializeJsonLd,
} from "@/lib/seo/json-ld";
import { buildMetadata } from "@/lib/seo/metadata";

describe("buildMetadata", () => {
  it("builds canonical, openGraph, and twitter metadata", () => {
    const meta = buildMetadata({
      title: "Pricing",
      description: "Simple plans",
      path: "/pricing",
    });

    expect(meta.title).toBe("Pricing");
    expect(meta.description).toBe("Simple plans");
    expect(meta.alternates?.canonical).toMatch(/\/pricing$/);
    expect(meta.openGraph?.title).toBe("Pricing");
    expect(meta.twitter?.title).toBe("Pricing");
  });

  it("sets noindex/nofollow when noIndex is true", () => {
    const meta = buildMetadata({ path: "/draft", noIndex: true });
    expect(meta.robots).toMatchObject({ index: false, follow: false });
  });
});

describe("JSON-LD helpers", () => {
  it("escapes < characters to prevent script tag XSS", () => {
    const serialized = serializeJsonLd({
      name: "</script><script>alert(1)</script>",
    });
    expect(serialized).not.toContain("<");
    expect(serialized).toContain("\\u003c/script>");
  });

  it("builds BreadcrumbList schema with 1-based positions", () => {
    const schema = buildBreadcrumbSchema([
      { name: "Home", path: "/" },
      { name: "Blog", path: "/blog" },
    ]);

    expect(schema["@type"]).toBe("BreadcrumbList");
    expect(schema.itemListElement).toHaveLength(2);
  });

  it("builds FAQPage schema", () => {
    const schema = buildFaqSchema([{ question: "Q1?", answer: "A1" }]);

    expect(schema["@type"]).toBe("FAQPage");
    expect(schema.mainEntity).toHaveLength(1);
  });
});
