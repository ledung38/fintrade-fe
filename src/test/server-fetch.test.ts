import {
  buildQueryString,
  createServerClient,
  serverFetch,
  ServerFetchError,
} from "@/services/http/server-fetch";

describe("buildQueryString", () => {
  it("serializes arrays with repeat format by default", () => {
    expect(buildQueryString({ ids: [1, 2], status: "active" })).toBe(
      "ids=1&ids=2&status=active",
    );
  });

  it("supports comma, brackets, and indices array formats", () => {
    expect(buildQueryString({ ids: [1, 2] }, "comma")).toBe("ids=1%2C2");
    expect(buildQueryString({ ids: [1, 2] }, "brackets")).toBe(
      "ids%5B%5D=1&ids%5B%5D=2",
    );
    expect(buildQueryString({ ids: [1, 2] }, "indices")).toBe(
      "ids%5B0%5D=1&ids%5B1%5D=2",
    );
  });

  it("skips null and undefined values and handles nested objects", () => {
    expect(
      buildQueryString({
        page: 1,
        empty: undefined,
        nothing: null,
        filter: { category: "news" },
      }),
    ).toBe("page=1&filter%5Bcategory%5D=news");
  });
});

describe("serverFetch", () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it("fetches JSON with Next.js cache options and query params", async () => {
    const mockFetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ "content-type": "application/json" }),
      json: async () => ({ items: ["a", "b"] }),
    });
    global.fetch = mockFetch as unknown as typeof fetch;

    const data = await serverFetch<{ items: string[] }>("/api/posts", {
      baseUrl: "https://api.example.com",
      params: { page: 2, tags: ["seo", "ssr"] },
      revalidate: 3600,
      tags: ["posts"],
      timeoutMs: 0,
    });

    expect(data).toEqual({ items: ["a", "b"] });
    expect(mockFetch).toHaveBeenCalledWith(
      "https://api.example.com/api/posts?page=2&tags=seo&tags=ssr",
      expect.objectContaining({
        next: { revalidate: 3600, tags: ["posts"] },
      }),
    );
  });

  it("throws ServerFetchError on non-2xx responses", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 404,
      statusText: "Not Found",
      headers: new Headers({ "content-type": "application/json" }),
      json: async () => ({ message: "Missing" }),
    }) as unknown as typeof fetch;

    await expect(
      serverFetch("/api/missing", {
        baseUrl: "https://api.example.com",
        timeoutMs: 0,
      }),
    ).rejects.toBeInstanceOf(ServerFetchError);
  });

  it("supports createServerClient factory with custom defaults", async () => {
    const mockFetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ "content-type": "application/json" }),
      json: async () => ({ ok: true }),
    });
    global.fetch = mockFetch as unknown as typeof fetch;

    const client = createServerClient({
      baseUrl: "https://cms.example.com",
      headers: { "X-Api-Key": "secret" },
      timeoutMs: 0,
    });

    const result = await client.post<{ ok: boolean }>("/items", { name: "x" });
    expect(result).toEqual({ ok: true });
    expect(mockFetch).toHaveBeenCalledWith(
      "https://cms.example.com/items",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ name: "x" }),
      }),
    );
  });
});
