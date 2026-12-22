# ruff: noqa: E501
"""Dữ liệu 10 bài viết đầu (Chuyên mục 1 & 2) chuẩn SEO thực địa ĐH Lạc Hồng (LHU).

Quy chuẩn biên tập chống văn AI:
- Giọng văn tự nhiên, trực diện như sinh viên LHU chia sẻ kinh nghiệm thật.
- Không bịa tên quán/địa chỉ không có thật; dùng đúng địa bàn 9 cơ sở LHU và quy định sàn.
- Không dùng cú pháp **bold** thô (do parser Markdown chỉ render H2/H3/bullet/đoạn văn/shortcode).
- Mỗi bài đều vượt kiểm tra chặt Pydantic BlogPostCreate (meta_title <= 70, meta_description <= 165).
"""

from __future__ import annotations

import os

SITE_BASE = os.getenv(
    "SEO_ASSET_BASE_URL", "https://nguyen-thanh-loc-126000081.id.vn"
).rstrip("/")

IMG_FOOD = f"{SITE_BASE}/images/clay/food.jpg"
IMG_DRINKS = f"{SITE_BASE}/images/clay/drinks.jpg"
IMG_SNACKS = f"{SITE_BASE}/images/clay/snacks.jpg"
IMG_STATIONERY = f"{SITE_BASE}/images/clay/stationery.jpg"

CREDIT_CLAY = "Minh họa 3D Clay độc quyền — LHU Mini Mart"

ARTICLES_PART_1: list[dict[str, object]] = [
    # =========================================================================
    # CHUYÊN MỤC 1: ĂN GÌ QUANH LHU (an-gi-quanh-lhu) — 5 bài
    # =========================================================================
    {
        "slug": "com-trua-gia-goc-duoi-30k-quanh-co-so-3-lhu",
        "title": "Gợi ý bữa trưa giá gốc dưới 30k quanh Cơ sở 3 ĐH Lạc Hồng",
        "excerpt": "Lịch học dày ở Cơ sở 3 khu Bửu Long khiến giờ trưa rất gấp. Dưới đây là những lựa chọn cơm tấm, cơm gà giá gốc 0% đội giá, nhận nhanh tại Trạm Ngăn A–F.",
        "category_slug": "an-gi-quanh-lhu",
        "cover_image_url": IMG_FOOD,
        "cover_image_credit": CREDIT_CLAY,
        "meta_title": "Cơm trưa giá gốc dưới 30k quanh Cơ sở 3 ĐH Lạc Hồng",
        "meta_description": "Gợi ý cơm tấm, cơm gà, bánh mì giá gốc 0% đội giá quanh Cơ sở 3 LHU (Bửu Long), gom đơn giao trạm Ngăn A–F chỉ 3.000đ, nhận nhanh trước ca chiều.",
        "tags": ["cơm trưa LHU", "cơ sở 3 LHU", "0% đội giá", "ăn trưa sinh viên"],
        "reading_time_minutes": 4,
        "days_ago": 20,
        "content_markdown": """Tan tiết sáng lúc 11h30 ở Cơ sở 3 (khu Bửu Long), cảnh quen thuộc nhất là cả trăm sinh viên cùng ùa ra cổng giữa cái nắng đặc trưng của Biên Hòa. Nếu đi bộ ra mấy quán cơm quen, chỉ riêng thời gian chờ lấy phần rồi quay lại lớp nghỉ trưa đã mất hơn nửa tiếng. Nhiều hôm kẹt tiết thực hành ca chiều 12h30, ăn vội quá cũng mệt.

## Vì sao sinh viên Cơ sở 3 hay chọn đặt cơm theo đợt 11:30?

Điểm bất tiện của việc gọi app giao đồ ăn bên ngoài là giá trên app thường bị đội lên từ 20% đến 30% so với ăn tại quán, cộng thêm phí giao lẻ 15.000đ–20.000đ thì một hộp cơm 28.000đ đội lên gần 50.000đ. Với sinh viên ăn trưa 5–6 buổi mỗi tuần, mức chênh đó không hề nhỏ.

Khi đặt gom theo đợt trưa trên LHU Mini Mart (chốt đơn trước 11:30, nhận tại trạm cổng lúc 12:00–12:30):
- Giá món giữ nguyên 100% đúng giá niêm yết tại quán, không phụ thu ẩn.
- Phí giao theo đợt chỉ 3.000đ cho đơn đầu tiên vì shipper gom chung nhiều phần cùng cụm cơ sở (Cơ sở 3, KTX, Cơ sở Dược).
- Không cần đứng chờ shipper gọi điện ngoài cổng nắng; chỉ cần tới đúng Ngăn A–F theo mã vé 4 ký tự là lấy túi hàng trong chưa tới 15 giây.

## Hai lựa chọn cơm trưa dưới 30k chắc bụng nhất

### 1. Cơm tấm sườn bì chả (28.000đ)
Đây là món dễ ăn nhất cho những ngày học liền hai ca sáng và chiều. Miếng sườn nướng mật ong mềm, ăn kèm bì, chả trứng và phần canh rong biển nóng giúp đỡ khô cổ. Nếu bạn không ăn hành phi hoặc muốn để nước mắm riêng cho khỏi ỉu cơm, chỉ cần chạm chọn chip ghi chú ngay trong khung chi tiết món trước khi thêm vào giỏ.

[[product:com-tam-suon-bi-cha-co-a]]

### 2. Cơm gà xối mỡ giòn da (30.000đ)
Hôm nào có lịch thực hành phòng máy hoặc học môn nặng tới 16h30, phần đùi gà góc tư chiên giòn đi kèm cơm chiên tỏi sẽ giữ no lâu hơn hẳn. Một mẹo nhỏ là bạn nên bấm chọn ghi chú tách nước tương riêng để lớp da gà giữ được độ giòn tới lúc mở hộp ở sảnh nghỉ trưa.

[[product:com-ga-xoi-mo-gion-da]]

## Kinh nghiệm đặt giờ trưa không bị hết suất

Các quán đối tác quanh Cơ sở 3 đều giới hạn số lượng suất chuẩn bị theo từng đợt để đảm bảo cơm nóng và đóng gói kịp giờ giao. Nếu đã chốt lịch học buổi trưa, bạn nên tranh thủ đặt ngay trong giờ giải lao giữa buổi sáng (khoảng 9h30–10h45). Lúc đó thực đơn còn đủ món, thanh toán VietQR hoặc tiền mặt tại trạm đều gọn, và bạn hoàn toàn chủ động thời gian nghỉ trưa trước khi vào ca chiều.""",
    },
    {
        "slug": "an-sang-nhanh-truoc-tiet-1-dai-hoc-lac-hong",
        "title": "Ăn sáng nhanh gọn dưới 20k trước giờ vào tiết 1 tại LHU",
        "excerpt": "Sát giờ vào tiết 1 ở Cơ sở 1, 2 hay Cơ sở 3 mà chưa kịp ăn sáng? Xem ngay các lựa chọn bánh mì, xôi gà dưới 20k gọn tay, đủ năng lượng học tới trưa.",
        "category_slug": "an-gi-quanh-lhu",
        "cover_image_url": IMG_FOOD,
        "cover_image_credit": CREDIT_CLAY,
        "meta_title": "Ăn sáng nhanh gọn dưới 20k trước tiết 1 tại ĐH Lạc Hồng",
        "meta_description": "Gợi ý bánh mì thịt nướng, xôi gà xé dưới 20k dễ mang vào giảng đường LHU, giữ bụng êm tới giờ nghỉ trưa mà không trễ điểm danh tiết 1.",
        "tags": ["ăn sáng LHU", "dưới 20k", "bánh mì sinh viên", "xôi gà"],
        "reading_time_minutes": 3,
        "days_ago": 19,
        "content_markdown": """Tiết 1 buổi sáng ở Đại học Lạc Hồng bắt đầu khá sớm, nhất là với các bạn đi xe buýt hoặc chạy xe từ khu vực ngoài Bửu Long sang Cơ sở 1, Cơ sở 2 hay Cơ sở 3. Rất nhiều sinh viên có thói quen bỏ bữa sáng vì sợ trễ điểm danh, nhưng học tới tầm 9h30 là bắt đầu tụt đường huyết, rất khó tập trung nghe giảng.

## Tiêu chí chọn món ăn sáng cho ngày học sớm

Một bữa sáng phù hợp với nhịp học đại học không cần quá cầu kỳ, chỉ cần đáp ứng 3 điểm thực tế:
- Gọn nhẹ, không có nước lèo dễ đổ khi di chuyển từ cổng vào lớp.
- Giá mềm trong khoảng 15.000đ–20.000đ để duy trì đều đặn cả tuần.
- Giữ no được ít nhất 3 tiếng cho tới khung giờ nghỉ trưa 11h30.

## Hai món sáng quen thuộc dưới 20k của sinh viên LHU

### 1. Bánh mì thịt nướng chả lụa (18.000đ)
Ổ bánh mì nóng giòn kẹp thịt nướng, chả lụa, pate và đồ chua là lựa chọn nhanh gọn nhất. Bạn có thể ăn xong trong vòng 5–7 phút ở ghế đá sân trường trước khi lên phòng học. Khi đặt trên LHU Mini Mart, nhớ dùng nút ghi chú nhanh như Không ớt, Không ngò hoặc Ít đồ chua để quán gói đúng khẩu vị mà không cần nhắn tin dài dòng.

[[product:banh-mi-thit-nuong-cha-lua]]

### 2. Xôi gà xé hành phi (20.000đ)
Nếu lịch sáng có tới 4–5 tiết liền nhau, một hộp xôi nếp dẻo kèm gà xé phay, trứng cút và mỡ hành sẽ giúp bạn chắc bụng hơn hẳn bánh mì. Xôi đóng hộp sạch sẽ, kèm muỗng gọn nên ăn ở hành lang giờ ra chơi cũng rất tiện, không sợ rơi vãi.

[[product:xoi-ga-xe-hanh-phi]]

## Mẹo ghép thêm nước suối lạnh cho cả buổi sáng

Khi đặt đồ ăn sáng từ quán đối tác, bạn có thể bỏ thêm một chai nước suối ướp lạnh (6.000đ) từ Kho LHU vào cùng giỏ hàng. Nhận chung một lượt tại trạm cổng giúp bạn có sẵn nước uống xuyên suốt 4 tiết học mà không phải chạy xuống căng-tin xếp hàng lúc ra chơi 15 phút.""",
    },
    {
        "slug": "thuc-don-tiet-kiem-cuoi-thang-cho-sinh-vien-lhu",
        "title": "Thực đơn tiết kiệm tuần cuối tháng: Ăn no dưới 25k/bữa cho sinh viên LHU",
        "excerpt": "Tuần cuối tháng ví mỏng nhưng vẫn phải chạy deadline và học đủ ca? Tham khảo cách xoay thực đơn dưới 25k/bữa ngay trên chế độ lọc Cuối tháng của LHU Mini Mart.",
        "category_slug": "an-gi-quanh-lhu",
        "cover_image_url": IMG_FOOD,
        "cover_image_credit": CREDIT_CLAY,
        "meta_title": "Thực đơn cuối tháng dưới 25k/bữa cho sinh viên ĐH Lạc Hồng",
        "meta_description": "Cách xoay vòng thực đơn tuần cuối tháng dưới 25k/bữa vẫn đủ chất cho sinh viên LHU, kết hợp bộ lọc Cuối tháng và mã giảm giá sinh viên.",
        "tags": ["cuối tháng LHU", "tiết kiệm sinh viên", "dưới 25k", "mã giảm giá"],
        "reading_time_minutes": 4,
        "days_ago": 18,
        "content_markdown": """Từ ngày 22 trở đi mỗi tháng là giai đoạn gần như sinh viên ở trọ hay KTX LHU nào cũng phải tính toán kỹ từng bữa ăn. Ăn mì gói liên tục mấy ngày liền thì vừa nóng người vừa dễ mệt khi phải ôn bài, nhưng gọi cơm giao ngoài lại tốn quá nhiều tiền ship.

## Nguyên tắc giữ ngân sách dưới 25.000đ mỗi bữa mà không bỏ bữa

Thay vì cắt giảm khẩu phần khiến chiều học không nổi, cách thực tế hơn là cắt phần chi phí trung gian không cần thiết:
- Chỉ đặt ở những nơi bán đúng giá gốc tại quán (0% đội giá).
- Tận dụng giao gom theo đợt (3.000đ) hoặc rủ 1–2 bạn cùng phòng/cùng lớp đặt chung 1 giỏ để chia tiền ship xuống chỉ còn 1.000đ–1.500đ mỗi người.
- Ưu tiên các món giàu tinh bột chậm và đạm vừa đủ (như xôi gà, bánh mì thịt chả, cơm tấm phần chuẩn) để giữ năng lượng ổn định.

## Gợi ý xoay vòng 3 ngày cuối tháng không bị ngán

### Ngày 1: Xôi gà xé (20.000đ) + nước lọc mang theo
Hộp xôi 20.000đ có nếp dẻo, gà xé và trứng cút đủ no xuyên qua ca học chiều. Mang sẵn bình nước cá nhân từ KTX hoặc phòng trọ giúp tổng chi phí cả bữa trưa dừng lại đúng 23.000đ kể cả phí giao đợt.

[[product:xoi-ga-xe-hanh-phi]]

### Ngày 2: Bánh mì thịt nướng chả lụa (18.000đ) + nước suối ướp lạnh (6.000đ)
Tổng hai món chỉ 24.000đ, đủ no nhẹ nhàng cho những hôm chỉ học 1 buổi hoặc cần ăn nhanh để kịp giờ họp nhóm làm đồ án môn học.

[[product:banh-mi-thit-nuong-cha-lua]]

### Ngày 3: Rủ bạn đặt chung đơn từ 35.000đ để dùng mã giảm giá
Nếu hai bạn đặt chung 2 phần ăn (tổng từ 35.000đ–45.000đ trở lên), hãy mở ngăn Giỏ hàng để bấm áp nhanh mã ưu đãi sinh viên LHU như miễn phí giao đợt trưa (LHUFREE cho đơn từ 35.000đ) hoặc giảm 5.000đ (SVLHU5K cho đơn từ 45.000đ). Cách này giúp bữa ăn vẫn tươm tất mà tiền bỏ ra mỗi bạn còn rẻ hơn đi mua lẻ.

## Dùng nhanh bộ lọc Giá ngay trên trang chủ

Trên trang chủ LHU Mini Mart, bạn chỉ cần bấm nút lọc Giá ở đầu hàng danh mục rồi chọn Dưới 20.000đ hoặc Chế độ Cuối tháng (dưới 25k). Hệ thống sẽ tự lọc ra ngay toàn bộ các món nhẹ ví đang mở bán trong đợt, đỡ mất công lướt từng món rồi cân đo.""",
    },
    {
        "slug": "goi-y-bua-trua-cho-sinh-vien-ktx-lhu-ngay-mua",
        "title": "Ngày mưa rào Biên Hòa ăn gì tại KTX LHU không cần ra cổng?",
        "excerpt": "Mùa mưa Đồng Nai hay đổ mưa bất chợt đúng lúc trưa. Cách đặt cơm nóng và nhận gọn tại trạm KTX LHU hoặc phòng dự phòng an toàn mà không bị ướt.",
        "category_slug": "an-gi-quanh-lhu",
        "cover_image_url": IMG_FOOD,
        "cover_image_credit": CREDIT_CLAY,
        "meta_title": "Ngày mưa Biên Hòa ăn gì tại KTX LHU không cần ra cổng?",
        "meta_description": "Giải pháp đặt cơm trưa nóng hổi giao tận trạm KTX Đại học Lạc Hồng những ngày mưa rào Biên Hòa, phí ship gom đợt giữ ổn định không tăng giá giờ mưa.",
        "tags": ["KTX LHU", "ngày mưa Biên Hòa", "giao đồ ăn LHU", "cơm nóng"],
        "reading_time_minutes": 4,
        "days_ago": 17,
        "content_markdown": """Ở Biên Hòa vào mùa mưa, chuyện trời đang nắng chang chang lúc 10h rồi bất ngờ đổ mưa rào xối xả lúc 11h30 xảy ra như cơm bữa. Với các bạn ở Ký túc xá (KTX LHU) hoặc đang học ở Cơ sở 3 gần đó, lội mưa đi tìm chỗ ăn trưa vừa dễ ướt giày vở, vừa rất ngại vì quán xá quanh cổng cũng đông nghịt người trú mưa.

## Điểm khác biệt khi đặt đồ ngày mưa trên LHU Mini Mart

Ai từng gọi đồ ăn trên các ứng dụng giao hàng lớn vào giờ mưa chắc đều gặp cảnh phí ship nhảy vọt gấp đôi, hoặc chờ cả tiếng đồng hồ vẫn không có tài xế nhận đơn.

Với mô hình giao theo đợt nội bộ gom chung theo cụm cơ sở (Cơ sở 3, KTX LHU và Cơ sở Dược):
- Biểu phí giao theo đợt được khóa cố định theo cấu hình đợt (3.000đ cho đơn đầu), không tự ý nhân hệ số tăng giá khi trời đổ mưa.
- Shipper đi đúng khung tuyến cố định về điểm trạm có mái che, nên bạn chỉ cần chọn Trạm nhận hàng là Ký túc xá LHU ngay trên thanh đầu trang.
- Ngay trên thanh trạng thái đầu trang chủ có pill thời tiết Biên Hòa cập nhật tự động: khi trời mưa, bấm vào đó sẽ gợi ý thẳng nhóm đồ ăn nóng hổi để bạn chọn nhanh.

## Hai món hợp nhất cho bữa trưa trời mưa ở KTX

### Cơm tấm sườn bì chả kèm canh nóng
Trời mưa lạnh mà có hộp cơm nóng kèm chén canh rong biển ấm bụng là dễ chịu nhất. Quán đối tác đóng gói tách riêng phần canh và nước mắm kỹ càng nên khi shipper gom về trạm KTX vẫn giữ nguyên nhiệt độ.

[[product:com-tam-suon-bi-cha-co-a]]

### Trà đào cam sả (có thể ghi chú ít đá)
Nhiều bạn vẫn thích có ly nước uống đi kèm lúc ngồi ăn trong phòng KTX. Bạn chỉ cần chọn thêm ghi chú Ít đá hoặc Đá riêng để uống vừa miệng trong tiết trời mát lạnh.

[[product:tra-dao-cam-sa-size-l]]

## Nếu mưa quá to hoặc kẹt giờ học chưa xuống trạm kịp thì sao?

Đợt trưa có khung giờ nhận hàng tiêu chuẩn từ 12:00 đến 12:30 và hệ thống nhắc tự động lúc 12:15. Trong trường hợp bạn bị giữ lại trên lớp quá giờ nhận, bạn có thể theo dõi trạng thái đơn trực tiếp ở mục Đơn hàng; shipper sẽ xử lý theo quy trình điểm nhận dự phòng an toàn (chụp ảnh vị trí đặt túi có mái che, tuyệt đối không chụp lộ thông tin cá nhân của bạn).""",
    },
    {
        "slug": "cach-ghep-don-com-trua-va-nuoc-uong-tiet-kiem-ship-lhu",
        "title": "Mẹo ghép đơn cơm trưa + nước uống cho nhóm bạn tại LHU chỉ từ 3.000đ",
        "excerpt": "Hiểu rõ cách tính phí giao theo nguồn hàng trên LHU Mini Mart để 1 nhóm 3–4 sinh viên đặt chung cơm, nước, đồ dùng mà phí ship chia ra gần như không đáng kể.",
        "category_slug": "an-gi-quanh-lhu",
        "cover_image_url": IMG_FOOD,
        "cover_image_credit": CREDIT_CLAY,
        "meta_title": "Mẹo ghép đơn cơm trưa và nước uống tiết kiệm ship tại LHU",
        "meta_description": "Hướng dẫn cách gom đơn theo nhóm 3–4 sinh viên ĐH Lạc Hồng để tối ưu phí giao theo đợt chỉ từ 3.000đ và nhận mã giảm giá đơn nhóm.",
        "tags": ["ghép đơn LHU", "phí ship 3k", "đặt cơm nhóm", "tiết kiệm"],
        "reading_time_minutes": 4,
        "days_ago": 16,
        "content_markdown": """Nhiều bạn sinh viên vẫn giữ thói quen mỗi người tự cầm điện thoại đặt riêng một đơn cơm trưa, rồi mỗi người lại trả riêng một lần phí giao hàng. Thực tế nếu cả nhóm ngồi chung bàn trong lớp hoặc chung phòng KTX chỉ cần cử một người gom giỏ, số tiền tiết kiệm được trong cả học kỳ là con số rất đáng kể.

## Cơ chế tính phí giao theo đợt của LHU Mini Mart

Hệ thống tính phí giao hàng theo đợt được công khai minh bạch ngay trong ngăn Giỏ hàng trước khi bạn bấm thanh toán:
- Đặt nhiều món từ cùng một quán hoặc cùng Kho LHU trong một đơn: phí giao chỉ tính đúng 3.000đ cho toàn bộ đơn đó, bất kể bạn đặt 1 hộp hay 4 hộp cơm.
- Khi giỏ hàng có thêm sản phẩm từ nguồn khác (ví dụ đặt cơm từ quán đối tác kèm thêm nước suối hoặc bút bi từ Kho LHU): hệ thống bóc tách rõ ràng mức cộng thêm rất thấp (chỉ +2.000đ đến +3.000đ theo quy tắc nguồn hàng), hoàn toàn không tách thành 2 lần ship đắt đỏ như app ngoài.

## Ví dụ thực tế cho nhóm 3 sinh viên học Cơ sở 3

Giả sử 3 bạn cùng đặt 3 hộp cơm gà xối mỡ (30.000đ/hộp) từ cùng một quán đối tác:
- Tiền món: 90.000đ (đúng giá gốc tại quán).
- Phí giao theo đợt: 3.000đ cho cả 3 hộp.
- Áp thêm mã ưu đãi sinh viên cho đơn từ 45.000đ (giảm 5.000đ).
- Tổng thanh toán cho cả 3 bạn chỉ còn 88.000đ, tính ra chưa tới 29.500đ mỗi người, tức là còn rẻ hơn cả việc tự chạy xe ra quán mua trực tiếp!

[[product:com-ga-xoi-mo-gion-da]]

[[product:nuoc-suoi-aquafina-500ml]]

## Ba lưu ý nhỏ để đặt đơn nhóm không bị nhầm ghi chú

1. Ghi chú rõ từng món ngay trong Giỏ hàng: Nếu một bạn ăn ít cơm, một bạn tách nước tương, hãy điền ngắn gọn vào ô ghi chú dưới từng món (hoặc chọn chip ghi chú 1 chạm). Tem dán trên túi hàng của quán sẽ in nổi bật phần ghi chú này để cô chú chủ quán đóng gói không bị lộn.
2. Kiểm tra sức chứa giỏ: Đặt từ 2–5 phần trong một đơn là mức đẹp nhất để shipper gom gọn trong một chuyến xe.
3. Chốt sớm trước 11:15: Đơn nhóm nhiều phần thường cần quán chuẩn bị sớm hơn một chút, nên chốt trước giờ khóa đợt 15 phút sẽ chắc chắn có đủ suất cho cả nhóm.""",
    },
    # =========================================================================
    # CHUYÊN MỤC 2: GÓC HỌC TẬP & MÙA THI (goc-hoc-tap-mua-thi) — 5 bài
    # =========================================================================
    {
        "slug": "checklist-do-dung-phong-thi-trac-nghiem-lhu",
        "title": "Checklist đồ dùng phòng thi trắc nghiệm LHU: Đừng để sát giờ mới quên",
        "excerpt": "Vào phòng thi mới phát hiện bút chì gãy ngòi, quên gôm hay bút bi tắc mực là ác mộng mùa thi. Lưu ngay danh sách kiểm tra 5 món bắt buộc trước khi rời nhà.",
        "category_slug": "goc-hoc-tap-mua-thi",
        "cover_image_url": IMG_STATIONERY,
        "cover_image_credit": CREDIT_CLAY,
        "meta_title": "Checklist đồ dùng phòng thi trắc nghiệm sinh viên LHU",
        "meta_description": "Danh sách đồ dùng bắt buộc khi vào phòng thi trắc nghiệm và tự luận tại ĐH Lạc Hồng: bút bi TL-027, bút chì 2B, gôm, giấy thi A4 và mẹo đặt gấp chế độ Phòng thi.",
        "tags": ["phòng thi LHU", "bút chì 2B", "mùa thi", "đồ dùng học tập"],
        "reading_time_minutes": 3,
        "days_ago": 15,
        "content_markdown": """Mỗi đợt thi giữa kỳ và cuối kỳ ở Đại học Lạc Hồng, cảnh sinh viên đứng trước cửa phòng thi chạy ngược chạy xuôi hỏi mượn cây bút chì 2B, cục tẩy hay cây bút bi dự phòng diễn ra rất thường xuyên. Tâm lý bị cuống trước giờ phát đề ảnh hưởng trực tiếp tới 15 phút đầu làm bài.

## 5 món bắt buộc kiểm tra tối hôm trước ngày thi

Thay vì sáng hôm sau mới lục balo, bạn nên để sẵn bộ đồ dùng thi vào một túi lưới trong suốt từ tối hôm trước:
- Thẻ sinh viên (hoặc giấy tờ tùy thân hợp lệ theo quy định phòng thi của trường).
- Ít nhất 2 cây bút bi cùng màu mực (xanh hoặc đen): Tuyệt đối không chỉ mang đúng 1 cây vì bút bi rất dễ tắt mực bất ngờ giữa lúc viết tự luận.
- Bút chì 2B kèm gôm tẩy sạch: Chuyên dùng tô phiếu trả lời trắc nghiệm; độ đậm 2B đủ để máy chấm quang học nhận diện chính xác mà vẫn dễ tẩy khi đổi đáp án.
- Thước kẻ 20cm và máy tính bỏ túi (đối với các môn tính toán, kế toán, kỹ thuật được phép mang máy tính).
- Một xấp giấy thi kẻ ngang hoặc giấy A4 dự phòng cho các buổi kiểm tra giữa kỳ trên lớp.

## Bộ cứu nguy nhanh bằng chế độ Phòng thi trên LHU Mini Mart

Nếu lỡ lên tới Cơ sở 1, Cơ sở 2 hay Cơ sở 3 mới nhớ ra mình để quên hộp bút ở phòng trọ, bạn không cần phải vội vã chạy xe ra nhà sách bên ngoài. Ngay trên thanh đầu trang chủ LHU Mini Mart có nút lối tắt Phòng thi: bấm một chạm là hệ thống lọc ra ngay toàn bộ bút bi, bút chì 2B, giấy thi Double A đang có sẵn tại Kho LHU.

[[product:combo-2-but-bi-tl027-but-chi-2b]]

[[product:xap-20-to-giay-thi-a4-double-a]]

## Một chi tiết nhỏ nhưng hay bị bỏ qua trong phòng thi

Khi mang theo chai nước suối vào phòng thi, nhiều giám thị yêu cầu phải bóc bỏ nhãn nhựa bên ngoài chai để đảm bảo quy chế thi. Bạn nên chuẩn bị sẵn chai nước suối 500ml gọn nhẹ và bóc nhãn trước khi bước vào phòng để tránh bị nhắc nhở làm mất tập trung.""",
    },
    {
        "slug": "cach-chon-but-chi-2b-va-but-bi-khong-lem-mua-thi",
        "title": "Cách chọn bút chì 2B và bút bi không lem khi làm bài thi cuối kỳ",
        "excerpt": "Không phải cây bút nào viết mượt cũng hợp để đi thi. Tìm hiểu sự khác nhau giữa bút chì HB, 2B, 4B và lý do bút bi đầu 0.5mm luôn là lựa chọn an toàn nhất.",
        "category_slug": "goc-hoc-tap-mua-thi",
        "cover_image_url": IMG_STATIONERY,
        "cover_image_credit": CREDIT_CLAY,
        "meta_title": "Cách chọn bút chì 2B và bút bi không lem khi đi thi LHU",
        "meta_description": "Hướng dẫn chọn đúng độ đậm bút chì 2B tô phiếu trắc nghiệm máy chấm không sót đáp án và chọn bút bi 0.5mm khô nhanh không lem tay mùa thi.",
        "tags": ["bút chì 2B", "bút bi TL-027", "thi trắc nghiệm", "văn phòng phẩm"],
        "reading_time_minutes": 4,
        "days_ago": 14,
        "content_markdown": """Nhiều bạn ôn bài rất kỹ nhưng khi nhận điểm thi trắc nghiệm lại thấp hơn dự kiến vài câu chỉ vì lỗi kỹ thuật rất nhỏ: tô phiếu quá mờ khiến máy quét không đọc được, hoặc tẩy đáp án cũ không sạch để lại vệt đen khiến máy hiểu nhầm là chọn 2 đáp án.

## Vì sao phiếu trắc nghiệm luôn khuyên dùng bút chì 2B?

Ký hiệu độ cứng và độ đậm của ruột chì chia theo thang H (Hard — cứng, nhạt) và B (Black — mềm, đậm):
- Bút chì HB quá cứng và nét khá nhạt: bạn phải đè mạnh tay mới đậm, dễ làm hằn rách giấy phiếu và rất khó tẩy sạch hoàn toàn nếu muốn sửa đáp án.
- Bút chì 4B hoặc 6B lại quá mềm: than chì dễ rụng bụi đen, quệt tay qua là lem cả tờ phiếu trắc nghiệm.
- Bút chì 2B nằm đúng điểm cân bằng: tô nhanh kín ô tròn chỉ trong 2–3 nét, độ đen đạt chuẩn cảm biến quang học và gôm tẩy đi rất sạch.

## Mẹo chọn bút bi cho bài thi tự luận dài

Với các môn lý thuyết, luật, kinh tế hay báo cáo tự luận phải viết liền 60–90 phút, nhiều bạn hay chọn bút gel mực nước vì thấy chữ đẹp. Tuy nhiên bút gel có 2 nhược điểm lớn khi đi thi:
- Mực khô chậm: cạnh bàn tay tì lên dòng vừa viết rất dễ kéo lem mực khắp trang giấy thi.
- Rất nhanh hết mực và dễ thấm sang mặt sau của giấy thi mỏng.

Ngược lại, dòng bút bi mực dầu phổ thông đầu bi 0.5mm (như Thiên Long TL-027) tuy bình dân nhưng mực khô gần như tức thì, viết liên tục 4–5 trang giấy vẫn đều nét và không bị nhòe nếu lỡ tay dính mồ hôi.

[[product:combo-2-but-bi-tl027-but-chi-2b]]

## Kiểm tra bút 1 phút trước khi cất vào túi thi

Với bút mới mua, bạn nên viết thử vài vòng tròn nhỏ ra giấy nháp để đầu bi trơn đều mực và gọt đầu bút chì 2B hơi tù nhẹ (không gọt quá nhọn vì đầu nhọn rất dễ gãy ngòi và tốn thời gian tô kín ô tròn). Chuẩn bị kỹ những chi tiết nhỏ này giúp bạn vào phòng thi nhẹ đầu hơn rất nhiều.""",
    },
    {
        "slug": "meo-sap-xep-lich-on-thi-cuoi-ky-hieu-qua-cho-sinh-vien",
        "title": "Cách chia khung giờ ôn thi cuối kỳ không thức trắng đêm cho sinh viên LHU",
        "excerpt": "Thức tới 3 giờ sáng nhồi đề cương rồi sáng hôm sau vào phòng thi đầu óc trống rỗng là lỗi nhiều sinh viên gặp phải. Thử cách chia 3 khung ôn gọn nhẹ trong ngày.",
        "category_slug": "goc-hoc-tap-mua-thi",
        "cover_image_url": IMG_STATIONERY,
        "cover_image_credit": CREDIT_CLAY,
        "meta_title": "Cách chia khung giờ ôn thi cuối kỳ hiệu quả cho sinh viên",
        "meta_description": "Phương pháp chia 3 khung giờ ôn thi cuối kỳ gọn nhẹ, tránh thức trắng đêm kiệt sức và mẹo giữ tỉnh táo cho sinh viên Đại học Lạc Hồng.",
        "tags": ["ôn thi cuối kỳ", "quản lý thời gian", "sinh viên LHU", "kỹ năng học tập"],
        "reading_time_minutes": 4,
        "days_ago": 13,
        "content_markdown": """Cứ tới hai tuần trước kỳ thi cuối kỳ, không khí ở KTX LHU và các khu nhà trọ quanh Bửu Long lại bước vào chế độ sáng đèn tới 2–3 giờ sáng. Nhưng nếu nhìn lại kết quả các học kỳ trước, những môn học dồn một đêm thường là những môn dễ quên công thức nhất ngay lúc cầm tờ đề.

## Chia ngày ôn thành 3 khối rõ mục tiêu

Thay vì mở đề cương ra đọc lan man suốt 5 tiếng liền không nghỉ, bạn hãy chia thời gian ôn theo đúng nhịp tỉnh táo tự nhiên của não bộ:

### Khối sáng (8h00 – 11h00): Xử lý môn khó và bài tập tính toán
Buổi sáng đầu óc còn sạch thông tin nhất, hãy dành trọn cho các môn đòi hỏi tư duy logic, lập trình, kế toán hoặc giải bài tập định lượng. Áp dụng nhịp 45 phút tập trung sâu rồi nghỉ 10 phút đứng dậy uống nước, tránh cầm điện thoại lướt mạng xã hội trong 10 phút nghỉ vì rất dễ bị cuốn mất cả tiếng.

### Khối chiều (14h00 – 17h00): Tóm tắt lý thuyết và luyện đề cũ
Sau khi ăn trưa và chợp mắt 20–30 phút, hãy chuyển sang vẽ sơ đồ ý chính hoặc bấm giờ làm thử đề thi các năm trước. Việc tự viết lại câu trả lời bằng ngôn từ của mình giúp nhớ lâu gấp nhiều lần so với việc chỉ cầm bút dạ quang tô kín tập slide.

### Khối tối (19h30 – 22h30): Dò lại lỗi sai và đi ngủ đúng giờ
Không học kiến thức mới toanh sau 22h. Chỉ mở lại những câu mình làm sai hồi chiều, đọc nhẩm lại một lượt rồi đi ngủ trước 23h30 để não bộ kịp củng cố trí nhớ dài hạn.

## Giữ năng lượng đều để không phải uống quá nhiều cà phê đêm

Nhiều bạn quên uống nước khi ngồi học lâu trong phòng quạt hoặc thư viện máy lạnh, dẫn tới đau đầu và buồn ngủ vào giữa buổi chiều. Hãy đặt sẵn một chai nước lọc hoặc ly trà đào mát cạnh bàn để nhấp từng ngụm nhỏ sau mỗi chu kỳ 45 phút.

[[product:nuoc-suoi-aquafina-500ml]]

[[product:tra-dao-cam-sa-size-l]]

Ôn thi đều đặn mỗi ngày 6–7 tiếng có kế hoạch luôn cho điểm số cao hơn và đỡ bào sức hơn rất nhiều so với việc thức trắng hai đêm cuối cùng.""",
    },
    {
        "slug": "chuan-bi-gi-khi-hoc-nhom-tai-thu-vien-co-so-3-lhu",
        "title": "Đi học nhóm tại thư viện LHU cần mang gì để làm bài xuyên buổi?",
        "excerpt": "Lên thư viện hay không gian tự học tại Cơ sở 3 làm đồ án nhóm cả buổi chiều cần chuẩn bị những gì để không bị gián đoạn giữa chừng? Xem ngay gợi ý thực tế.",
        "category_slug": "goc-hoc-tap-mua-thi",
        "cover_image_url": IMG_STATIONERY,
        "cover_image_credit": CREDIT_CLAY,
        "meta_title": "Đi học nhóm tại thư viện LHU cần chuẩn bị những gì?",
        "meta_description": "Checklist đồ dùng cần mang khi học nhóm, làm đồ án xuyên buổi tại thư viện Cơ sở 3 ĐH Lạc Hồng cùng mẹo đặt giấy nháp và đồ ăn vặt gọn nhẹ.",
        "tags": ["thư viện LHU", "học nhóm", "đồ án sinh viên", "cơ sở 3"],
        "reading_time_minutes": 3,
        "days_ago": 12,
        "content_markdown": """Mỗi mùa chạy đồ án môn học hay chuẩn bị thuyết trình nhóm, thư viện và các sảnh tự học mát mẻ ở Cơ sở 3 LHU luôn là điểm hẹn lý tưởng của sinh viên. Tuy nhiên, không ít buổi họp nhóm 3 tiếng bị mất đứt gần 45 phút chỉ vì thiếu dây sạc, quên giấy nháp hoặc cả nhóm kéo nhau đi tìm đồ ăn giữa buổi.

## Danh sách 4 thứ nên có trong balo trước khi lên thư viện

- Laptop đã sạc đầy pin kèm ổ cắm nối dài nhỏ (nếu nhóm có từ 4 người trở lên để không phải tranh nhau 1 ổ điện).
- Tai nghe cá nhân để xem video bài giảng hoặc nghe file ghi âm mà không ảnh hưởng các bàn xung quanh.
- Một xấp giấy A4 trắng và vài cây bút khác màu: Dù có laptop nhưng khi phác thảo sơ đồ luồng, chia đầu việc hay tính nhẩm số liệu, đặt tờ giấy A4 ra giữa bàn để cả nhóm cùng vẽ luôn nhanh và dễ hiểu hơn rất nhiều.
- Áo khoác mỏng: Máy lạnh thư viện mở cả buổi chiều khá lạnh, nhất là khi bạn ngồi yên một chỗ hơn 2 tiếng.

[[product:xap-20-to-giay-thi-a4-double-a]]

## Mẹo nạp năng lượng cho buổi học nhóm mà vẫn giữ vệ sinh khu tự học

Trong phòng đọc yên tĩnh của thư viện thường không cho mang đồ ăn nặng mùi vào trong. Cách gọn nhất cho các nhóm học xuyên buổi là:
- Đặt sẵn đồ ăn nhẹ đóng gói khô, sạch tay và nước uống giao về trạm cổng vào khung giờ nghỉ giữa buổi.
- Cả nhóm tranh thủ xuống khu vực ghế nghỉ hoặc sảnh ăn uống bên ngoài 15 phút để ăn vặt, nói chuyện xả hơi rồi quay lại làm tiếp cho đỡ mỏi mắt.

[[product:snack-bi-do-rong-bien-gion]]

Chuẩn bị gọn từ đầu giúp một buổi học nhóm 2–3 tiếng giải quyết trọn vẹn phần việc thay vì phải hẹn nhau thêm nhiều buổi rời rạc.""",
    },
    {
        "slug": "kinh-nghiem-tan-sinh-vien-lam-quen-9-co-so-dai-hoc-lac-hong",
        "title": "Kinh nghiệm cho tân sinh viên làm quen lịch học và 9 cơ sở ĐH Lạc Hồng",
        "excerpt": "Mới nhập học tại ĐH Lạc Hồng rất dễ nhầm giữa Cơ sở 1, 2, 3, Cơ sở Dược hay KTX. Lưu ngay mẹo xem phòng học, di chuyển giữa các cơ sở và chọn đúng trạm nhận đồ.",
        "category_slug": "goc-hoc-tap-mua-thi",
        "cover_image_url": IMG_STATIONERY,
        "cover_image_credit": CREDIT_CLAY,
        "meta_title": "Kinh nghiệm tân sinh viên làm quen 9 cơ sở ĐH Lạc Hồng",
        "meta_description": "Hướng dẫn tân sinh viên phân biệt các cụm cơ sở Đại học Lạc Hồng (Biên Hòa), cách tránh đi nhầm phòng học và chọn đúng trạm nhận hàng theo từng cơ sở.",
        "tags": ["tân sinh viên LHU", "9 cơ sở LHU", "Đại học Lạc Hồng", "kinh nghiệm sinh viên"],
        "reading_time_minutes": 4,
        "days_ago": 11,
        "content_markdown": """Một trong những đặc trưng thú vị nhất của Đại học Lạc Hồng tại phường Bửu Long, Biên Hòa là trường có nhiều cơ sở nằm dọc theo trục đường Huỳnh Văn Nghệ và khu vực lân cận, thay vì chỉ gói gọn trong một khuôn viên duy nhất. Với tân sinh viên năm nhất, chuyện tuần đầu tiên chạy nhầm từ Cơ sở 1 sang Cơ sở 3 hay tìm phòng thực hành ở Cơ sở Dược là kỷ niệm gần như ai cũng từng trải qua.

## Cách nhớ nhanh các cụm cơ sở chính của LHU

Thay vì học thuộc lòng rời rạc từng địa chỉ, bạn chỉ cần chia các cơ sở LHU thành các cụm địa lý quen thuộc:
- Cụm trung tâm (CS 1 · CS 2): Gồm Cơ sở 1 (trục đường Huỳnh Văn Nghệ) và Cơ sở 2 (khu hội trường). Hai cơ sở này rất gần nhau, nhiều môn đại cương và hoạt động sinh viên tập trung ở đây.
- Cụm Bửu Long (CS 3 · D · KTX): Gồm Cơ sở 3 (cơ sở quy mô lớn với thư viện và nhiều phòng học hiện đại), Cơ sở Dược và khu Ký túc xá (KTX LHU). Đây là cụm có mật độ sinh viên học và sinh hoạt đông nhất trong ngày.
- Các cơ sở khác (Cơ sở 4, 5, 6 và Trung tâm Giáo dục Thể chất): Chủ yếu phục vụ các học phần chuyên ngành, thực hành xưởng hoặc môn thể chất tùy theo thời khóa biểu từng khoa.

## Ba mẹo thực tế cho tân sinh viên trong tháng đầu tiên

1. Kiểm tra kỹ mã cơ sở trước tối hôm đi học: Có những hôm sáng bạn học ở Cơ sở 1 nhưng chiều lại có ca thực hành ở Cơ sở 3. Xem lịch từ tối hôm trước giúp bạn chủ động tính giờ di chuyển, tránh trễ giờ điểm danh.
2. Lưu sẵn một bộ đồ dùng học tập cơ bản trong balo: Bút bi, bút chì, giấy nháp và một chai nước lọc luôn cần thiết vì giữa các ca chuyển cơ sở thường rất ít thời gian ghé mua lẻ.
3. Chọn đúng cơ sở đang học trước khi đặt đồ ăn hay đồ dùng: Trên thanh đầu trang LHU Mini Mart, bạn chỉ cần chạm vào mục Giao đến (ngay góc trên bên trái trên điện thoại) để chọn đúng cơ sở mình đang học hôm đó (Cơ sở 1, 2, 3, Dược hay KTX). Hệ thống sẽ điều phối đúng shipper tuyến đó giao tới trạm cổng cho bạn.

[[product:combo-2-but-bi-tl027-but-chi-2b]]

[[product:nuoc-suoi-aquafina-500ml]]

Chỉ sau khoảng 2–3 tuần đi lại theo thời khóa biểu, bạn sẽ quen ngay đường đi lối lại giữa các cơ sở và thấy nhịp sống sinh viên khu Bửu Long rất gần gũi, tiện lợi.""",
    },
]
