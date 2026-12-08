# Tiêu chí Chấm điểm & Quy đổi sang Mã nguồn mở — LHU Mini Mart

> Bảng tiêu chí chấm điểm môn học được **quy đổi 1-1 sang hệ thống mã nguồn mở hiện đại** (`Next.js PWA` + `React/Vite Management` + `Python FastAPI` + `PostgreSQL` — đã được giảng viên cho phép thay thế WordPress miễn bảo đảm mã nguồn mở, đủ tiêu chí và giải thích được).

---

## 1. Bảng Tiêu chí Chấm điểm & Cách LHU Mini Mart Đáp ứng

| STT | Tiêu chí | Mô tả gốc theo phiếu chấm | Buổi | Điểm | Cách LHU Mini Mart đáp ứng (Mã nguồn mở) |
| :---: | :--- | :--- | :---: | :---: | :--- |
| **A** | **Website (nhóm)** | | | **3,5đ** | |
| 1 | **Giao diện & đáp ứng** | Giao diện phù hợp chủ đề, menu rõ ràng; hiển thị tốt trên điện thoại và máy tính. | 2 | 0,5đ | `apps/customer` (Mobile-First PWA) + `apps/management` (Responsive cho Quán trên ĐT/tablet & Admin trên máy tính). |
| 2 | **Chức năng theo chủ đề** | Bán hàng: sản phẩm, giỏ hàng, `>= 2` cách thanh toán (chế độ thử), mã giảm giá. Tin tức/blog: chuyên mục, tìm kiếm, bài liên quan. Mọi site: form liên hệ, nút Zalo/Facebook. | 2 | 1,0đ | Bán 4 nhóm hàng (*Đồ ăn, Đồ ăn vặt, Nước uống, Đồ dùng học tập*); giỏ đa nguồn; **2 cổng thanh toán thử** (*VietQR/SePay Sandbox* + *COD nhận tại trạm*); **Mã giảm giá (`promotions`)**; **Blog LHU** (chuyên mục, tìm kiếm, bài liên quan); **Form liên hệ + Nút nổi Zalo/Facebook**. |
| 3 | **Nội dung** | Nội dung đúng chủ đề, đã kiểm tra thông tin (không để nguyên văn AI viết sai/bịa); ảnh tự chụp hoặc ghi nguồn. **20 bài viết chuẩn SEO**. **Tất cả bài viết được index lên Google**. | 2, 11 | 1,0đ | Viết & kiểm duyệt **20 bài SEO** gắn thực tế sinh viên ĐH Lạc Hồng (đồ dùng học tập, ăn uống quanh CS1–CS3, hướng dẫn đặt hàng); dùng ảnh tự chụp hoặc ghi rõ nguồn; SSR Next.js + submit Google Search Console để index đủ 20/20 bài. |
| 4 | **Theme & Plugin tùy biến** | Có child theme hoặc 1 plugin nhỏ nhóm tự làm (được nhờ AI viết), chạy không lỗi và giải thích được từng phần. Đã được kết nối Google Console, Analytic. | 4 | 1,0đ | Quy đổi mã nguồn mở: tự xây **Design System / Theme riêng (`packages/ui-theme`)** và **1 module/plugin lõi độc lập (`packages/lhu-delivery-engine`)** xử lý chọn 9 cơ sở LHU, tính phí ship `3k/+2k/+3k`, kiểm tra sức chứa giỏ xe & sinh mã ngăn `B482`; gắn **Google Search Console + Google Analytics 4**. |
| **B** | **Mã nguồn mở & triển khai (nhóm)** | | | **3,0đ** | |
| 5 | **Tên miền & HTTPS** | Website chạy trên tên miền riêng (`.id.vn` hoặc khác), có HTTPS. | 5 | 0,5đ | Deploy lên VPS/Cloud (VD: `lhuminimart.id.vn` cho khách, `quanly.lhuminimart.id.vn` cho quán & admin), bật HTTPS (Let's Encrypt / Cloudflare). |
| 6 | **Git & GitHub** | Repo có `README`, `LICENSE`, `.gitignore`; commit rải đều nhiều tuần, mỗi thành viên đều có commit; không đưa mật khẩu, file cấu hình bí mật (`wp-config.php` / `.env`) lên. | 7 | 0,5đ | Có sẵn [README.md](../README.md), [LICENSE](../LICENSE) (MIT), [.gitignore](../.gitignore) chặn `.env*`, key & file backup; chia nhánh/PR để mỗi thành viên commit rải đều nhiều tuần. |
| 7 | **Giấy phép & ghi nguồn** | Liệt kê theme, plugin, ảnh đã dùng kèm giấy phép; không dùng bản bẻ khóa (nulled). | 3 | 0,5đ | Lập bảng kê đầy đủ tại [LICENSES.md](LICENSES.md) cho mọi thư viện mã nguồn mở (`Next.js`, `FastAPI`, `Tailwind`, `Leaflet`...) và nguồn ảnh; 100% mã nguồn mở hợp pháp. |
| 8 | **Bảo mật & sao lưu** | Mật khẩu mạnh, chặn đăng nhập sai nhiều lần hoặc captcha, cập nhật đầy đủ; có bản sao lưu và khôi phục được. | 10 | 0,5đ | Mật khẩu hash Argon2/Bcrypt + quy tắc mật khẩu mạnh; **Rate Limiting / khóa tạm khi đăng nhập sai nhiều lần** (+ Captcha ở form đăng nhập/liên hệ); script `pg_dump` / `pg_restore` PostgreSQL trong `scripts/backup/` có kiểm thử khôi phục thực tế. |
| 9 | **SEO & tốc độ** | Có `sitemap`, `robots.txt` (hiểu vai trò); **PageSpeed trên điện thoại từ 50 điểm trở lên**. | 10 | 0,5đ | Next.js App Router tự sinh `/sitemap.xml` và `/robots.txt`; tối ưu ảnh WebP (`next/image`), tách riêng `apps/customer` không gánh JS của Admin/Bản đồ → mục tiêu **PageSpeed Mobile $\ge 80$** (vượt xa ngưỡng 50). |
| **C** | **AI & năng lực cá nhân (chấm riêng từng SV)** | | | **3,5đ** | |
| 10 | **Dùng AI có trách nhiệm** | Nộp nhật ký dùng AI: hỏi AI việc gì, AI sai hoặc thiếu chỗ nào, mình kiểm tra và sửa thế nào (ít nhất 3 lần). | 11 | 0,5đ | Ghi chép thường xuyên tại [ai-log.md](ai-log.md) (tối thiểu 3 lần/SV hoặc đầy đủ theo từng thành viên). |
| 11 | **Vấn đáp** | Trả lời câu hỏi về đúng phần mình phụ trách (ghi trong file PowerPoint) và 1 câu lý thuyết (giấy phép, Git, DNS...). | 12 | 1,5đ | Slide PowerPoint ghi rõ từng thành viên phụ trách module nào; ôn lý thuyết MIT/GPL, Git workflow, DNS/HTTPS, SEO. |
| 12 | **Thao tác tại chỗ** | Làm 1 thay đổi nhỏ GV yêu cầu ngay trên website/repo trong 10 phút (sửa giao diện, thêm chức năng, commit...). Được dùng AI, nhưng tự thao tác và giải thích được. | 12 | 1,5đ | Nhờ Monorepo tách rõ `customer` / `management` / `api`, mỗi bạn luyện sửa nhanh UI/API + `git commit` & `push` trong dưới 10 phút. |
| **+** | **Điểm cộng (tối đa +1, tổng không quá 10)** | Gắn tính năng AI vào website (chatbot Gemini/Claude, hoặc AI mã nguồn mở chạy bằng Ollama) (buổi 11); gửi pull request cho dự án mã nguồn mở (buổi 8). | 8, 11 | +1,0đ | Module `ai_assistant` tích hợp **Chatbot Gemini / Ollama** qua Backend FastAPI (API key nằm trong `.env` server, tuyệt đối không lộ trên client/Git) gợi ý món & đồ dùng học tập theo ngân sách + gửi **PR cho 1 repo mã nguồn mở**. |
| | **TỔNG ĐIỂM (A + B + C)** | | | **/10** | |

### Quy định Điểm trừ & Lưu ý Bắt buộc
- **Điểm A, B** chấm chung cho cả nhóm; **điểm C** chấm riêng từng sinh viên.
- **Điểm trừ (`-1 điểm`):** Lộ mật khẩu / API key / `.env` (hoặc file config chứa secret) lên Git, hoặc dùng mã nguồn/template bẻ khóa.
- **Nguyên tắc AI:** Được dùng AI ở mọi phần, nhưng **phần nào sinh viên không giải thích được thì không tính điểm phần đó**.
