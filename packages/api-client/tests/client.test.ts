import { describe, expect, it, vi } from "vitest";
import { ApiClientError, createLhuApiClient } from "../src/index.js";

describe("@lhu-mini-mart/api-client", () => {
  it("attaches Bearer token and unwraps ApiResponse envelope", async () => {
    const mockFetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      expect(headers.get("Authorization")).toBe("Bearer jwt-token-123");
      expect(String(url)).toBe("http://localhost:8000/api/v1/catalog/products?budget_tier=UNDER_20K");

      return new Response(
        JSON.stringify({
          success: true,
          data: [{ id: "11111111-1111-4111-8111-111111111111", name: "Bút bi TL" }],
          request_id: "req-1",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as unknown as typeof fetch;

    const client = createLhuApiClient({
      baseUrl: "http://localhost:8000/",
      getAccessToken: () => "jwt-token-123",
      fetchImpl: mockFetch,
    });

    const items = await client.listProducts({ budget_tier: "UNDER_20K" });
    expect(items).toHaveLength(1);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("throws typed ApiClientError on non-2xx API error responses", async () => {
    const mockFetch = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          code: "RATE_LIMITED",
          message: "Quá nhiều yêu cầu",
          request_id: "req-429",
        }),
        { status: 429, headers: { "Content-Type": "application/json" } }
      );
    }) as unknown as typeof fetch;

    const client = createLhuApiClient({
      baseUrl: "http://localhost:8000",
      fetchImpl: mockFetch,
    });

    await expect(client.health()).rejects.toMatchObject({
      name: "ApiClientError",
      status: 429,
      code: "RATE_LIMITED",
      requestId: "req-429",
    } satisfies Partial<ApiClientError>);
  });

  it("supports Campus-First endpoints (bulk status, pinning, campus_ids & map config)", async () => {
    const calls: Array<{ url: string; method: string; body?: string }> = [];
    const mockFetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({
        url: String(url),
        method: init?.method ?? "GET",
        body: typeof init?.body === "string" ? init.body : undefined,
      });
      return new Response(
        JSON.stringify({ success: true, data: [], request_id: "req-cf" }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as unknown as typeof fetch;

    const client = createLhuApiClient({
      baseUrl: "http://localhost:8000",
      fetchImpl: mockFetch,
    });

    await client.bulkUpdateCampusStatus({
      campus_ids: ["11111111-1111-4111-8111-111111111111"],
      status: "ACTIVE",
    });
    await client.seedDefaultCampuses();
    await client.seedCoreCategories();
    await client.pinCampus("11111111-1111-4111-8111-111111111111", {
      map_x: 106.7988,
      map_y: 10.9612,
      is_pinned: true,
    });
    await client.listVendors({ campus_id: "11111111-1111-4111-8111-111111111111" });
    await client.listProducts({ campus_id: "11111111-1111-4111-8111-111111111111" });
    await client.updateShipperCampuses("22222222-2222-4222-8222-222222222222", {
      campus_ids: ["11111111-1111-4111-8111-111111111111"],
    });
    await client.listCampusPresets();

    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual([
      "PATCH http://localhost:8000/api/v1/campuses/bulk-status",
      "POST http://localhost:8000/api/v1/campuses/seed-default",
      "POST http://localhost:8000/api/v1/catalog/categories/seed-core",
      "PATCH http://localhost:8000/api/v1/campuses/11111111-1111-4111-8111-111111111111/pin",
      "GET http://localhost:8000/api/v1/vendors?campus_id=11111111-1111-4111-8111-111111111111",
      "GET http://localhost:8000/api/v1/catalog/products?campus_id=11111111-1111-4111-8111-111111111111",
      "PUT http://localhost:8000/api/v1/allocation/shippers/22222222-2222-4222-8222-222222222222/campuses",
      "GET http://localhost:8000/api/v1/allocation/campus-presets",
    ]);
  });

  it("reads and updates feature flags with default normalization", async () => {
    const calls: Array<{ url: string; method: string; body?: string; auth?: string | null }> = [];
    const mockFetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      calls.push({
        url: String(url),
        method: init?.method ?? "GET",
        body: typeof init?.body === "string" ? init.body : undefined,
        auth: headers.get("Authorization"),
      });

      if ((init?.method ?? "GET") === "GET") {
        return new Response(
          JSON.stringify({
            success: true,
            data: { enable_reviews: true, enable_blog_cms: "invalid" },
            request_id: "req-flags-get",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      return new Response(
        JSON.stringify({
          success: true,
          data: {
            enable_student_shop: true,
            enable_ai_assistant: false,
            enable_blog_cms: false,
            enable_express_delivery: false,
            enable_reviews: true,
            enable_admin_map_home: false,
            enable_promotions: false,
          },
          request_id: "req-flags-put",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as unknown as typeof fetch;

    const client = createLhuApiClient({
      baseUrl: "http://localhost:8000",
      getAccessToken: () => "admin-jwt",
      fetchImpl: mockFetch,
    });

    const flags = await client.getFeatureFlags();
    expect(flags).toEqual({
      enable_student_shop: false,
      enable_ai_assistant: true,
      enable_blog_cms: true,
      enable_express_delivery: false,
      enable_reviews: true,
      enable_admin_map_home: true,
      enable_promotions: true,
    });

    const updated = await client.updateFeatureFlags({ enable_student_shop: true });
    expect(updated.enable_student_shop).toBe(true);
    expect(updated.enable_reviews).toBe(true);
    expect(updated.enable_promotions).toBe(false);

    expect(calls).toEqual([
      {
        url: "http://localhost:8000/api/v1/config/flags",
        method: "GET",
        body: undefined,
        auth: "Bearer admin-jwt",
      },
      {
        url: "http://localhost:8000/api/v1/ops/feature-flags",
        method: "PUT",
        body: JSON.stringify({ enable_student_shop: true }),
        auth: "Bearer admin-jwt",
      },
    ]);
  });
});
