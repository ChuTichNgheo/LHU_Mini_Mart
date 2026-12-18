# ruff: noqa: E501
"""Dữ liệu 10 bài viết tiếp theo (Chuyên mục 3 & 4) chuẩn SEO thực địa ĐH Lạc Hồng (LHU)."""

from __future__ import annotations

from seo_blog_20_data_part1 import (
    CREDIT_CLAY,
    IMG_DRINKS,
    IMG_FOOD,
    IMG_SNACKS,
)

ARTICLES_PART_2: list[dict[str, object]] = [
    # =========================================================================
    # CHUYÊN MỤC 3: ĐỒ ĂN VẶT & NƯỚC UỐNG (do-an-vat-nuoc-uong) — 5 bài
    # =========================================================================
    {
        "slug": "nuoc-giai-khat-giua-gio-nang-nong-bien-hoa-cho-sinh-vien",
        "title": "Giải nhiệt giữa trưa nắng Biên Hòa: Chọn nước uống nào dưới 20k tại LHU?",
        "excerpt": "Nhiệt độ buổi trưa ở Biên Hòa thường xuyên chạm mức 33–35°C. Xem ngay những món nước giải khát mát nhẹ, không quá ngọt và hợp túi tiền sinh viên dưới 20k.",
        "category_slug": "do-an-vat-nuoc-uong",
        "cover_image_url": IMG_DRINKS,
        "cover_image_credit": CREDIT_CLAY,
        "meta_title": "Nước giải khát dưới 20k giải nhiệt nắng Biên Hòa tại LHU",
        "meta_description": "Gợi ý đồ uống mát lạnh dưới 20k cho sinh viên ĐH Lạc Hồng giữa trưa nắng Biên Hòa: trà đào cam sả, nước suối ướp lạnh, giao kèm bữa trưa tiện lợi.",
        "tags": ["nước giải khát LHU", "trà đào cam sả", "nắng Biên Hòa", "dưới 20k"],
        "reading_time_minutes": 3,
        "days_ago": 10,
        "content_markdown": """Sinh viên học ở Biên Hòa chắc đều quá quen với kiểu nắng gắt từ 10h30 sáng tới tận 3h chiều. Vừa đi bộ từ bãi xe vào giảng đường hoặc từ phòng thực hành ra sảnh là người đã ra nhiều mồ hôi và khát khô cổ.

## Vì sao buổi trưa nắng nên ưu tiên đồ uống thanh thay vì quá nhiều sữa đường?

Một cốc trà sữa nhiều kem béo uống lúc trời nắng gắt tuy đã miệng ở vài ngụm đầu nhưng rất dễ gây khát ngược và buồn ngủ nặng khi vào tiết chiều lúc 12h30. Thay vào đó, hai nhóm đồ uống giúp tỉnh táo và bù nước tốt hơn hẳn là:
- Trà trái cây có vị chua thanh tự nhiên (như trà đào cam sả) giúp giải nhiệt nhanh và đỡ ngấy sau khi ăn cơm trưa.
- Nước suối tinh khiết ướp lạnh sẵn để bù nước trực tiếp trong suốt ca học mà không nạp thêm đường thừa.

## Hai lựa chọn dưới 20k được đặt nhiều nhất tại Kho LHU

### 1. Trà đào cam sả size L (18.000đ)
Vị trà thanh, thơm nhẹ mùi sả và có thêm 2 miếng đào giòn. Nếu bạn không thích uống quá ngọt hoặc muốn để đá riêng mang lên phòng học uống dần trong 2 tiếng, chỉ cần chạm vào món để chọn chip ghi chú Ít đường hoặc Đá riêng trước khi bấm thêm vào giỏ.

[[product:tra-dao-cam-sa-size-l]]

### 2. Nước suối Aquafina 500ml ướp lạnh (6.000đ)
Mức giá rất nhẹ ví, luôn có sẵn hàng ướp lạnh tại Kho LHU. Bạn có thể ghép thêm 1–2 chai vào đơn cơm trưa để đỡ tốn thêm chuyến đi mua nước ở ngoài.

[[product:nuoc-suoi-aquafina-500ml]]

## Mẹo xem gợi ý đồ uống theo nhiệt độ thực tế ở Biên Hòa

Ngay trên thanh thông tin đầu trang chủ LHU Mini Mart có hiển thị nhiệt độ thực tế tại Biên Hòa. Những hôm nắng trên 33°C, chỉ cần bấm trực tiếp vào thẻ nhiệt độ đó là trang sẽ tự lọc ra ngay nhóm Nước uống ướp lạnh để bạn chọn trong vài giây.""",
    },
    {
        "slug": "combo-an-vat-hoc-nhom-va-on-bai-tai-ktx-lhu",
        "title": "Top món ăn vặt dưới 15k dễ chia nhau khi học nhóm và ở KTX LHU",
        "excerpt": "Ngồi làm slide hay ôn bài buổi chiều ở KTX LHU rất dễ buồn miệng. Đây là những món ăn vặt giá mềm từ 12k–15k, dễ chia cho cả nhóm mà không tốn nhiều tiền.",
        "category_slug": "do-an-vat-nuoc-uong",
        "cover_image_url": IMG_SNACKS,
        "cover_image_credit": CREDIT_CLAY,
        "meta_title": "Đồ ăn vặt dưới 15k dễ chia khi học nhóm và ở KTX LHU",
        "meta_description": "Gợi ý bánh tráng trộn muối tôm tắc và snack rong biển dưới 15k cực hợp để chia nhau lúc học nhóm, chạy deadline hay sinh hoạt buổi tối tại KTX LHU.",
        "tags": ["đồ ăn vặt LHU", "KTX LHU", "ăn vặt dưới 15k", "học nhóm"],
        "reading_time_minutes": 3,
        "days_ago": 9,
        "content_markdown": """Tầm 15h chiều sau hai tiết học hoặc khoảng 20h tối ngồi ôn bài trong phòng KTX LHU là khung giờ dễ đói vặt nhất. Ăn một bữa cơm nữa thì quá no, nhưng không có gì nhâm nhi lại rất dễ mất tập trung và buồn ngủ.

## Ba tiêu chí chọn đồ ăn vặt cho nhóm sinh viên

Khác với ăn một mình ở nhà, đồ ăn vặt mang lên ghế đá sân trường hay chia nhau trong phòng KTX nên đáp ứng:
- Giá mềm trong khoảng 12.000đ–15.000đ mỗi phần để cả nhóm 3–4 bạn góp chung chỉ tốn vài chục nghìn.
- Đóng gói kín, không có nước sốt dễ chảy dây ra bàn học, vở ghi chép hay bàn phím laptop.
- Đủ vị mặn ngọt hoặc chua cay nhẹ để kích thích tỉnh táo lúc chạy deadline.

## Hai món ăn vặt luôn nằm trong top đặt nhiều tại LHU

### 1. Bánh tráng trộn muối tôm tắc (15.000đ)
Đầy đủ khô bò, đậu phộng, hành phi và tắc tươi với vị chua cay hài hòa. Điểm tiện là khi đặt trên LHU Mini Mart, bạn có thể chọn ghi chú Tách sốt tắc hoặc Ít cay để tự trộn ngay trước lúc ăn, bánh tráng giữ được độ dẻo ngon chứ không bị dính bết vào nhau.

[[product:banh-trang-tron-muoi-tom-tac]]

### 2. Snack bí đỏ và rong biển giòn (12.000đ)
Gói lớn, giòn rụm và rất sạch tay — lựa chọn hợp lý nhất khi cả nhóm đang vừa gõ báo cáo vừa bàn bài. Bạn có thể ghi chú giao kèm khăn giấy để cả nhóm dùng gọn ngay tại bàn.

[[product:snack-bi-do-rong-bien-gion]]

## Gợi ý chia chi phí siêu nhẹ cho phòng KTX 4 người

Một nhóm 4 bạn chỉ cần đặt 2 bịch bánh tráng trộn (30.000đ) + 2 gói snack lớn (24.000đ) từ cùng Kho LHU. Phí giao gom đợt chỉ 3.000đ cho cả đơn, áp thêm mã ưu đãi sinh viên đơn từ 45.000đ (-5.000đ) thì tổng cộng chỉ còn 52.000đ — chia đều đúng 13.000đ mỗi bạn cho cả buổi tối học bài vui vẻ.""",
    },
    {
        "slug": "banh-trang-tron-va-tra-dao-bo-doi-gio-ra-choi-sinh-vien",
        "title": "Vì sao bánh tráng trộn + trà đào luôn là combo giờ ra chơi được đặt nhiều nhất?",
        "excerpt": "Tổng giá chỉ 33.000đ nhưng vừa có vị chua cay đậm đà vừa có ly trà mát lạnh. Tìm hiểu lý do bộ đôi này luôn đứng đầu lượt đặt buổi chiều tại LHU.",
        "category_slug": "do-an-vat-nuoc-uong",
        "cover_image_url": IMG_SNACKS,
        "cover_image_credit": CREDIT_CLAY,
        "meta_title": "Combo bánh tráng trộn và trà đào giờ ra chơi sinh viên LHU",
        "meta_description": "Khám phá bộ đôi bánh tráng trộn muối tôm tắc 15k và trà đào cam sả 18k tại Kho LHU: cùng một nguồn hàng, tiết kiệm phí ship và nạp năng lượng cực nhanh.",
        "tags": ["bánh tráng trộn", "trà đào cam sả", "combo giờ ra chơi", "Kho LHU"],
        "reading_time_minutes": 3,
        "days_ago": 8,
        "content_markdown": """Giờ ra chơi giữa buổi chiều ở Đại học Lạc Hồng thường khá ngắn, nhưng đây lại là lúc bụng bắt đầu lưng lửng vì bữa trưa đã tiêu hóa gần hết. Nếu xem danh sách các đơn hàng ghép từ Kho LHU, bộ đôi bánh tráng trộn muối tôm tắc và trà đào cam sả gần như ngày nào cũng đứng đầu bảng.

## Sự cân bằng vị giác rất hợp với thời tiết Biên Hòa

Lý do đầu tiên rất đơn giản: hai món này bù trừ hương vị cho nhau cực kỳ hợp.
- Bánh tráng trộn có vị mặn nhẹ của muối tôm, độ bùi của đậu phộng, mùi thơm hành phi và chút cay tê kích thích vị giác sau nhiều giờ ngồi nghe giảng.
- Trà đào cam sả mát lạnh đi kèm ngay sau đó giúp cân bằng lại độ cay, làm dịu cổ họng và giữ cơ thể tỉnh táo cho 2 tiết học cuối buổi.

## Lợi thế lớn về chi phí khi đặt chung từ Kho LHU

Điểm nhiều bạn sinh viên chưa để ý là cả bánh tráng trộn (15.000đ) và trà đào cam sả size L (18.000đ) đều xuất phát từ cùng nguồn Kho LHU:
- Tổng tiền 2 món là 33.000đ.
- Vì nằm trong cùng một nguồn hàng nên phí giao theo đợt chỉ tính đúng 1 lần 3.000đ, không hề bị cộng thêm phí tách nguồn.
- Nếu đặt chung với 1 người bạn nữa để tổng đơn vượt 35.000đ hoặc 45.000đ, bạn còn mở khóa thêm mã miễn phí giao hàng hoặc giảm 5.000đ ngay trong ngăn Giỏ hàng.

[[product:banh-trang-tron-muoi-tom-tac]]

[[product:tra-dao-cam-sa-size-l]]

## Mẹo nhỏ khi đặt combo này để ăn ngon nhất

Khi bấm vào từng món trên LHU Mini Mart, bạn nhớ chọn nhanh 2 ghi chú nhỏ: Tách sốt tắc cho bánh tráng trộn (để tới lúc ra chơi mới bóp tắc trộn cho giòn ngon) và Đá riêng cho trà đào (tránh bị tan đá nhạt nước nếu bạn nhận hàng từ đầu ca chiều).""",
    },
    {
        "slug": "uong-nuoc-dung-cach-khi-hoc-lien-2-ca-thuc-hanh-tai-lhu",
        "title": "Học liền 2 ca thực hành buổi chiều: Cách bổ sung nước và năng lượng gọn nhẹ",
        "excerpt": "Các buổi thực hành phòng máy, thí nghiệm hay xưởng tại LHU thường kéo dài 4–5 tiếng liên tục. Mẹo chuẩn bị nước uống và đồ ăn nhẹ không làm gián đoạn buổi học.",
        "category_slug": "do-an-vat-nuoc-uong",
        "cover_image_url": IMG_DRINKS,
        "cover_image_credit": CREDIT_CLAY,
        "meta_title": "Cách bổ sung nước và năng lượng khi học 2 ca thực hành LHU",
        "meta_description": "Kinh nghiệm giữ tỉnh táo cho sinh viên LHU khi học liền 2 ca thực hành phòng máy hoặc phòng lab: chọn nước lọc lạnh, snack gọn nhẹ và khung giờ đặt hợp lý.",
        "tags": ["thực hành LHU", "phòng lab", "nước suối lạnh", "năng lượng học tập"],
        "reading_time_minutes": 3,
        "days_ago": 7,
        "content_markdown": """Sinh viên các ngành kỹ thuật, công nghệ thông tin, dược hay tự động hóa tại Đại học Lạc Hồng đều rất quen với lịch học thực hành kéo dài từ 12h30 tới gần 17h00. Ngồi tập trung trước màn hình máy tính hoặc đứng thao tác thiết bị liên tục mấy tiếng đồng hồ khiến cơ thể mất sức nhanh hơn nhiều so với giờ học lý thuyết.

## Quy định cần nhớ tại phòng máy và phòng thí nghiệm

Hầu hết các phòng lab thiết bị và phòng máy thực hành đều cấm tuyệt đối việc mang ly nước mở nắp hoặc đồ ăn có nước đặt lên bàn máy để tránh sự cố chập điện, hư hỏng thiết bị. Vì vậy, cách chuẩn bị an toàn và lịch sự nhất là:
- Chọn chai nước suối có nắp vặn kín (500ml), để gọn trong ngăn hông balo và chỉ uống ở khu vực cho phép hoặc lúc ra hành lang giải lao.
- Chọn đồ ăn nhẹ đóng gói khô (như snack gói gọn) để ăn nhanh trong 10 phút chuyển ca ngoài sảnh, tuyệt đối không để rơi vụn thức ăn trong phòng lab.

## Lưu ý về điểm giao hàng khi bạn đang ở phòng lab

Trên LHU Mini Mart, các phòng lab thiết bị và phòng đang tổ chức thi được cài đặt mặc định không nhận giao tận cửa phòng để giữ an toàn thiết bị và trật tự lớp học. Bạn nên đặt trước vào đợt trưa 11:30 để nhận gọn tại Trạm Ngăn A–F ở cổng cơ sở (như Cơ sở 3 hoặc Cơ sở Dược) rồi cất sẵn vào balo trước khi bước vào ca thực hành đầu tiên.

[[product:nuoc-suoi-aquafina-500ml]]

[[product:snack-bi-do-rong-bien-gion]]

Chuẩn bị sẵn một chai nước suối lạnh và một gói ăn nhẹ từ đầu buổi giúp bạn duy trì sự tỉnh táo đều đặn tới hết ca 2 mà không phải vội vã chạy ra ngoài cổng giữa giờ.""",
    },
    {
        "slug": "meo-ghi-chu-do-uong-it-da-tach-sot-khi-dat-hang-tai-lhu",
        "title": "Mẹo chọn ghi chú 1 chạm (ít đá, tách sốt, không hành) để nhận món đúng ý",
        "excerpt": "Không cần gõ tin nhắn dài dòng dễ bị đọc sót lúc quán đông. Hướng dẫn dùng hệ thống chip ghi chú 1 chạm trên LHU Mini Mart để tem dán túi in nổi bật yêu cầu của bạn.",
        "category_slug": "do-an-vat-nuoc-uong",
        "cover_image_url": IMG_DRINKS,
        "cover_image_credit": CREDIT_CLAY,
        "meta_title": "Mẹo dùng ghi chú 1 chạm khi đặt đồ ăn nước uống tại LHU",
        "meta_description": "Hướng dẫn cách chọn chip ghi chú nhanh (ít đá, đá riêng, tách sốt, không hành) trên LHU Mini Mart để quán đối tác đóng gói chuẩn ý ngay cả giờ cao điểm.",
        "tags": ["ghi chú 1 chạm", "đặt món LHU", "ít đá", "tách sốt"],
        "reading_time_minutes": 3,
        "days_ago": 6,
        "content_markdown": """Một trong những nỗi bực nhỏ nhưng rất hay gặp khi đặt đồ ăn online là mình đã dặn không hành, không ớt hoặc ít đá nhưng lúc mở hộp ra quán vẫn bỏ đầy vì giờ trưa quá đông, chủ quán không kịp đọc hết dòng ghi chú dài.

## Cách hệ thống ghi chú 1 chạm trên LHU Mini Mart giải quyết vấn đề này

Thay vì để bạn phải tự gõ từng chữ trên màn hình điện thoại lúc đang vội giữa giờ ra chơi, LHU Mini Mart thiết kế sẵn bộ chip ghi chú đặc thù theo từng món:
- Với cơm tấm, cơm gà, bánh mì, xôi: có sẵn các chip Không hành, Ít cơm, Thêm ớt, Nước mắm riêng, Tách nước tương, Không ngò.
- Với trà đào, nước uống: có sẵn Ít đường, Ít đá, Đá riêng, Lấy chai lạnh.
- Với bánh tráng trộn, đồ ăn vặt: có sẵn Ít cay, Không hành phi, Tách sốt tắc.

Quan trọng hơn, mọi ghi chú bạn chọn sẽ được làm nổi bật trực tiếp trên màn hình nấu của quán và in rõ ràng lên tem dán túi hàng, giúp cô chú chủ quán nhìn lướt qua là thấy ngay dù đang chuẩn bị hàng chục phần cùng lúc.

## Thao tác chọn ghi chú đúng chỗ trong 2 giây

Trên màn hình danh sách sản phẩm, các thẻ món ăn được giữ gọn gàng để bạn lướt xem thực đơn nhanh nhất. Khi muốn thêm ghi chú riêng cho một món:
1. Chạm thẳng vào hình ảnh món ăn để mở bảng chi tiết nhanh (Quick-Sheet).
2. Bấm 1 chạm vào các chip ghi chú có sẵn (hoặc gõ thêm yêu cầu đặc biệt ngắn gọn ở ô bên dưới) rồi bấm Thêm vào giỏ.
3. Nếu lỡ bấm nút dấu cộng nhanh ngoài màn hình chính, bạn vẫn có thể mở ngăn Giỏ hàng và bổ sung hoặc sửa ghi chú dưới từng món bất cứ lúc nào trước khi thanh toán.

[[product:tra-dao-cam-sa-size-l]]

[[product:banh-trang-tron-muoi-tom-tac]]

Chỉ thêm một thao tác chạm 2 giây, món ăn và ly nước bạn nhận lúc 12h trưa sẽ vừa miệng y như đứng gọi trực tiếp tại quầy.""",
    },
    # =========================================================================
    # CHUYÊN MỤC 4: CẨM NANG LHU MINI MART (cam-nang-lhu-mini-mart) — 5 bài
    # =========================================================================
    {
        "slug": "huong-dan-dat-hang-4-cham-nhan-tai-tram-ngan-a-f",
        "title": "Hướng dẫn đặt đồ 4 chạm và nhận hàng bằng mã 4 ký tự tại Trạm Ngăn A–F",
        "excerpt": "Quy trình đặt hàng nhanh trong 30 giây và cách dùng thẻ Boarding Pass chứa mã 4 ký tự (kiểu B482) để nhận túi hàng nóng hổi tại đúng Ngăn A–F chỉ trong 15 giây.",
        "category_slug": "cam-nang-lhu-mini-mart",
        "cover_image_url": IMG_FOOD,
        "cover_image_credit": CREDIT_CLAY,
        "meta_title": "Hướng dẫn đặt đồ 4 chạm và nhận hàng tại Trạm Ngăn A–F LHU",
        "meta_description": "Quy trình 4 bước đặt cơm, nước, văn phòng phẩm trên LHU Mini Mart và cách đối chiếu mã nhận hàng 4 ký tự (VD: B482) tại Trạm Ngăn A–F cực nhanh.",
        "tags": ["hướng dẫn đặt hàng", "trạm ngăn A-F", "mã B482", "LHU Mini Mart"],
        "reading_time_minutes": 4,
        "days_ago": 5,
        "content_markdown": """LHU Mini Mart được xây dựng riêng cho nhịp học ngắn của sinh viên Đại học Lạc Hồng: bạn không cần phải điền địa chỉ dài dòng hay nghe điện thoại shipper giữa lúc đang ngồi trong giảng đường. Toàn bộ quá trình từ lúc mở web tới lúc hoàn tất đơn chỉ gói gọn trong 4 chạm.

## 4 bước đặt đơn nhanh trên điện thoại

1. Chọn cơ sở nhận hàng: Ngay góc trên bên trái màn hình, chạm vào mục Giao đến (ví dụ Cơ sở 3 · Khu Bửu Long) để chọn đúng cơ sở bạn đang học (Cơ sở 1, 2, 3, Cơ sở Dược hoặc KTX LHU).
2. Chọn món muốn mua: Bấm dấu cộng (+) để thêm nhanh hoặc chạm vào ảnh món để chọn chip ghi chú 1 chạm (không hành, ít đá, tách sốt...).
3. Mở Giỏ hàng và áp mã ưu đãi: Kiểm tra tạm tính, phí giao theo đợt minh bạch (3.000đ) và chọn mã giảm giá sinh viên phù hợp ngay trong ngăn Giỏ hàng.
4. Xác nhận đặt đơn: Chọn thanh toán chuyển khoản VietQR 24/7 hoặc tiền mặt tại trạm rồi bấm hoàn tất.

[[product:com-tam-suon-bi-cha-co-a]]

## Cách nhận hàng trong 15 giây tại Trạm Ngăn A–F

Điểm khác biệt lớn nhất của LHU Mini Mart so với việc shipper đứng phát hàng lộn xộn ngoài cổng là hệ thống phân loại theo 6 ngăn từ A đến F:
- Ngay sau khi đơn được xác nhận, mục Đơn hàng của bạn sẽ hiển thị một thẻ nhận hàng (Boarding Pass) có mã 4 ký tự, ví dụ B482.
- Chữ cái đầu tiên (B) chính là ngăn chứa túi hàng của bạn tại trạm (Ngăn B), còn 3 chữ số phía sau (482) là số thứ tự đơn.
- Tới giờ phát hàng (khung 12:00–12:30 cho đợt trưa), bạn chỉ cần đi thẳng tới đúng Ngăn B tại trạm cổng cơ sở đã chọn, đưa màn hình mã B482 (kèm mã xác minh phụ) cho shipper đối chiếu và nhận ngay túi hàng nóng hổi mà không phải chen lấn tìm kiếm.

## Mẹo cài ra màn hình chính điện thoại như một ứng dụng

LHU Mini Mart hỗ trợ chuẩn PWA: trên trình duyệt Chrome (Android) hoặc Safari (iPhone), bạn chỉ cần bấm Chia sẻ rồi chọn Thêm vào Màn hình chính. Lần sau mở từ màn hình chính sẽ vào thẳng thực đơn trong tích tắc mà không cần gõ lại địa chỉ web.""",
    },
    {
        "slug": "chinh-sach-gia-goc-0-phan-tram-doi-gia-tai-lhu-mini-mart",
        "title": "Chính sách giá gốc 0% đội giá tại LHU Mini Mart hoạt động như thế nào?",
        "excerpt": "Vì sao đặt cơm quán đối tác trên LHU Mini Mart có giá bằng đúng lúc ăn tại quán, trong khi app ngoài thường đắt hơn 20–30%? Xem cơ chế vận hành minh bạch.",
        "category_slug": "cam-nang-lhu-mini-mart",
        "cover_image_url": IMG_FOOD,
        "cover_image_credit": CREDIT_CLAY,
        "meta_title": "Chính sách giá gốc 0% đội giá tại LHU Mini Mart hoạt động sao?",
        "meta_description": "Giải thích minh bạch mô hình 0% đội giá tại quán đối tác và đối soát hoa hồng thấp 5% của LHU Mini Mart giúp sinh viên LHU ăn ngon đúng giá thật.",
        "tags": ["0% đội giá", "giá gốc tại quán", "quán đối tác LHU", "minh bạch giá"],
        "reading_time_minutes": 4,
        "days_ago": 4,
        "content_markdown": """Câu hỏi đầu tiên mà nhiều bạn sinh viên LHU đặt ra khi mới thấy nhãn QUÁN · 0% trên thẻ món ăn là: bán đúng giá gốc tại quán và phí ship chỉ 3.000đ thì hệ thống lấy kinh phí từ đâu để duy trì, liệu có phụ thu ẩn lúc thanh toán không?

## Vì sao app giao đồ ăn bên ngoài thường có giá món cao hơn tại quán?

Trên các ứng dụng giao đồ ăn thương mại lớn, mức chiết khấu thu từ chủ quán thường lên tới 25%–30% trên mỗi đơn hàng, chưa kể chi phí chạy quảng cáo hiển thị. Với các quán cơm bình dân quanh trường vốn có biên lợi nhuận rất mỏng, cô chú chủ quán buộc phải tăng giá niêm yết trên app thêm 5.000đ–10.000đ mỗi hộp mới không bị lỗ. Cuối cùng, người chịu phần chênh lệch đó chính là sinh viên.

## Cơ chế 3 trụ cột giúp LHU Mini Mart giữ trọn cam kết 0% đội giá

1. Chiết khấu đối tác siêu thấp (5%): Quán đối tác quanh LHU chỉ chia sẻ 5% hoa hồng đối soát cuối đợt (nhận thực 95%) và cam kết giữ nguyên 100% giá bán như tại quầy. Đổi lại, quán nhận được đơn gom hàng chục phần cùng lúc theo khung giờ cố định, không tốn chi phí quảng cáo hay mặt bằng chỗ ngồi giờ cao điểm.
2. Tối ưu chi phí vận chuyển bằng gom đợt: Thay vì 1 shipper chỉ chạy 1 hộp cơm lẻ tốn nhiều xăng và thời gian, một chuyến gom đợt tại LHU mang gọn từ 15–20 phần về cùng một trạm cổng cơ sở, nhờ đó phí giao chia đều xuống chỉ còn 3.000đ.
3. Nguồn thu bổ trợ từ Kho bán lẻ LHU: Sàn tự nhập trực tiếp nước uống, đồ ăn vặt và văn phòng phẩm bán tại Kho LHU — đây là phần giúp duy trì vận hành kỹ thuật và hỗ trợ mã giảm giá cho sinh viên.

[[product:com-ga-xoi-mo-gion-da]]

## Minh bạch 100% trước khi bấm đặt đơn

Toàn bộ tiền món, phí giao theo đợt và mức giảm giá đều hiển thị thành từng dòng rõ ràng trong Giỏ hàng trước khi bạn xác nhận. Không có phí dịch vụ nền tảng ẩn, không phụ thu thời tiết và không tăng giá đột ngột vào giờ trưa.""",
    },
    {
        "slug": "huong-dan-thanh-toan-vietqr-va-tien-mat-tai-tram-lhu",
        "title": "Nên chọn chuyển khoản VietQR hay tiền mặt tại trạm khi đặt hàng LHU Mini Mart?",
        "excerpt": "So sánh nhanh hai phương thức thanh toán trên LHU Mini Mart: chuyển khoản VietQR tự động xác nhận không cần chờ tiền thối và tiền mặt (COD) tại trạm Ngăn A–F.",
        "category_slug": "cam-nang-lhu-mini-mart",
        "cover_image_url": IMG_DRINKS,
        "cover_image_credit": CREDIT_CLAY,
        "meta_title": "Thanh toán VietQR hay tiền mặt tại trạm LHU Mini Mart?",
        "meta_description": "Hướng dẫn chi tiết cách thanh toán VietQR tự động giữ suất trong 10 phút và thanh toán tiền mặt tại trạm Ngăn A–F trên LHU Mini Mart.",
        "tags": ["VietQR", "thanh toán COD", "đặt hàng LHU", "hướng dẫn thanh toán"],
        "reading_time_minutes": 3,
        "days_ago": 3,
        "content_markdown": """LHU Mini Mart hỗ trợ song song 2 hình thức thanh toán quen thuộc nhất với sinh viên là Chuyển khoản VietQR 24/7 và Tiền mặt tại trạm (COD). Tùy vào thói quen dùng app ngân hàng hay tiền lẻ trong ví, bạn có thể chọn cách thuận tiện nhất cho từng đơn hàng.

## 1. Chuyển khoản VietQR 24/7 (Khuyên dùng giờ cao điểm trưa)

Khi chọn VietQR ở bước thanh toán, hệ thống tự động sinh mã QR chuẩn Napas đã điền sẵn số tài khoản, số tiền chính xác tới từng đồng và nội dung chuyển khoản riêng cho đơn của bạn.
- Ưu điểm lớn nhất: Quét mã bằng bất kỳ ứng dụng ngân hàng nào tại Việt Nam, hệ thống tự động xác nhận trạng thái đã thanh toán ngay lập tức. Khi xuống trạm nhận hàng lúc 12h trưa, bạn chỉ cần đọc mã 4 ký tự và lấy túi hàng đi ngay, không mất thời gian rút ví hay chờ shipper thối tiền lẻ.
- Lưu ý quan trọng: Hệ thống sẽ giữ suất món ăn cho bạn trong vòng 10 phút để hoàn tất chuyển khoản và bắt buộc giữ nguyên nội dung chuyển khoản hệ thống đã tạo sẵn. Quá 10 phút chưa thanh toán, suất sẽ tự động nhả ra cho sinh viên khác.

## 2. Thanh toán Tiền mặt tại trạm (COD)

Phù hợp với những bạn không mang sẵn tiền trong tài khoản ngân hàng hoặc đặt đơn nhỏ lẻ.
- Cách dùng: Chọn Tiền mặt tại trạm lúc đặt hàng, đơn sẽ được xác nhận ngay và phát thẻ mã 4 ký tự. Khi tới đúng Ngăn A–F nhận túi hàng, bạn kiểm tra đơn và đưa tiền mặt trực tiếp cho shipper.
- Mẹo nhỏ: Chuẩn bị sẵn tiền lẻ vừa đủ (ví dụ 20k, 10k, 5k) giúp cả hàng sinh viên phía sau bạn nhận đồ nhanh hơn rất nhiều trong khung giờ nghỉ trưa ngắn.

[[product:banh-mi-thit-nuong-cha-lua]]

Dù chọn VietQR hay tiền mặt, giá món và phí giao theo đợt của bạn đều giữ nguyên 100%, không hề có phụ phí thanh toán.""",
    },
    {
        "slug": "cach-mo-shop-sinh-vien-ban-hang-tu-giao-0d-tai-lhu",
        "title": "Hướng dẫn mở Shop Sinh viên LHU: Đăng bán đồ handmade, giáo trình cũ 0đ ship",
        "excerpt": "Bạn là sinh viên LHU muốn bán móc khóa len, bánh tự làm hay thanh lý giáo trình cũ? Tìm hiểu quy trình mở Shop Sinh viên và hình thức tự giao sân trường 0đ ship.",
        "category_slug": "cam-nang-lhu-mini-mart",
        "cover_image_url": IMG_SNACKS,
        "cover_image_credit": CREDIT_CLAY,
        "meta_title": "Hướng dẫn mở Shop Sinh viên LHU bán hàng tự giao 0đ ship",
        "meta_description": "Quy trình đăng ký mở Shop Sinh viên (Student Shop) tại mục Bán hàng SV trên LHU Mini Mart: Admin duyệt uy tín, hỗ trợ tự giao sân trường 0đ hoặc giao Trạm A–F.",
        "tags": ["Shop Sinh viên LHU", "bán hàng SV", "khởi nghiệp sinh viên", "tự giao 0đ"],
        "reading_time_minutes": 4,
        "days_ago": 2,
        "content_markdown": """Ngoài Kho bán lẻ LHU và các quán ăn đối tác quanh trường, LHU Mini Mart còn có một khu vực riêng mang tên Góc Khởi Nghiệp — Shop Sinh viên (truy cập ngay tại mục Bán hàng SV trên thanh điều hướng). Đây là nơi dành cho sinh viên hoặc câu lạc bộ trong Đại học Lạc Hồng muốn đăng bán đồ handmade, bánh tự làm, phụ kiện học tập hay thanh lý giáo trình cũ cho chính bạn bè cùng trường.

## Hai hình thức giao nhận linh hoạt dành riêng cho Shop Sinh viên

Khi đăng ký mở Shop Sinh viên, bạn có thể chọn một hoặc cả hai cách giao hàng:
- Tự giao sân trường (CAMPUS_MEETUP — 0đ phí ship): Người bán và người mua tự hẹn trao tay trực tiếp tại ghế đá, sảnh hoặc cổng cơ sở sau giờ học. Hệ thống có cơ chế xác nhận 2 chiều rõ ràng để đảm bảo giao dịch minh bạch.
- Gửi giao qua Trạm Ngăn A–F (3.000đ): Nếu bạn bận tiết không trực tiếp đi giao được, có thể gửi kiện hàng qua hệ thống shipper gom đợt của sàn giống như các đơn hàng khác.

## Quy trình 3 bước để mở gian hàng trên LHU Mini Mart

1. Đăng nhập tài khoản sinh viên LHU và truy cập mục Bán hàng SV (/ban-hang).
2. Điền thông tin đăng ký Shop (tên gian hàng, khoa/CLB đang theo học, mô tả mặt hàng dự kiến bán và phương thức giao nhận hỗ trợ). Hồ sơ sẽ được Admin kiểm duyệt để xác thực đúng người thật trong trường.
3. Sau khi Shop được duyệt, bạn có thể đăng sản phẩm mới kèm ảnh chụp thật và giá bán minh bạch. Từng sản phẩm cũng đi qua bước duyệt nhanh trước khi hiển thị công khai nhằm bảo vệ quyền lợi chung của người mua và giữ uy tín cho toàn bộ cộng đồng Shop Sinh viên.

[[product:snack-bi-do-rong-bien-gion]]

## Mức phí vận hành thân thiện với sinh viên

Hoa hồng áp dụng cho Shop Sinh viên được thiết kế rất nhẹ (linh hoạt 0%–3% tùy chính sách từng đợt hỗ trợ sinh viên khởi nghiệp), giúp các bạn thử sức kinh doanh nhỏ ngay trong khuôn viên trường mà không lo áp lực chi phí mặt bằng hay phí sàn nặng như các sàn thương mại điện tử lớn.""",
    },
    {
        "slug": "bao-mat-thong-tin-sinh-vien-tren-tem-tui-hang-privacy-by-design",
        "title": "Vì sao tem túi hàng LHU Mini Mart không in MSSV hay số điện thoại của bạn?",
        "excerpt": "Nhiều túi đồ ăn giao ngoài in công khai họ tên và số điện thoại dễ bị thu thập rác hoặc làm phiền. Xem cách LHU Mini Mart bảo vệ quyền riêng tư sinh viên ngay trên tem giấy.",
        "category_slug": "cam-nang-lhu-mini-mart",
        "cover_image_url": IMG_FOOD,
        "cover_image_credit": CREDIT_CLAY,
        "meta_title": "Bảo mật thông tin sinh viên trên tem túi hàng LHU Mini Mart",
        "meta_description": "Tìm hiểu thiết kế Privacy-by-Design của LHU Mini Mart: tem dán túi chỉ in Cơ sở, mã đơn và kiện hàng, tuyệt đối không lộ MSSV, họ tên đầy đủ hay số điện thoại.",
        "tags": ["bảo mật dữ liệu", "Privacy-by-Design", "tem túi hàng", "quyền riêng tư LHU"],
        "reading_time_minutes": 3,
        "days_ago": 1,
        "content_markdown": """Nếu để ý các túi đồ ăn hoặc gói hàng giao nhanh thông thường, bạn sẽ thấy ngay mặt ngoài túi in rõ mồn một họ tên đầy đủ, số điện thoại cá nhân và cả địa chỉ cụ thể. Khi ăn xong bỏ túi vào thùng rác công cộng ở sân trường hoặc KTX, toàn bộ thông tin cá nhân đó rất dễ bị chụp lại hoặc lộ ra ngoài mà bạn không hề hay biết.

## Thiết kế Privacy-by-Design trên từng chiếc tem túi hàng LHU Mini Mart

Ngay từ bước thiết kế vận hành, LHU Mini Mart áp dụng nguyên tắc bảo vệ dữ liệu cá nhân (Privacy-by-Design) theo Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15. Chiếc tem dán bên ngoài túi đồ của bạn chỉ in đúng 4 ô thông tin cần thiết để giao nhận chính xác:
- Ô 1: Mã cơ sở nhận hàng (ví dụ Cơ sở 3, KTX).
- Ô 2: Điểm trạm hoặc ngăn nhận hàng (Ngăn A–F).
- Ô 3: Mã đơn rút gọn (ví dụ #042) và mã nhận hàng 4 ký tự (B482).
- Ô 4: Số kiện (Kiện 1/2) và ghi chú món ăn (ví dụ Không hành, Ít cơm).

Tuyệt đối không bao giờ in Mã số sinh viên (MSSV), họ tên đầy đủ hay số điện thoại lên mặt ngoài tem giấy hay tem nhiệt dán trên túi.

[[product:xoi-ga-xe-hanh-phi]]

## Bảo mật cả trong trường hợp giao tại điểm dự phòng

Trong tình huống bạn kẹt tiết chưa kịp xuống trạm và cần shipper gửi hàng tại điểm nhận dự phòng an toàn, quy trình chụp ảnh xác nhận trên ứng dụng Shipper cũng nhắc rõ khung hình chỉ chụp túi hàng và vị trí đặt túi — tuyệt đối không chụp lộ khuôn mặt sinh viên hay giấy tờ cá nhân.

## Quyền kiểm soát của bạn khi dùng hệ thống

Mọi tài khoản trên LHU Mini Mart đều được mã hóa mật khẩu chuẩn mạnh, bảo vệ chống đăng nhập sai nhiều lần bằng giới hạn tần suất và Captcha tự động. Nhờ tách bạch rõ giữa mã giao nhận công khai (B482) và thông tin cá nhân lưu bảo mật trong hệ thống, bạn có thể yên tâm đặt đồ ăn hay đồ dùng học tập hằng ngày tại trường mà không còn lo bị lộ số điện thoại sau mỗi bữa trưa.""",
    },
]
