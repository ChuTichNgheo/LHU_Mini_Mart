"use client";

import { ApiClientError } from "@lhu-mini-mart/api-client";
import { ContactMessageRequestSchema } from "@lhu-mini-mart/shared-types";
import { CheckCircle2, Send, ShieldAlert } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { useApiClient } from "@/components/api-provider";

export function ContactForm() {
  const api = useApiClient();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [humanCheck, setHumanCheck] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sentId, setSentId] = useState<string | null>(null);

  const challenge = useMemo(() => ({ a: 3, b: 4, answer: "7" }), []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSentId(null);

    if (honeypot.trim() !== "") {
      setErrorMsg("Yêu cầu không hợp lệ.");
      return;
    }

    if (humanCheck.trim() !== challenge.answer) {
      setErrorMsg("Vui lòng nhập đúng kết quả phép tính chống spam.");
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
      setName("");
      setEmail("");
      setPhone("");
      setSubject("");
      setMessage("");
      setHumanCheck("");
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
      className="space-y-4 rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)] sm:p-6"
      noValidate
    >
      <div>
        <h1 className="text-xl font-extrabold tracking-tight text-[#1C1E21]">
          Liên hệ LHU Mini Mart
        </h1>
        <p className="mt-1 text-xs leading-relaxed text-[#5F6266] sm:text-sm">
          Góp ý dịch vụ, đăng ký quán đối tác hoặc hỗ trợ đơn hàng quanh 9 cơ sở LHU.
        </p>
      </div>

      {/* Honeypot ẩn chống bot spam */}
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
        <div className="flex items-start gap-2 rounded-xl border border-[#FFE0D1] bg-[#FFF4EE] p-3.5 text-sm font-semibold text-[#1C1E21]">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#FF5A1F]" aria-hidden="true" />
          <span>Đã gửi liên hệ thành công (Mã #{sentId.slice(0, 8)}). Chúng tôi sẽ phản hồi sớm!</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-300 bg-red-50 p-3.5 text-sm font-semibold text-red-900"
        >
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-700" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="c-name" className="block text-xs font-bold text-slate-800">
            Họ tên *
          </label>
          <input
            id="c-name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nguyễn Văn A"
            className="mt-1 w-full rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] px-3.5 py-2.5 text-sm text-[#1C1E21] focus:border-[#FF5A1F] focus:bg-white focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="c-email" className="block text-xs font-bold text-slate-800">
            Email *
          </label>
          <input
            id="c-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="sinhvien@lhu.edu.vn"
            className="mt-1 w-full rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] px-3.5 py-2.5 text-sm text-[#1C1E21] focus:border-[#FF5A1F] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="c-phone" className="block text-xs font-bold text-slate-800">
            Số điện thoại (tùy chọn)
          </label>
          <input
            id="c-phone"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="0901234567"
            className="mt-1 w-full rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] px-3.5 py-2.5 text-sm text-[#1C1E21] focus:border-[#FF5A1F] focus:bg-white focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="c-subject" className="block text-xs font-bold text-slate-800">
            Chủ đề *
          </label>
          <input
            id="c-subject"
            type="text"
            required
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Hỗ trợ đơn hàng / Đăng ký quán"
            className="mt-1 w-full rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] px-3.5 py-2.5 text-sm text-[#1C1E21] focus:border-[#FF5A1F] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      <div>
        <label htmlFor="c-message" className="block text-xs font-bold text-slate-800">
          Nội dung *
        </label>
        <textarea
          id="c-message"
          rows={4}
          required
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Nhập nội dung cần hỗ trợ..."
          className="mt-1 w-full rounded-xl border border-[#E6E2D8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm text-[#141413] focus:border-[#FF5A1F] focus:bg-white focus:outline-none"
        />
      </div>

      <div>
        <label htmlFor="c-captcha" className="block text-xs font-bold text-slate-800">
          Xác minh chống spam: {challenge.a} + {challenge.b} = ? *
        </label>
        <input
          id="c-captcha"
          type="text"
          inputMode="numeric"
          required
          value={humanCheck}
          onChange={(e) => setHumanCheck(e.target.value)}
          placeholder="Nhập kết quả"
          className="mt-1 h-11 w-40 rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] px-3.5 text-sm text-[#1C1E21] focus:border-[#FF5A1F] focus:bg-white focus:outline-none"
        />
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="touch-target flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#FF5A1F] px-5 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#E04810] disabled:opacity-60 sm:w-auto"
      >
        <Send className="h-4 w-4" aria-hidden="true" />
        {submitting ? "Đang gửi..." : "Gửi liên hệ"}
      </button>
    </form>
  );
}
