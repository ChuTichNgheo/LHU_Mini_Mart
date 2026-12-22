"use client";

import { ApiClientError } from "@lhu-mini-mart/api-client";
import { ContactMessageRequestSchema } from "@lhu-mini-mart/shared-types";
import { CheckCircle2, Send, ShieldAlert } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { useApiClient } from "@/components/api-provider";
import { useAuth } from "@/features/auth/auth-context";

const SUBJECT_PRESETS = [
  "Hỗ trợ đơn hàng",
  "Góp ý dịch vụ",
  "Đăng ký quán đối tác",
  "Khác",
] as const;

export function ContactForm() {
  const api = useApiClient();
  const { user } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [subject, setSubject] = useState<string>(SUBJECT_PRESETS[0]);
  const [message, setMessage] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [humanCheck, setHumanCheck] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sentId, setSentId] = useState<string | null>(null);

  const challenge = useMemo(() => ({ a: 3, b: 4, answer: "7" }), []);

  useEffect(() => {
    if (!user) return;
    setName((prev) => prev || user.full_name);
    setEmail((prev) => prev || user.email);
    setPhone((prev) => prev || user.phone || "");
  }, [user]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSentId(null);

    if (honeypot.trim() !== "") {
      setErrorMsg("Yêu cầu không hợp lệ.");
      return;
    }

    if (humanCheck.trim() !== challenge.answer) {
      setErrorMsg("Vui lòng nhập đúng kết quả phép tính chống spam (3 + 4 = 7).");
      return;
    }

    const captchaToken = `human-verified-${Date.now()}`;
    const parsed = ContactMessageRequestSchema.safeParse({
      sender_name: name,
      sender_email: email,
      sender_phone: phone.trim() || undefined,
      subject,
      message,
      captcha_token: captchaToken,
    });

    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? "Thông tin liên hệ chưa hợp lệ.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.submitContact(parsed.data);
      setSentId(res.id);
      toast.success("Đã gửi tin nhắn liên hệ thành công!");
      setMessage("");
      setHumanCheck("");
      setSubject(SUBJECT_PRESETS[0]);
      if (!user) {
        setName("");
        setEmail("");
        setPhone("");
      }
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError
          ? err.message
          : "Không thể gửi liên hệ lúc này. Vui lòng thử lại."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 rounded-2xl border border-[#E5E7EB] bg-white p-5 sm:p-6"
      noValidate
    >
      <div>
        <h2 className="text-lg font-bold tracking-tight text-[#111827]">
          Gửi yêu cầu hỗ trợ &amp; Góp ý
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-[#64748B] sm:text-sm">
          Chọn nhanh chủ đề bên dưới — đội ngũ vận hành LHU Mini Mart sẽ phản hồi qua Email hoặc
          Zalo trong giờ hoạt động.
        </p>
      </div>

      <div className="hidden" aria-hidden="true">
        <label htmlFor="contact-website">Website</label>
        <input
          id="contact-website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={honeypot}
          onChange={(e) => setHoneypot(e.target.value)}
        />
      </div>

      {sentId && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm font-medium text-emerald-800"
        >
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
          <span>
            Đã gửi liên hệ thành công (Mã phiếu #{sentId.slice(0, 8).toUpperCase()}). Cảm ơn bạn đã
            kết nối với LHU Mini Mart!
          </span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm font-medium text-rose-700"
        >
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Quick-select subject pills */}
      <div>
        <span className="block text-xs font-semibold text-[#64748B]">Chọn nhanh chủ đề *</span>
        <div className="mt-2 flex flex-wrap gap-2">
          {SUBJECT_PRESETS.map((preset) => {
            const active = subject === preset;
            return (
              <button
                key={preset}
                type="button"
                onClick={() => setSubject(preset)}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "border-[#0A4396] bg-[#0A4396] text-white"
                    : "border-[#E5E7EB] bg-[#F5F7FA] text-[#111827] hover:border-[#0A4396] hover:text-[#0A4396]"
                }`}
              >
                {preset}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="c-name" className="block text-xs font-semibold text-[#64748B]">
            Họ tên *
          </label>
          <input
            id="c-name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nguyễn Văn A"
            className="mt-1 w-full rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] px-3.5 py-2.5 text-sm text-[#111827] focus:border-[#0A4396] focus:bg-white focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="c-email" className="block text-xs font-semibold text-[#64748B]">
            Email *
          </label>
          <input
            id="c-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="sinhvien@gmail.com hoặc @lhu.edu.vn"
            className="mt-1 w-full rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] px-3.5 py-2.5 text-sm text-[#111827] focus:border-[#0A4396] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="c-phone" className="block text-xs font-semibold text-[#64748B]">
            Số điện thoại (tùy chọn)
          </label>
          <input
            id="c-phone"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="0901234567"
            className="mt-1 w-full rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] px-3.5 py-2.5 text-sm text-[#111827] focus:border-[#0A4396] focus:bg-white focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="c-subject" className="block text-xs font-semibold text-[#64748B]">
            Tiêu đề chi tiết *
          </label>
          <input
            id="c-subject"
            type="text"
            required
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Hỗ trợ đơn hàng / Đăng ký quán"
            className="mt-1 w-full rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] px-3.5 py-2.5 text-sm text-[#111827] focus:border-[#0A4396] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      <div>
        <label htmlFor="c-message" className="block text-xs font-semibold text-[#64748B]">
          Nội dung *
        </label>
        <textarea
          id="c-message"
          rows={4}
          required
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Nhập mã đơn hàng hoặc nội dung cần hỗ trợ..."
          className="mt-1 w-full rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] px-3.5 py-2.5 text-sm text-[#111827] focus:border-[#0A4396] focus:bg-white focus:outline-none"
        />
      </div>

      <div>
        <label htmlFor="c-captcha" className="block text-xs font-semibold text-[#64748B]">
          Xác minh chống spam: {challenge.a} + {challenge.b} = ? *
        </label>
        <input
          id="c-captcha"
          type="text"
          inputMode="numeric"
          required
          value={humanCheck}
          onChange={(e) => setHumanCheck(e.target.value)}
          placeholder="Nhập số 7"
          className="mt-1 h-11 w-40 rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] px-3.5 text-sm text-[#111827] focus:border-[#0A4396] focus:bg-white focus:outline-none"
        />
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="touch-target flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0A4396] px-6 text-sm font-semibold text-white transition hover:bg-[#08357A] disabled:opacity-60 sm:w-auto"
      >
        <Send className="h-4 w-4" aria-hidden="true" />
        {submitting ? "Đang gửi..." : "Gửi liên hệ"}
      </button>
    </form>
  );
}
