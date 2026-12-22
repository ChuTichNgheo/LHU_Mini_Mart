import type {
  BlogPostDetail,
  Campus,
  Category,
  DeliverySlot,
  Product,
  Vendor,
} from "@lhu-mini-mart/shared-types";

/**
 * Dữ liệu thực đơn dự phòng chuẩn LHU (chỉ dùng khi kết nối API tạm gián đoạn).
 * Giữ UUID hợp lệ 100% tương thích chặt với Delivery Engine.
 */
const CAMPUS_CS3_ID = "44444444-4444-4444-8444-444444444403";
const CAMPUS_KTX_ID = "44444444-4444-4444-8444-444444444408";
const CAMPUS_DUOC_ID = "44444444-4444-4444-8444-444444444407";
const CAMPUS_CS1_ID = "44444444-4444-4444-8444-444444444401";
const CAMPUS_CS2_ID = "44444444-4444-4444-8444-444444444402";

const VENDOR_CO_A_ID = "22222222-2222-4222-8222-222222222201";
const VENDOR_CHU_B_ID = "22222222-2222-4222-8222-222222222202";
const VENDOR_KHO_LHU_ID = "22222222-2222-4222-8222-222222222203";

const CAT_FOOD_ID = "33333333-3333-4333-8333-333333333301";
const CAT_DRINKS_ID = "33333333-3333-4333-8333-333333333302";
const CAT_SNACKS_ID = "33333333-3333-4333-8333-333333333303";
const CAT_STATIONERY_ID = "33333333-3333-4333-8333-333333333304";

export const FALLBACK_CAMPUSES: Campus[] = [
  {
    id: CAMPUS_CS3_ID,
    short_code: "3",
    name: "Cơ sở 3 (Khu Bửu Long)",
    status: "ACTIVE",
    map_x: 106.7988,
    map_y: 10.9612,
    is_pinned: true,
  },
  {
    id: CAMPUS_KTX_ID,
    short_code: "K",
    name: "Ký túc xá LHU",
    status: "ACTIVE",
    map_x: 106.7996,
    map_y: 10.9631,
    is_pinned: true,
  },
  {
    id: CAMPUS_DUOC_ID,
    short_code: "D",
    name: "Cơ sở D (Xưởng thực hành)",
    status: "ACTIVE",
    map_x: 106.7975,
    map_y: 10.9624,
    is_pinned: true,
  },
  {
    id: CAMPUS_CS1_ID,
    short_code: "1",
    name: "Cơ sở 1 (Huỳnh Văn Nghệ)",
    status: "ACTIVE",
    map_x: 106.8031,
    map_y: 10.9535,
    is_pinned: true,
  },
  {
    id: CAMPUS_CS2_ID,
    short_code: "2",
    name: "Cơ sở 2 (Hội trường)",
    status: "ACTIVE",
    map_x: 106.8042,
    map_y: 10.9548,
    is_pinned: true,
  },
  {
    id: "44444444-4444-4444-8444-444444444404",
    short_code: "4",
    name: "Cơ sở 4",
    status: "LOCKED",
    map_x: null,
    map_y: null,
    is_pinned: false,
  },
  {
    id: "44444444-4444-4444-8444-444444444405",
    short_code: "5",
    name: "Cơ sở 5",
    status: "LOCKED",
    map_x: null,
    map_y: null,
    is_pinned: false,
  },
  {
    id: "44444444-4444-4444-8444-444444444406",
    short_code: "6",
    name: "Cơ sở 6",
    status: "LOCKED",
    map_x: null,
    map_y: null,
    is_pinned: false,
  },
  {
    id: "44444444-4444-4444-8444-444444444409",
    short_code: "T",
    name: "Cơ sở T (Khu thể thao)",
    status: "LOCKED",
    map_x: null,
    map_y: null,
    is_pinned: false,
  },
];

export const FALLBACK_SLOTS: DeliverySlot[] = [
  {
    id: "55555555-5555-4555-8555-555555555501",
    code: "TRUA_1130",
    label: "Đợt Trưa",
    order_cutoff_at: "11:30",
    collect_start_at: "11:35",
    pickup_start_at: "11:55",
    pickup_end_at: "12:25",
    reminder_at: "12:15",
    is_active: true,
  },
];

export const FALLBACK_CATEGORIES: Category[] = [
  {
    id: CAT_FOOD_ID,
    slug: "food",
    name: "Đồ ăn",
    color_token: "orange",
    icon_name: "utensils",
    sort_order: 1,
    is_core: true,
  },
  {
    id: CAT_DRINKS_ID,
    slug: "drinks",
    name: "Nước uống",
    color_token: "sky",
    icon_name: "cup-soda",
    sort_order: 2,
    is_core: true,
  },
  {
    id: CAT_SNACKS_ID,
    slug: "snacks",
    name: "Đồ ăn vặt",
    color_token: "amber",
    icon_name: "cookie",
    sort_order: 3,
    is_core: true,
  },
  {
    id: CAT_STATIONERY_ID,
    slug: "stationery",
    name: "Học tập",
    color_token: "blue",
    icon_name: "pen-tool",
    sort_order: 4,
    is_core: true,
  },
];

export const FALLBACK_PRODUCTS: Product[] = [
  {
    id: "66666666-6666-4666-8666-666666666601",
    vendor_id: VENDOR_CO_A_ID,
    category_id: CAT_FOOD_ID,
    source_type: "PARTNER_FOOD",
    sku: null,
    slug: "com-tam-suon-bi-cha-co-a",
    name: "Cơm tấm sườn bì chả Cô A",
    description: "Sườn nướng mật ong, bì, chả trứng kèm canh rong biển nóng hổi.",
    base_price: 28000,
    capacity_units: 1,
    is_active: true,
    image_url: null,
    quick_notes: ["Không hành", "Ít cơm", "Thêm ớt", "Nước mắm riêng", "Không đồ chua"],
    tags: ["Bán chạy", "Nóng hổi"],
    rating_avg: 4.9,
    review_count: 142,
    sold_today: 24,
  },
  {
    id: "66666666-6666-4666-8666-666666666602",
    vendor_id: VENDOR_CO_A_ID,
    category_id: CAT_FOOD_ID,
    source_type: "PARTNER_FOOD",
    sku: null,
    slug: "com-ga-xoi-mo-gion-da",
    name: "Cơm gà xối mỡ giòn da",
    description: "Đùi gà góc tư chiên giòn, cơm chiên tỏi kèm dưa leo & tương ớt.",
    base_price: 30000,
    capacity_units: 1,
    is_active: true,
    image_url: null,
    quick_notes: ["Tách nước tương", "Ít cơm", "Thêm tương ớt", "Không dưa leo"],
    tags: ["Giòn rụm", "Đủ năng lượng"],
    rating_avg: 4.8,
    review_count: 98,
    sold_today: 19,
  },
  {
    id: "66666666-6666-4666-8666-666666666603",
    vendor_id: VENDOR_CHU_B_ID,
    category_id: CAT_FOOD_ID,
    source_type: "PARTNER_FOOD",
    sku: null,
    slug: "banh-mi-thit-nuong-cha-lua",
    name: "Bánh mì thịt nướng chả lụa",
    description: "Ổ nóng giòn, pate nhà làm, đồ chua & rau ngò đầy đặn.",
    base_price: 18000,
    capacity_units: 1,
    is_active: true,
    image_url: null,
    quick_notes: ["Không ớt", "Không ngò", "Ít đồ chua", "Thêm pate"],
    tags: ["Dưới 20k", "Nhanh gọn"],
    rating_avg: 4.9,
    review_count: 116,
    sold_today: 31,
  },
  {
    id: "66666666-6666-4666-8666-666666666604",
    vendor_id: VENDOR_CHU_B_ID,
    category_id: CAT_FOOD_ID,
    source_type: "PARTNER_FOOD",
    sku: null,
    slug: "xoi-ga-xe-hanh-phi",
    name: "Xôi gà xé hành phi",
    description: "Nếp dẻo thơm, gà xé phay, trứng cút & mỡ hành béo ngậy.",
    base_price: 20000,
    capacity_units: 1,
    is_active: true,
    image_url: null,
    quick_notes: ["Không hành phi", "Không mỡ hành", "Thêm tương ớt"],
    tags: ["No lâu", "Cứu đói"],
    rating_avg: 4.7,
    review_count: 74,
    sold_today: 15,
  },
  {
    id: "66666666-6666-4666-8666-666666666605",
    vendor_id: VENDOR_KHO_LHU_ID,
    category_id: CAT_DRINKS_ID,
    source_type: "LHU_RETAIL",
    sku: "DRK-TD-01",
    slug: "tra-dao-cam-sa-size-l",
    name: "Trà đào cam sả size L",
    description: "Thanh mát, 2 miếng đào giòn giải nhiệt giữa giờ học.",
    base_price: 18000,
    capacity_units: 1,
    is_active: true,
    image_url: null,
    quick_notes: ["Ít đường", "Ít đá", "Đá riêng"],
    tags: ["Giải nhiệt"],
    rating_avg: 4.8,
    review_count: 89,
    sold_today: 27,
  },
  {
    id: "66666666-6666-4666-8666-666666666606",
    vendor_id: VENDOR_KHO_LHU_ID,
    category_id: CAT_DRINKS_ID,
    source_type: "LHU_RETAIL",
    sku: "DRK-AQ-500",
    slug: "nuoc-suoi-aquafina-500ml",
    name: "Nước suối Aquafina 500ml",
    description: "Ướp lạnh sẵn tại kho LHU, giao nhanh kèm mọi đơn.",
    base_price: 6000,
    capacity_units: 1,
    is_active: true,
    image_url: null,
    quick_notes: ["Lấy chai lạnh", "Lấy chai thường"],
    tags: ["Ướp lạnh", "Phòng thi"],
    rating_avg: 5.0,
    review_count: 65,
    sold_today: 42,
  },
  {
    id: "66666666-6666-4666-8666-666666666607",
    vendor_id: VENDOR_KHO_LHU_ID,
    category_id: CAT_SNACKS_ID,
    source_type: "LHU_RETAIL",
    sku: "SNK-BTT-01",
    slug: "banh-trang-tron-muoi-tom-tac",
    name: "Bánh tráng trộn muối tôm tắc",
    description: "Khô bò, đậu phộng, hành phi, tắc tươi vị chua cay vừa miệng.",
    base_price: 15000,
    capacity_units: 1,
    is_active: true,
    image_url: null,
    quick_notes: ["Ít cay", "Không hành phi", "Tách sốt tắc"],
    tags: ["Hot LHU"],
    rating_avg: 4.9,
    review_count: 112,
    sold_today: 22,
  },
  {
    id: "66666666-6666-4666-8666-666666666608",
    vendor_id: VENDOR_KHO_LHU_ID,
    category_id: CAT_SNACKS_ID,
    source_type: "LHU_RETAIL",
    sku: "SNK-OIS-02",
    slug: "snack-bi-do-rong-bien-gion",
    name: "Snack bí đỏ & rong biển giòn",
    description: "Gói lớn ăn vặt nhóm học bài tại thư viện & KTX.",
    base_price: 12000,
    capacity_units: 1,
    is_active: true,
    image_url: null,
    quick_notes: ["Giao kèm ống hút/khăn giấy"],
    tags: ["Nhóm học bài"],
    rating_avg: 4.7,
    review_count: 41,
    sold_today: 11,
  },
  {
    id: "66666666-6666-4666-8666-666666666609",
    vendor_id: VENDOR_KHO_LHU_ID,
    category_id: CAT_STATIONERY_ID,
    source_type: "LHU_RETAIL",
    sku: "VPP-BUT-027",
    slug: "combo-2-but-bi-tl027-but-chi-2b",
    name: "Combo 2 Bút bi TL-027 + Bút chì 2B",
    description: "Bộ cứu nguy phòng thi trắc nghiệm: mực đều, tẩy sạch.",
    base_price: 14000,
    capacity_units: 1,
    is_active: true,
    image_url: null,
    quick_notes: ["Bút mực xanh", "Bút mực đen"],
    tags: ["Phòng thi", "Giao gấp"],
    rating_avg: 5.0,
    review_count: 83,
    sold_today: 16,
  },
  {
    id: "66666666-6666-4666-8666-666666666610",
    vendor_id: VENDOR_KHO_LHU_ID,
    category_id: CAT_STATIONERY_ID,
    source_type: "LHU_RETAIL",
    sku: "VPP-A4-20",
    slug: "xap-20-to-giay-thi-a4-double-a",
    name: "Xấp 20 tờ giấy thi / A4 Double A",
    description: "Giấy trắng dày 80gsm, kèm thước kẻ 20cm sẵn sàng vào phòng.",
    base_price: 10000,
    capacity_units: 1,
    is_active: true,
    image_url: null,
    quick_notes: ["Giấy đôi kẻ ngang", "Giấy A4 trắng"],
    tags: ["Phòng thi"],
    rating_avg: 4.9,
    review_count: 52,
    sold_today: 13,
  },
];

export interface SuggestedCoupon {
  code: string;
  headline: string;
  condition: string;
  minOrderVnd: number;
  discountLabel: string;
}

export const SUGGESTED_COUPONS: SuggestedCoupon[] = [
  {
    code: "LHU10K",
    headline: "Giảm 10.000đ chào mừng SV LHU",
    condition: "Đơn từ 30.000đ · Toàn sàn LHU",
    minOrderVnd: 30000,
    discountLabel: "-10.000đ",
  },
  {
    code: "SINHVIEN",
    headline: "Giảm 15% ưu đãi Sinh viên",
    condition: "Đơn từ 20.000đ · Tối đa 15.000đ",
    minOrderVnd: 20000,
    discountLabel: "-15%",
  },
];

const VENDOR_STUDENT_SHOP_ID = "22222222-2222-4222-8222-222222222204";
const OWNER_PLACEHOLDER_ID = "99999999-9999-4999-8999-999999999901";

export const FALLBACK_VENDORS: Vendor[] = [
  {
    id: VENDOR_CO_A_ID,
    owner_user_id: OWNER_PLACEHOLDER_ID,
    name: "Cơm Tấm Cô A — Hẻm Cơ sở 3",
    short_name: "Cơm Cô A",
    slug: "com-tam-co-a",
    cover_image_url: null,
    story:
      "Quán cơm tấm gia truyền hơn 12 năm sát cổng Cơ sở 3 ĐH Lạc Hồng. Cam kết giá gốc tại quán 0% đội giá, sườn nướng mật ong mỗi sáng.",
    vendor_type: "PARTNER",
    campus_ids: [CAMPUS_CS3_ID, CAMPUS_KTX_ID, CAMPUS_DUOC_ID],
    confirmation_mode: "SELF_MANAGED",
    vendor_status: "OPEN",
    total_portions_per_slot: 60,
    current_commission_rate: 0.05,
    map_x: 106.7985,
    map_y: 10.961,
    is_pinned: true,
    approval_status: "APPROVED",
    supported_fulfillment: ["STATION_BATCH"],
  },
  {
    id: VENDOR_CHU_B_ID,
    owner_user_id: OWNER_PLACEHOLDER_ID,
    name: "Bánh Mì & Xôi Chú B — Cổng Bửu Long",
    short_name: "Bánh Mì Chú B",
    slug: "banh-mi-xoi-chu-b",
    cover_image_url: null,
    story:
      "Ổ bánh mì nóng giòn và xôi gà xé quen thuộc của sinh viên LHU trước giờ vào lớp sáng & trưa.",
    vendor_type: "PARTNER",
    campus_ids: [CAMPUS_CS3_ID, CAMPUS_KTX_ID, CAMPUS_DUOC_ID],
    confirmation_mode: "SELF_MANAGED",
    vendor_status: "OPEN",
    total_portions_per_slot: 80,
    current_commission_rate: 0.05,
    map_x: 106.7992,
    map_y: 10.9616,
    is_pinned: true,
    approval_status: "APPROVED",
    supported_fulfillment: ["STATION_BATCH"],
  },
  {
    id: VENDOR_KHO_LHU_ID,
    owner_user_id: OWNER_PLACEHOLDER_ID,
    name: "Kho Bán Lẻ LHU Mini Mart",
    short_name: "Kho LHU",
    slug: "kho-lhu-mini-mart",
    cover_image_url: null,
    story:
      "Kho tiện ích nội bộ LHU luôn sẵn nước ướp lạnh, snack, bút bi, bút chì 2B, giấy thi A4 giao kèm mọi đợt không tăng phí ship.",
    vendor_type: "LHU_INTERNAL",
    campus_ids: [CAMPUS_CS1_ID, CAMPUS_CS2_ID, CAMPUS_CS3_ID, CAMPUS_KTX_ID, CAMPUS_DUOC_ID],
    confirmation_mode: "SELF_MANAGED",
    vendor_status: "OPEN",
    total_portions_per_slot: 500,
    current_commission_rate: 0,
    map_x: 106.7988,
    map_y: 10.9612,
    is_pinned: true,
    approval_status: "APPROVED",
    supported_fulfillment: ["STATION_BATCH"],
  },
  {
    id: VENDOR_STUDENT_SHOP_ID,
    owner_user_id: OWNER_PLACEHOLDER_ID,
    name: "Góc Handmade & Bút Vẽ — CLB CNTT LHU",
    short_name: "Shop SV CNTT",
    slug: "goc-handmade-cntt-lhu",
    cover_image_url: null,
    story:
      "Gian hàng khởi nghiệp của nhóm sinh viên Khoa CNTT LHU: móc khóa len handmade, sticker LHU và bánh tráng tự trộn sạch sẽ. Hỗ trợ tự giao sân trường 0đ ship!",
    vendor_type: "STUDENT_SHOP",
    campus_ids: [CAMPUS_CS3_ID, CAMPUS_KTX_ID],
    confirmation_mode: "SELF_MANAGED",
    vendor_status: "OPEN",
    total_portions_per_slot: 30,
    current_commission_rate: 0.02,
    map_x: 106.7988,
    map_y: 10.9612,
    is_pinned: false,
    student_faculty: "Khoa Công nghệ Thông tin",
    approval_status: "APPROVED",
    supported_fulfillment: ["STATION_BATCH", "CAMPUS_MEETUP"],
  },
];

export const FALLBACK_BLOG_DETAILS: BlogPostDetail[] = [
  {
    id: "preview-1",
    slug: "top-quan-com-trua-gia-goc-quanh-cs3-lhu",
    title: "Top 5 quán cơm trưa giá gốc dưới 30k quanh Cơ sở 3 ĐH Lạc Hồng",
    excerpt:
      "Tổng hợp các quán cơm tấm, cơm gà, bún thịt nướng ngon – sạch – 0% đội giá, nhận gọn tại trạm ngăn A–F lúc 12h trưa.",
    category_slug: "an-gi-quanh-lhu",
    cover_image_url: "",
    cover_image_credit: "LHU Mini Mart Editorial",
    status: "PUBLISHED",
    reading_time_minutes: 4,
    published_at: "2026-12-01T04:00:00Z",
    updated_at: "2026-12-09T04:00:00Z",
    meta_title: "Top 5 quán cơm trưa giá gốc dưới 30k quanh Cơ sở 3 ĐH Lạc Hồng",
    meta_description:
      "Gợi ý quán cơm tấm, cơm gà, bánh mì ngon sạch 0% đội giá quanh Cơ sở 3 LHU, gom đơn giao trạm ngăn A–F chỉ 3.000đ.",
    tags: ["cơm trưa LHU", "cơ sở 3", "0% đội giá"],
    content_markdown: `## Vì sao nên đặt cơm theo đợt trưa 11:30 tại Cơ sở 3?
Giờ tan ca trưa tại Cơ sở 3 (Khu Bửu Long) luôn rất đông, xếp hàng giữa nắng Biên Hòa vừa mất thời gian vừa dễ trễ ca chiều. Đặt trước 11:30 trên LHU Mini Mart giúp bạn giữ đúng **giá gốc tại quán 0% đội giá** và nhận gọn tại Trạm Ngăn A–F.

## 1. Cơm tấm sườn bì chả Cô A (28.000đ)
Miếng sườn nướng mật ong mềm thơm, bì chả đầy đặn kèm canh rong biển nóng hổi. Bạn có thể bấm chọn chip **Không hành** hoặc **Nước mắm riêng** chỉ trong 1 chạm.

[[product:com-tam-suon-bi-cha-co-a]]

## 2. Cơm gà xối mỡ giòn da (30.000đ)
Lựa chọn chắc bụng nhất cho những ngày học liền 2 ca thực hành. Đùi gà góc tư chiên vàng rụm kết hợp cơm chiên tỏi thơm lừng.

[[product:com-ga-xoi-mo-gion-da]]

## 3. Mẹo ghép nước uống không tốn thêm phí ship
Khi đã đặt cơm từ quán đối tác, bạn có thể chọn thêm nước suối ướp lạnh hoặc trà đào từ **Kho LHU** để nhận cùng một kiện hàng với chi phí tối ưu nhất.

[[product:tra-dao-cam-sa-size-l]]`,
    related_posts: [],
  },
  {
    id: "preview-2",
    slug: "checklist-do-dung-phong-thi-trac-nghiem-lhu",
    title: "Checklist đồ dùng phòng thi trắc nghiệm: Bút chì 2B, tẩy & giấy A4",
    excerpt:
      "Đừng để sát giờ thi mới phát hiện hết mực! Xem ngay bộ cứu nguy phòng thi giao nhanh từ kho LHU Mini Mart.",
    category_slug: "goc-hoc-tap-mua-thi",
    cover_image_url: "",
    cover_image_credit: "LHU Mini Mart Editorial",
    status: "PUBLISHED",
    reading_time_minutes: 3,
    published_at: "2026-12-03T04:00:00Z",
    updated_at: "2026-12-09T04:00:00Z",
    meta_title: "Checklist đồ dùng phòng thi trắc nghiệm ĐH Lạc Hồng",
    meta_description:
      "Danh sách dụng cụ cần thiết trước khi vào phòng thi LHU: bút bi TL-027, bút chì 2B, giấy thi Double A và nước suối lạnh.",
    tags: ["phòng thi LHU", "bút chì 2B", "đồ dùng học tập"],
    content_markdown: `## 3 món bắt buộc kiểm tra trước khi bước vào phòng thi
- **2 cây bút bi cùng màu mực** (xanh hoặc đen) phòng trường hợp tắc mực giữa chừng.
- **Bút chì 2B + gôm sạch** để tô phiếu trắc nghiệm máy chấm không bị lem.
- **Thẻ sinh viên** và 1 chai nước suối không nhãn nếu giám thị cho phép.

## Bộ cứu nguy phòng thi sẵn tại Kho LHU
Nếu quên đồ sát giờ, bật ngay chế độ **Phòng thi** trên trang chủ để đặt nhanh bộ combo chuẩn:

[[product:combo-2-but-bi-tl027-but-chi-2b]]

[[product:xap-20-to-giay-thi-a4-double-a]]

[[product:nuoc-suoi-aquafina-500ml]]`,
    related_posts: [],
  },
  {
    id: "preview-3",
    slug: "combo-an-vat-nuoc-uong-hoc-nhom-thu-vien",
    title: "Gợi ý combo đồ ăn vặt & trà đào cam sả cho buổi học nhóm tại thư viện",
    excerpt:
      "Chia nhóm đặt chung 1 đợt ship chỉ từ 3.000đ, vừa tiết kiệm vừa tiếp năng lượng xuyên chiều không cần ra cổng.",
    category_slug: "do-an-vat-nuoc-uong",
    cover_image_url: "",
    cover_image_credit: "LHU Mini Mart Editorial",
    status: "PUBLISHED",
    reading_time_minutes: 3,
    published_at: "2026-12-05T04:00:00Z",
    updated_at: "2026-12-09T04:00:00Z",
    meta_title: "Combo đồ ăn vặt & trà đào học nhóm tại thư viện LHU",
    meta_description:
      "Gợi ý bánh tráng trộn, snack giòn và trà đào size L cho nhóm sinh viên LHU ôn thi tại thư viện & KTX.",
    tags: ["ăn vặt LHU", "trà đào", "học nhóm"],
    content_markdown: `## Gộp đơn cùng nhóm bạn — Ship chỉ từ 3.000đ
Thay vì mỗi người đặt lẻ 1 đơn tốn phí ship cao, cả nhóm 3–4 bạn chỉ cần gom chung vào 1 giỏ hàng trên LHU Mini Mart và chia đều phí giao đợt siêu rẻ.

## Combo nạp năng lượng được đặt nhiều nhất
[[product:banh-trang-tron-muoi-tom-tac]]

[[product:tra-dao-cam-sa-size-l]]`,
    related_posts: [],
  },
  {
    id: "preview-4",
    slug: "huong-dan-nhan-hang-ma-4-ky-tu-tram-a-f",
    title: "Hướng dẫn đặt đồ 4 chạm & nhận hàng bằng mã 4 ký tự tại trạm A–F",
    excerpt:
      "Cách đọc mã nhận kiểu B482 bảo mật tuyệt đối không lộ MSSV, cùng quy trình giao điểm dự phòng khi bạn kẹt tiết học.",
    category_slug: "cam-nang-lhu-mini-mart",
    cover_image_url: "",
    cover_image_credit: "LHU Mini Mart Editorial",
    status: "PUBLISHED",
    reading_time_minutes: 2,
    published_at: "2026-12-07T04:00:00Z",
    updated_at: "2026-12-09T04:00:00Z",
    meta_title: "Hướng dẫn đặt đồ 4 chạm & nhận hàng bằng mã 4 ký tự tại trạm A–F LHU",
    meta_description:
      "Quy trình nhận hàng siêu nhanh trong 15 giây tại Trạm Ngăn A–F ĐH Lạc Hồng bằng mã B482 bảo mật Privacy-by-Design.",
    tags: ["hướng dẫn", "trạm A-F", "bảo mật MSSV"],
    content_markdown: `## Quy trình nhận hàng 15 giây tại Trạm Ngăn A–F
- Bước 1: Mở thẻ **Boarding Pass** trong mục Đơn hàng (ví dụ: mã **B482 · Ngăn B**).
- Bước 2: Đi thẳng tới đúng Ngăn B tại trạm cổng cơ sở bạn đã chọn.
- Bước 3: Đọc mã **B482** + **PIN phụ** cho Shipper và nhận túi hàng nóng hổi.

## Bảo mật Privacy-by-Design
Tem dán trên túi hàng tuyệt đối **không in MSSV, không in họ tên đầy đủ và không in số điện thoại** để bảo vệ dữ liệu cá nhân của sinh viên theo Luật 91/2025/QH15.`,
    related_posts: [],
  },
];
