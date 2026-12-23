import { describe, expect, it } from "vitest";
import { SANDBOX_VENDOR_ORDERS } from "../../lib/sandbox-data";
import {
  aggregatePendingDishes,
  getDraftConfidenceBadge,
  isHybridAlertTriggered,
  summarizeVendorEarnings,
  validateDraftsReadyToPublish,
  verifyPrivacySafePaperLabel,
  type EditableMenuDraft,
} from "./vendor-logic";

describe("T11 — Vendor Portal Logic & Guardrails", () => {
  it("gom tổng số phần các món đang PENDING/ACCEPTED chính xác", () => {
    const batch = aggregatePendingDishes(SANDBOX_VENDOR_ORDERS);
    expect(batch.length).toBe(2);
    expect(batch[0]?.product_name).toBe("Cơm tấm sườn bì chả");
    expect(batch[0]?.total_qty).toBe(2);
    expect(batch[1]?.product_name).toBe("Cơm gà xối mỡ");
    expect(batch[1]?.total_qty).toBe(1);
  });

  it("kích hoạt cảnh báo Hybrid khi đơn PENDING chờ quá 5 phút", () => {
    const now = Date.parse("2026-12-09T11:20:00Z");
    expect(
      isHybridAlertTriggered(
        { prep_status: "PENDING", created_at: "2026-12-09T11:14:00Z" },
        now,
        5
      )
    ).toBe(true);
    expect(
      isHybridAlertTriggered(
        { prep_status: "ACCEPTED", created_at: "2026-12-09T11:10:00Z" },
        now,
        5
      )
    ).toBe(false);
  });

  it("tính đúng tiền quán thực nhận 95% trên các đơn đã hoàn thành", () => {
    const summary = summarizeVendorEarnings(SANDBOX_VENDOR_ORDERS);
    expect(summary.completed_count).toBe(1);
    expect(summary.gross_vnd).toBe(55_000);
    expect(summary.commission_vnd).toBe(2_750);
    expect(summary.net_vendor_vnd).toBe(52_250);
  });

  it("Guardrail 4 lớp: từ chối mở bán nếu món LOW confidence chưa được chọn giá", () => {
    const draftWithoutPrice: EditableMenuDraft = {
      draft_id: "77771111-0000-4000-8000-000000000001",
      vendor_id: "22222222-2222-4222-8222-222222222201",
      status: "DRAFT",
      detected_name: "Thịt kho trứng cút",
      matched_memory_id: null,
      confidence: "LOW",
      suggested_price_vnd: null,
      quick_price_options_vnd: [20_000, 25_000, 30_000, 35_000],
      suggested_max_portions: 20,
      cropped_image_url: "https://example.com/dish.jpg",
      bounding_box: [0, 0, 500, 500],
      confirmed_price_vnd: null,
      max_portions: 20,
    };

    const blocked = validateDraftsReadyToPublish([draftWithoutPrice]);
    expect(blocked.ok).toBe(false);

    const allowed = validateDraftsReadyToPublish([
      { ...draftWithoutPrice, confirmed_price_vnd: 30_000 },
    ]);
    expect(allowed.ok).toBe(true);

    // Chấp nhận URL ảnh /media/... tương đối và báo lỗi thân thiện khi thiếu tên món
    const mediaDraft = validateDraftsReadyToPublish([
      {
        ...draftWithoutPrice,
        draft_id: "non-uuid-fallback-ok",
        cropped_image_url: "/media/products/mon-moi.webp",
        detected_name: "",
        confirmed_price_vnd: 25_000,
      },
    ]);
    expect(mediaDraft.ok).toBe(false);
    if (!mediaDraft.ok) {
      expect(mediaDraft.reason).toContain("nhập tên");
      expect(mediaDraft.reason).not.toContain("vi phạm cấu trúc DRAFT");
    }

    const mediaDraftOk = validateDraftsReadyToPublish([
      {
        ...draftWithoutPrice,
        draft_id: "non-uuid-fallback-ok",
        cropped_image_url: "/media/products/mon-moi.webp",
        detected_name: "Bún bò Huế đặc biệt",
        confirmed_price_vnd: 35_000,
        category_id: "11111111-1111-4111-8111-111111111101",
      },
    ]);
    expect(mediaDraftOk.ok).toBe(true);
  });

  it("chặn mở bán khi thiếu danh mục và phân biệt đúng nhãn AI nhận diện món mới", () => {
    const newDishHighConfidence: EditableMenuDraft = {
      draft_id: "77771111-0000-4000-8000-000000000002",
      vendor_id: "22222222-2222-4222-8222-222222222201",
      status: "DRAFT",
      detected_name: "Bánh mì thịt",
      matched_memory_id: null,
      confidence: "HIGH",
      suggested_price_vnd: null,
      quick_price_options_vnd: [20_000, 25_000, 30_000, 35_000],
      suggested_max_portions: 20,
      cropped_image_url: "/media/products/banh-mi.webp",
      bounding_box: null,
      confirmed_price_vnd: 25_000,
      max_portions: 10,
      category_id: "",
    };

    const blockedEmptyCats = validateDraftsReadyToPublish([newDishHighConfidence], {
      requireCategory: true,
      hasCategories: false,
    });
    expect(blockedEmptyCats.ok).toBe(false);
    if (!blockedEmptyCats.ok) {
      expect(blockedEmptyCats.reason).toContain("chưa có danh mục");
    }

    expect(getDraftConfidenceBadge(newDishHighConfidence)).toEqual({
      label: "AI nhận diện món mới",
      tone: "detected",
    });
    expect(
      getDraftConfidenceBadge({
        confidence: "HIGH",
        matched_memory_id: "99999999-9999-4999-8999-999999999999",
      })
    ).toEqual({
      label: "AI khớp trí nhớ quán",
      tone: "memory",
    });
  });

  it("Privacy-by-Design: Tem giấy từ chối nghiêm ngặt nếu có lọt MSSV hoặc SĐT", () => {
    expect(() =>
      verifyPrivacySafePaperLabel({
        campus_short_code: "3",
        room_code: "B304",
        order_short_code: "042",
        package_index: 1,
        package_total: 2,
        member_code: "122000999",
      })
    ).toThrow();
  });
});
