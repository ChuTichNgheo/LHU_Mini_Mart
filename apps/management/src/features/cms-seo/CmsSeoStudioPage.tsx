import { useState, type ChangeEvent, type DragEvent, type FormEvent } from "react";
import type { BlogCategorySlug } from "@lhu-mini-mart/shared-types";
import {
  FileText,
  Globe,
  RefreshCw,
  Save,
  Sparkles,
  UploadCloud,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "../../lib/auth-context";
import { evaluateSerpMeta, insertProductShortcode } from "./seo-studio-logic";

type CmsTab = "BLOG_SEO" | "PRODUCT_WEBP";

const BLOG_CATEGORIES: Array<{ slug: BlogCategorySlug; label: string }> = [
  { slug: "an-gi-quanh-lhu", label: "Ăn gì quanh LHU" },
  { slug: "goc-hoc-tap-mua-thi", label: "Góc học tập & Mùa thi" },
  { slug: "do-an-vat-nuoc-uong", label: "Đồ ăn vặt & Nước uống" },
  { slug: "cam-nang-lhu-mini-mart", label: "Cẩm nang LHU Mini Mart" },
];

export function CmsSeoStudioPage() {
  const { api, session } = useAuth();
  const [tab, setTab] = useState<CmsTab>("BLOG_SEO");

  // Blog SEO Studio state
  const [blogTitle, setBlogTitle] = useState(
    "Top 5 món cơm trưa dưới 30k gần Cơ sở 3 ĐH Lạc Hồng (0% đội giá)"
  );
  const [blogSlug, setBlogSlug] = useState("top-5-mon-com-trua-duoi-30k-co-so-3-lhu");
  const [blogCategory, setBlogCategory] = useState<BlogCategorySlug>("an-gi-quanh-lhu");
  const [blogExcerpt, setBlogExcerpt] = useState(
    "Tổng hợp 5 món cơm trưa giá gốc tại quán quanh Cơ sở 3 LHU Biên Hòa, đặt trước 11:30 nhận ngay tại trạm ngăn A–F chỉ 3k ship."
  );
  const [blogMarkdown, setBlogMarkdown] = useState(
    "## 1. Cơm tấm sườn bì chả Cô A\nMón tủ của sinh viên CS3 mỗi trưa nóng hổi.\n\n[[product:com-tam-suon-bi-cha]]"
  );
  const [blogCoverUrl, setBlogCoverUrl] = useState("");
  const [shortcodeSlug, setShortcodeSlug] = useState("com-tam-suon-bi-cha");
  const [uploadingBlogImg, setUploadingBlogImg] = useState(false);
  const [savingBlog, setSavingBlog] = useState(false);

  // Product WebP Dropzone state
  const [dragging, setDragging] = useState(false);
  const [uploadedAssets, setUploadedAssets] = useState<
    Array<{ url: string; thumbnail: string; name: string }>
  >([]);
  const [uploadingAsset, setUploadingAsset] = useState(false);
  const [revalidating, setRevalidating] = useState(false);

  const serp = evaluateSerpMeta(blogTitle, blogExcerpt);

  async function uploadFilesToFolder(files: File[], folder: "blog" | "products") {
    if (files.length === 0) return;
    if (folder === "blog") setUploadingBlogImg(true);
    else setUploadingAsset(true);

    try {
      for (const file of files.slice(0, 6)) {
        let url = URL.createObjectURL(file);
        let thumbnail = url;
        if (session && !session.isSandboxMode) {
          const uploaded = await api.core.uploadMedia(file, file.name, folder);
          url = uploaded.url;
          thumbnail = uploaded.thumbnail_url;
        }
        if (folder === "blog") {
          setBlogCoverUrl(url);
        } else {
          setUploadedAssets((prev) => [{ url, thumbnail, name: file.name }, ...prev]);
        }
      }
      toast.success(`Đã nén WebP & tải lên ${Math.min(files.length, 6)} ảnh!`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Tải ảnh WebP thất bại.");
    } finally {
      setUploadingBlogImg(false);
      setUploadingAsset(false);
    }
  }

  function handleDrop(e: DragEvent<HTMLDivElement>, folder: "blog" | "products") {
    e.preventDefault();
    setDragging(false);
    const files = Array.from(e.dataTransfer.files).filter((f) => f.type.startsWith("image/"));
    void uploadFilesToFolder(files, folder);
  }

  function handleFileInput(e: ChangeEvent<HTMLInputElement>, folder: "blog" | "products") {
    const files = Array.from(e.target.files ?? []);
    void uploadFilesToFolder(files, folder);
    e.target.value = "";
  }

  async function handlePublishBlog(e: FormEvent) {
    e.preventDefault();
    setSavingBlog(true);
    try {
      if (session && !session.isSandboxMode) {
        await api.createBlogPost({
          slug: blogSlug.trim(),
          title: blogTitle.trim(),
          excerpt: blogExcerpt.trim(),
          content_markdown: blogMarkdown,
          cover_image_url: blogCoverUrl || undefined,
          category_slug: blogCategory,
          is_published: true,
        });
      }
      toast.success(`Đã xuất bản bài viết SEO "/blog/${blogSlug}"!`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể xuất bản bài viết.");
    } finally {
      setSavingBlog(false);
    }
  }

  async function handleRevalidateStorefront() {
    setRevalidating(true);
    try {
      const res = await api.triggerStorefrontRevalidate([
        "/",
        "/blog",
        `/blog/${blogSlug}`,
        "/sitemap.xml",
      ]);
      if (res.ok) {
        toast.success("Đã Revalidate ISR Storefront (Trang chủ, Blog, Sitemap)!");
      } else {
        toast.info("Đã gửi yêu cầu Revalidate (kiểm tra REVALIDATE_SECRET trên Next.js).");
      }
    } catch {
      toast.info("Storefront local (cổng 3000) chưa chạy — bỏ qua bước gọi /api/revalidate.");
    } finally {
      setRevalidating(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5] p-4 sm:p-5">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-black text-[#16213E] sm:text-xl">
            <Sparkles className="h-5 w-5 text-[#D85A2A]" />
            CMS Kéo-thả WebP &amp; Blog SEO Studio
          </h1>
          <p className="text-xs text-[#52607A]">
            Tự nén ảnh WebP 420w, chèn shortcode Shoppable <code>[[product:slug]]</code>, xem trước
            Google SERP &amp; Revalidate ISR 1 chạm.
          </p>
        </div>

        <button
          type="button"
          disabled={revalidating}
          onClick={() => void handleRevalidateStorefront()}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#16213E] px-4 text-xs font-extrabold text-[#FAF9F5] hover:bg-[#D85A2A] disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${revalidating ? "animate-spin" : ""}`} />
          Revalidate ISR Storefront
        </button>
      </div>

      {/* 2 Tab */}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setTab("BLOG_SEO")}
          className={`inline-flex h-10 items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold transition ${
            tab === "BLOG_SEO"
              ? "bg-[#16213E] text-[#FAF9F5]"
              : "border border-[#D8E2EE] bg-[#FAF9F5] text-[#52607A]"
          }`}
        >
          <FileText className="h-4 w-4" />
          Blog SEO Studio &amp; SERP Preview
        </button>
        <button
          type="button"
          onClick={() => setTab("PRODUCT_WEBP")}
          className={`inline-flex h-10 items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold transition ${
            tab === "PRODUCT_WEBP"
              ? "bg-[#16213E] text-[#FAF9F5]"
              : "border border-[#D8E2EE] bg-[#FAF9F5] text-[#52607A]"
          }`}
        >
          <UploadCloud className="h-4 w-4" />
          Kho Ảnh WebP Kéo-thả ({uploadedAssets.length})
        </button>
      </div>

      {tab === "BLOG_SEO" ? (
        <div className="grid gap-4 lg:grid-cols-12">
          <form
            onSubmit={handlePublishBlog}
            className="space-y-3.5 rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5] p-5 lg:col-span-7"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-[11px] font-extrabold uppercase text-[#52607A]">
                  Tiêu đề bài viết (SEO Title)
                </label>
                <input
                  required
                  value={blogTitle}
                  onChange={(e) => setBlogTitle(e.target.value)}
                  className="mt-1 h-10 w-full rounded-xl border border-[#D8E2EE] bg-white px-3 text-xs font-bold text-[#16213E]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-extrabold uppercase text-[#52607A]">
                  Slug URL
                </label>
                <input
                  required
                  value={blogSlug}
                  onChange={(e) => setBlogSlug(e.target.value)}
                  className="mt-1 h-10 w-full rounded-xl border border-[#D8E2EE] bg-white px-3 font-mono text-xs font-bold text-[#16213E]"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-[11px] font-extrabold uppercase text-[#52607A]">
                  Chuyên mục Cẩm nang
                </label>
                <select
                  value={blogCategory}
                  onChange={(e) => setBlogCategory(e.target.value as BlogCategorySlug)}
                  className="mt-1 h-10 w-full rounded-xl border border-[#D8E2EE] bg-white px-3 text-xs font-bold text-[#16213E]"
                >
                  {BLOG_CATEGORIES.map((c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-extrabold uppercase text-[#52607A]">
                  Ảnh bìa Blog (WebP)
                </label>
                <label className="mt-1 flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#D85A2A] bg-[#FFF1EB] px-3 text-xs font-extrabold text-[#B84217]">
                  <UploadCloud className="h-4 w-4" />
                  <span>{uploadingBlogImg ? "Đang nén..." : blogCoverUrl ? "Đã tải ảnh bìa ✓" : "Tải ảnh bìa WebP"}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleFileInput(e, "blog")}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-extrabold uppercase text-[#52607A]">
                Meta Description (100–160 ký tự)
              </label>
              <textarea
                rows={2}
                required
                value={blogExcerpt}
                onChange={(e) => setBlogExcerpt(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#D8E2EE] bg-white p-3 text-xs text-[#16213E]"
              />
            </div>

            {/* Thanh chèn nhanh Shoppable Shortcode */}
            <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#D8E2EE] bg-white p-2.5">
              <span className="text-[11px] font-extrabold text-[#52607A]">
                Chèn thẻ mua hàng:
              </span>
              <input
                value={shortcodeSlug}
                onChange={(e) => setShortcodeSlug(e.target.value)}
                placeholder="slug-san-pham"
                className="h-8 flex-1 rounded-lg border border-[#D8E2EE] px-2.5 font-mono text-xs text-[#16213E]"
              />
              <button
                type="button"
                onClick={() =>
                  setBlogMarkdown((prev) => insertProductShortcode(prev, shortcodeSlug))
                }
                className="h-8 rounded-lg bg-[#16213E] px-3 text-[11px] font-extrabold text-white hover:bg-[#D85A2A]"
              >
                + [[product:{shortcodeSlug || "slug"}]]
              </button>
            </div>

            <div>
              <label className="block text-[11px] font-extrabold uppercase text-[#52607A]">
                Nội dung Markdown (H2/H3 tự tạo Mục lục)
              </label>
              <textarea
                rows={7}
                required
                value={blogMarkdown}
                onChange={(e) => setBlogMarkdown(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#D8E2EE] bg-white p-3 font-mono text-xs text-[#16213E]"
              />
            </div>

            <button
              type="submit"
              disabled={savingBlog}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#D85A2A] px-4 text-xs font-extrabold text-white hover:bg-[#BF481C] disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {savingBlog ? "Đang xuất bản..." : "Xuất bản bài viết SEO"}
            </button>
          </form>

          {/* Cột phải: Google SERP Preview Realtime */}
          <aside className="space-y-4 lg:col-span-5">
            <section className="rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5] p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#16213E]">
                  <Globe className="h-4 w-4 text-[#1F7A72]" />
                  Google SERP Preview
                </h2>
                <span className="rounded-full bg-[#EAF6F4] px-2.5 py-0.5 font-mono text-xs font-extrabold text-[#175F58]">
                  SEO {serp.score}/100
                </span>
              </div>

              <div className="mt-3 rounded-2xl border border-[#D8E2EE] bg-white p-4">
                <div className="text-[11px] text-[#52607A]">
                  lhumart.vn › blog › <span className="font-mono">{blogSlug}</span>
                </div>
                <div className="mt-1 text-base font-bold leading-snug text-[#1A0DAB]">
                  {blogTitle || "Tiêu đề bài viết SEO"}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#4D5156]">
                  {blogExcerpt || "Mô tả Meta Description hiển thị trên kết quả tìm kiếm Google..."}
                </p>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
                <div className="rounded-xl border border-[#D8E2EE] bg-white p-2.5">
                  <span className="text-[#52607A]">Title: </span>
                  <strong className="font-mono text-[#16213E]">{serp.titleLength}/60</strong>{" "}
                  <span className="font-bold text-[#1F7A72]">({serp.titleStatus})</span>
                </div>
                <div className="rounded-xl border border-[#D8E2EE] bg-white p-2.5">
                  <span className="text-[#52607A]">Desc: </span>
                  <strong className="font-mono text-[#16213E]">{serp.descriptionLength}/160</strong>{" "}
                  <span className="font-bold text-[#1F7A72]">({serp.descriptionStatus})</span>
                </div>
              </div>
            </section>
          </aside>
        </div>
      ) : (
        <section className="space-y-4 rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5] p-5">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => handleDrop(e, "products")}
            className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 text-center transition ${
              dragging
                ? "border-[#D85A2A] bg-[#FFF1EB]"
                : "border-[#C2D1E3] bg-white"
            }`}
          >
            <UploadCloud className="h-9 w-9 text-[#D85A2A]" />
            <p className="mt-2 text-sm font-extrabold text-[#16213E]">
              Kéo thả ảnh sản phẩm / quán vào đây để tự nén WebP + Thumbnail 420w
            </p>
            <label className="mt-3 inline-flex h-10 cursor-pointer items-center rounded-xl bg-[#16213E] px-4 text-xs font-extrabold text-white hover:bg-[#D85A2A]">
              {uploadingAsset ? "Đang nén WebP..." : "Hoặc chọn nhiều ảnh từ máy"}
              <input
                type="file"
                accept="image/*"
                multiple
                disabled={uploadingAsset}
                onChange={(e) => handleFileInput(e, "products")}
                className="hidden"
              />
            </label>
          </div>

          {uploadedAssets.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {uploadedAssets.map((a, idx) => (
                <div
                  key={`${a.url}-${idx}`}
                  className="overflow-hidden rounded-2xl border border-[#D8E2EE] bg-white p-2.5"
                >
                  <img
                    src={a.thumbnail}
                    alt={a.name}
                    className="aspect-[4/3] w-full rounded-xl object-cover"
                  />
                  <p className="mt-2 truncate text-xs font-bold text-[#16213E]">{a.name}</p>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(a.url);
                      toast.success("Đã sao chép URL ảnh WebP!");
                    }}
                    className="mt-1.5 w-full rounded-lg border border-[#D8E2EE] bg-[#FAF9F5] py-1 text-[11px] font-extrabold text-[#16213E] hover:border-[#16213E]"
                  >
                    Copy URL WebP
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
