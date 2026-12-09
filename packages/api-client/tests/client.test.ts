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
});
