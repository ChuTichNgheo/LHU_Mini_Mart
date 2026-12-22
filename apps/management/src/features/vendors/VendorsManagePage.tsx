import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import type {
  AdminVendorAccount,
  Campus,
  VendorConfirmationMode,
  VendorStatus,
  VendorType,
} from "@lhu-mini-mart/shared-types";
import {
  Check,
  CheckCheck,
  Copy,
  KeyRound,
  Lock,
  MapPin,
  MapPinOff,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Store,
  Unlock,
  UserCheck,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useAdminOps } from "../../lib/admin-ops-context";
import { IS_SANDBOX_ALLOWED, useAuth } from "../../lib/auth-context";
import {
  SANDBOX_CAMPUSES,
  SANDBOX_COMPLIANCES,
  SANDBOX_VENDORS,
} from "../../lib/sandbox-data";
import {
  formatCampusCardCode,
  isPinnedOnMap,
  toggleCampusSelection,
} from "../campus-map/map-logic";

function buildSandboxAccounts(): AdminVendorAccount[] {
  return SANDBOX_VENDORS.map((v, idx) => ({
    vendor: {
      id: v.id,
      owner_user_id: v.owner_user_id,
      name: v.name,
      short_name: v.short_name,
      vendor_type: v.vendor_type,
      campus_ids: v.campus_ids,
      confirmation_mode: v.confirmation_mode,
      vendor_status: v.vendor_status,
      total_portions_per_slot: v.total_portions_per_slot,
      current_commission_rate: v.current_commission_rate,
      map_x: v.map_x,
      map_y: v.map_y,
      is_pinned: v.is_pinned,
    },
    account: {
      user_id: v.owner_user_id,
      email:
        idx === 0
          ? "comcoa@lhu-partner.vn"
          : idx === 1
            ? "banhmichub@lhu-partner.vn"
            : idx === 2
              ? "bunchihoa@lhu-partner.vn"
              : "kholhu@lhu-minimart.id.vn",
      full_name:
        idx === 0
          ? "Cô Lan — Cơm Tấm Cô A"
          : idx === 1
            ? "Chú Bình — Bánh Mì & Xôi"
            : idx === 2
              ? "Chị Hoa — Bún Thịt Nướng"
              : "Quản trị Kho LHU",
      phone: idx === 3 ? null : `090811220${idx + 1}`,
      is_active: true,
      locked_until: null,
      created_at: "2026-09-01T07:00:00Z",
    },
    compliance: SANDBOX_COMPLIANCES[v.id] ?? null,
  }));
}

function generateLocalSandboxPassword(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789@#$%";
  let out = "Lhu@";
  for (let i = 0; i < 8; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)] ?? "7";
  }
  return out;
}

const VENDOR_STATUS_META: Record<VendorStatus, { label: string; style: string }> = {
  OPEN: {
    label: "Đang nhận đơn",
    style: "bg-[#DCFCE7] text-[#15803D] border-[#BBF7D0]",
  },
  PAUSED: {
    label: "Tạm nghỉ",
    style: "bg-[#F1F5F9] text-[#64748B] border-[#CBD5E1]",
  },
  OVERLOADED: {
    label: "Đang quá tải",
    style: "bg-[#FEF3C7] text-[#B45309] border-[#F6D599]",
  },
  CLOSED_BY_SLOT: {
    label: "Hết khung giờ",
    style: "bg-[#F1F5F9] text-[#64748B] border-[#CBD5E1]",
  },
};

const VENDOR_TYPE_LABEL: Record<VendorType, string> = {
  PARTNER: "Quán đối tác",
  LHU_INTERNAL: "Kho LHU",
  STUDENT_SHOP: "Shop Sinh viên",
};

interface IssuedCredentialModalState {
  readonly title: string;
  readonly vendorName: string;
  readonly email: string;
  readonly password: string;
  readonly note: string;
}

export function VendorsManagePage() {
  const { api, session } = useAuth();
  const { setCampuses: setGlobalCampuses } = useAdminOps();
  const isLive = Boolean(session && !session.isSandboxMode);
  const useSandboxData = Boolean(IS_SANDBOX_ALLOWED && session?.isSandboxMode);

  const [items, setItems] = useState<AdminVendorAccount[]>(() =>
    useSandboxData ? buildSandboxAccounts() : []
  );
  const [campuses, setCampuses] = useState<Campus[]>(() =>
    useSandboxData ? SANDBOX_CAMPUSES : []
  );
  const [loading, setLoading] = useState<boolean>(isLive);
  const [seedingCampuses, setSeedingCampuses] = useState(false);
  const [typeFilter, setTypeFilter] = useState<"ALL" | VendorType>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [busyVendorId, setBusyVendorId] = useState<string | null>(null);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creating, setCreating] = useState(false);
  const [formState, setFormState] = useState({
    name: "",
    short_name: "",
    vendor_type: "PARTNER" as VendorType,
    campus_ids: useSandboxData
      ? SANDBOX_CAMPUSES.filter((c) => c.status === "ACTIVE").map((c) => c.id)
      : [],
    owner_full_name: "",
    owner_email: "",
    owner_phone: "",
    initial_password: "",
    total_portions_per_slot: 50,
    commission_percent: 5,
    confirmation_mode: "SELF_MANAGED" as VendorConfirmationMode,
  });

  const [editCampusesTarget, setEditCampusesTarget] = useState<AdminVendorAccount | null>(null);
  const [editCampusIds, setEditCampusIds] = useState<string[]>([]);
  const [savingCampuses, setSavingCampuses] = useState(false);

  const [resetTarget, setResetTarget] = useState<AdminVendorAccount | null>(null);
  const [customResetPassword, setCustomResetPassword] = useState("");
  const [resetting, setResetting] = useState(false);

  const [credentialModal, setCredentialModal] = useState<IssuedCredentialModalState | null>(null);
  const [copiedCredential, setCopiedCredential] = useState(false);

  const loadData = useCallback(async () => {
    if (!isLive) {
      setItems(useSandboxData ? buildSandboxAccounts() : []);
      setCampuses(useSandboxData ? SANDBOX_CAMPUSES : []);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [accountsRes, campusesRes] = await Promise.all([
        api.listAdminVendorAccounts(),
        api.listCampuses(),
      ]);
      setItems(accountsRes);
      setCampuses(campusesRes);
      setGlobalCampuses(campusesRes);
      if (campusesRes.length > 0) {
        const activeIds = campusesRes.filter((c) => c.status === "ACTIVE").map((c) => c.id);
        const fallbackIds = activeIds.length > 0 ? activeIds : [campusesRes[0]!.id];
        setFormState((prev) => ({
          ...prev,
          campus_ids:
            prev.campus_ids.filter((id) => campusesRes.some((c) => c.id === id)).length > 0
              ? prev.campus_ids.filter((id) => campusesRes.some((c) => c.id === id))
              : fallbackIds,
        }));
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể tải danh sách tài khoản quán");
    } finally {
      setLoading(false);
    }
  }, [api, isLive, setGlobalCampuses, useSandboxData]);

  async function handleSeedDefaultCampuses() {
    if (!isLive) return;
    setSeedingCampuses(true);
    try {
      const seedRes = await api.seedDefaultCampuses();
      const campusesRes = await api.listCampuses();
      setCampuses(campusesRes);
      setGlobalCampuses(campusesRes);
      const activeIds = campusesRes.filter((c) => c.status === "ACTIVE").map((c) => c.id);
      const fallbackIds =
        activeIds.length > 0 ? activeIds : campusesRes.slice(0, 1).map((c) => c.id);
      if (fallbackIds.length > 0) {
        setFormState((prev) => ({
          ...prev,
          campus_ids: prev.campus_ids.length > 0 ? prev.campus_ids : fallbackIds,
        }));
        if (editCampusesTarget) {
          setEditCampusIds((prev) => (prev.length > 0 ? prev : fallbackIds));
        }
      }
      toast.success(
        seedRes.campuses_created > 0
          ? `Đã khởi tạo ${seedRes.campuses_created} cơ sở LHU mặc định (tổng ${seedRes.total_campuses} cơ sở).`
          : `Đã đồng bộ đủ ${seedRes.total_campuses} cơ sở LHU.`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể khởi tạo 9 cơ sở LHU mặc định.");
    } finally {
      setSeedingCampuses(false);
    }
  }

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((entry) => {
      if (typeFilter !== "ALL" && entry.vendor.vendor_type !== typeFilter) {
        return false;
      }
      if (!q) return true;
      return (
        entry.vendor.name.toLowerCase().includes(q) ||
        entry.vendor.short_name.toLowerCase().includes(q) ||
        entry.account.email.toLowerCase().includes(q) ||
        entry.account.full_name.toLowerCase().includes(q) ||
        (entry.account.phone?.includes(q) ?? false)
      );
    });
  }, [items, searchQuery, typeFilter]);

  const activeCampusIds = useMemo(
    () => campuses.filter((c) => c.status === "ACTIVE").map((c) => c.id),
    [campuses]
  );

  const stats = useMemo(() => {
    const total = items.length;
    const activeAccounts = items.filter((i) => i.account.is_active).length;
    const lockedAccounts = total - activeAccounts;
    return { total, activeAccounts, lockedAccounts };
  }, [items]);

  async function handleSaveVendorCampuses(e: FormEvent) {
    e.preventDefault();
    if (!editCampusesTarget) return;
    if (editCampusIds.length === 0) {
      toast.error("Vui lòng chọn ít nhất 1 cơ sở phục vụ cho gian hàng.");
      return;
    }
    setSavingCampuses(true);
    try {
      if (isLive) {
        const updatedVendor = await api.updateVendorCampuses(
          editCampusesTarget.vendor.id,
          editCampusIds
        );
        setItems((prev) =>
          prev.map((it) =>
            it.vendor.id === editCampusesTarget.vendor.id
              ? { ...it, vendor: updatedVendor }
              : it
          )
        );
      } else {
        setItems((prev) =>
          prev.map((it) =>
            it.vendor.id === editCampusesTarget.vendor.id
              ? { ...it, vendor: { ...it.vendor, campus_ids: [...editCampusIds] } }
              : it
          )
        );
      }
      toast.success(
        `Đã cập nhật ${editCampusIds.length} cơ sở phục vụ cho ${editCampusesTarget.vendor.short_name}.`
      );
      setEditCampusesTarget(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể cập nhật cơ sở phục vụ.");
    } finally {
      setSavingCampuses(false);
    }
  }

  async function handleProvisionSubmit(e: FormEvent) {
    e.preventDefault();
    if (!formState.name.trim() || !formState.short_name.trim()) {
      toast.error("Vui lòng nhập tên quán và tên ngắn hiển thị");
      return;
    }
    if (formState.campus_ids.length === 0) {
      toast.error("Vui lòng chọn ít nhất 1 cơ sở phục vụ");
      return;
    }
    if (!formState.owner_full_name.trim() || !formState.owner_email.trim()) {
      toast.error("Vui lòng nhập họ tên chủ quán và email đăng nhập");
      return;
    }
    if (formState.initial_password.trim() && formState.initial_password.trim().length < 8) {
      toast.error("Mật khẩu khởi tạo cần tối thiểu 8 ký tự (hoặc để trống để tự sinh)");
      return;
    }

    setCreating(true);
    try {
      if (isLive) {
        const res = await api.provisionVendorAccount({
          name: formState.name.trim(),
          short_name: formState.short_name.trim(),
          vendor_type: formState.vendor_type,
          campus_ids: formState.campus_ids,
          owner_full_name: formState.owner_full_name.trim(),
          owner_email: formState.owner_email.trim().toLowerCase(),
          owner_phone: formState.owner_phone.trim() || null,
          initial_password: formState.initial_password.trim() || null,
          total_portions_per_slot: Number(formState.total_portions_per_slot) || 50,
          current_commission_rate: Math.max(0, Math.min(0.5, formState.commission_percent / 100)),
          confirmation_mode: formState.confirmation_mode,
        });
        setItems((prev) => [
          { vendor: res.vendor, account: res.account, compliance: null },
          ...prev,
        ]);
        setShowCreateModal(false);
        setCredentialModal({
          title: "Đã tạo quán & cấp tài khoản thành công",
          vendorName: res.vendor.name,
          email: res.account.email,
          password: res.issued_password,
          note: "Mật khẩu này chỉ hiển thị 1 lần. Hãy sao chép và gửi trực tiếp cho chủ quán đăng nhập Cổng Đối tác.",
        });
      } else {
        const issuedPwd = formState.initial_password.trim() || generateLocalSandboxPassword();
        const fakeId = crypto.randomUUID();
        const fakeUserId = crypto.randomUUID();
        const created: AdminVendorAccount = {
          vendor: {
            id: fakeId,
            owner_user_id: fakeUserId,
            name: formState.name.trim(),
            short_name: formState.short_name.trim(),
            vendor_type: formState.vendor_type,
            campus_ids: [...formState.campus_ids],
            confirmation_mode: formState.confirmation_mode,
            vendor_status: "OPEN",
            total_portions_per_slot: Number(formState.total_portions_per_slot) || 50,
            current_commission_rate: Math.max(0, Math.min(0.5, formState.commission_percent / 100)),
            map_x: null,
            map_y: null,
            is_pinned: false,
          },
          account: {
            user_id: fakeUserId,
            email: formState.owner_email.trim().toLowerCase(),
            full_name: formState.owner_full_name.trim(),
            phone: formState.owner_phone.trim() || null,
            is_active: true,
            locked_until: null,
            created_at: new Date().toISOString(),
          },
          compliance: null,
        };
        setItems((prev) => [created, ...prev]);
        setShowCreateModal(false);
        setCredentialModal({
          title: "Đã tạo quán & cấp tài khoản (Chế độ thử nghiệm)",
          vendorName: created.vendor.name,
          email: created.account.email,
          password: issuedPwd,
          note: "Thông tin mẫu để kiểm tra luồng bàn giao tài khoản cho chủ quán.",
        });
      }

      setFormState((prev) => ({
        ...prev,
        name: "",
        short_name: "",
        owner_full_name: "",
        owner_email: "",
        owner_phone: "",
        initial_password: "",
      }));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể tạo tài khoản quán mới");
    } finally {
      setCreating(false);
    }
  }

  async function handleToggleAccountLock(entry: AdminVendorAccount) {
    const nextActive = !entry.account.is_active;
    setBusyVendorId(entry.vendor.id);
    try {
      if (isLive) {
        const updated = await api.updateVendorAccountStatus(entry.vendor.id, {
          is_active: nextActive,
          pause_vendor_when_locking: !nextActive,
          reason: nextActive ? "Admin mở khóa tài khoản quán" : "Admin tạm khóa tài khoản quán",
        });
        setItems((prev) => prev.map((it) => (it.vendor.id === entry.vendor.id ? updated : it)));
      } else {
        setItems((prev) =>
          prev.map((it) =>
            it.vendor.id === entry.vendor.id
              ? {
                  ...it,
                  account: { ...it.account, is_active: nextActive, locked_until: null },
                  vendor: {
                    ...it.vendor,
                    vendor_status: nextActive ? it.vendor.vendor_status : "PAUSED",
                  },
                }
              : it
          )
        );
      }
      toast.success(
        nextActive
          ? `Đã mở khóa tài khoản đăng nhập cho ${entry.vendor.short_name}.`
          : `Đã khóa tài khoản & tạm ngưng nhận đơn của ${entry.vendor.short_name}.`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể cập nhật trạng thái tài khoản");
    } finally {
      setBusyVendorId(null);
    }
  }

  async function handleResetPasswordConfirm(e: FormEvent) {
    e.preventDefault();
    if (!resetTarget) return;
    if (customResetPassword.trim() && customResetPassword.trim().length < 8) {
      toast.error("Mật khẩu mới cần tối thiểu 8 ký tự (hoặc để trống để tự sinh)");
      return;
    }
    setResetting(true);
    try {
      if (isLive) {
        const res = await api.resetVendorAccountPassword(resetTarget.vendor.id, {
          new_password: customResetPassword.trim() || undefined,
          reason: "Admin đặt lại mật khẩu cho chủ quán",
        });
        setCredentialModal({
          title: "Đã đặt lại mật khẩu tài khoản quán",
          vendorName: resetTarget.vendor.name,
          email: res.owner_email,
          password: res.issued_password,
          note: "Mật khẩu cũ đã hết hiệu lực ngay lập tức. Hãy gửi mật khẩu mới này cho chủ quán.",
        });
      } else {
        const issued = customResetPassword.trim() || generateLocalSandboxPassword();
        setCredentialModal({
          title: "Đã đặt lại mật khẩu tài khoản quán",
          vendorName: resetTarget.vendor.name,
          email: resetTarget.account.email,
          password: issued,
          note: "Hãy gửi thông tin đăng nhập mới cho chủ quán.",
        });
      }
      setResetTarget(null);
      setCustomResetPassword("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể đặt lại mật khẩu");
    } finally {
      setResetting(false);
    }
  }

  async function handleToggleHybridMode(entry: AdminVendorAccount) {
    const nextMode: VendorConfirmationMode =
      entry.vendor.confirmation_mode === "SELF_MANAGED" ? "LHU_ASSISTED" : "SELF_MANAGED";
    setBusyVendorId(entry.vendor.id);
    try {
      if (isLive) {
        const updatedVendor = await api.updateVendorConfirmationMode(entry.vendor.id, nextMode);
        setItems((prev) =>
          prev.map((it) =>
            it.vendor.id === entry.vendor.id ? { ...it, vendor: updatedVendor } : it
          )
        );
      } else {
        setItems((prev) =>
          prev.map((it) =>
            it.vendor.id === entry.vendor.id
              ? { ...it, vendor: { ...it.vendor, confirmation_mode: nextMode } }
              : it
          )
        );
      }
      toast.success(
        nextMode === "LHU_ASSISTED"
          ? `Đã chuyển ${entry.vendor.short_name} sang chế độ Admin hỗ trợ xác nhận.`
          : `Đã chuyển ${entry.vendor.short_name} sang chế độ Quán tự xác nhận đơn.`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể đổi chế độ xác nhận");
    } finally {
      setBusyVendorId(null);
    }
  }

  async function handleChangeVendorStatus(entry: AdminVendorAccount, nextStatus: VendorStatus) {
    setBusyVendorId(entry.vendor.id);
    try {
      if (isLive) {
        const updatedVendor = await api.updateVendorStatus(entry.vendor.id, nextStatus);
        setItems((prev) =>
          prev.map((it) =>
            it.vendor.id === entry.vendor.id ? { ...it, vendor: updatedVendor } : it
          )
        );
      } else {
        setItems((prev) =>
          prev.map((it) =>
            it.vendor.id === entry.vendor.id
              ? { ...it, vendor: { ...it.vendor, vendor_status: nextStatus } }
              : it
          )
        );
      }
      toast.success(`Đã cập nhật trạng thái quán ${entry.vendor.short_name}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể đổi trạng thái quán");
    } finally {
      setBusyVendorId(null);
    }
  }

  async function handleCopyCredentials() {
    if (!credentialModal) return;
    const text = [
      `LHU Mini Mart — Thông tin đăng nhập Quán Đối Tác`,
      `Quán: ${credentialModal.vendorName}`,
      `Email: ${credentialModal.email}`,
      `Mật khẩu: ${credentialModal.password}`,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCredential(true);
      toast.success("Đã sao chép thông tin tài khoản vào bộ nhớ tạm");
      window.setTimeout(() => setCopiedCredential(false), 2500);
    } catch {
      toast.info("Trình duyệt không hỗ trợ tự sao chép, vui lòng bôi đen để chép thủ công.");
    }
  }

  return (
    <div className="space-y-4">
      {/* Header & Nút cấp tài khoản Quán */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-extrabold tracking-tight text-[#111827] sm:text-xl">
            <Store className="h-5 w-5 text-[#0A4396]" />
            Quán Đối tác &amp; Kiểm soát Tài khoản
          </h1>
          <p className="mt-0.5 text-xs text-[#64748B] sm:text-sm">
            Admin cấp tài khoản đăng nhập cho từng quán, đặt lại mật khẩu, khóa/mở quyền truy cập và
            theo dõi ATTP/eKYC.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs font-bold text-[#111827] transition hover:border-[#111827] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Làm mới
          </button>
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#111827] px-4 text-xs font-extrabold text-white shadow-xs transition hover:bg-[#0A4396]"
          >
            <Plus className="h-4 w-4" />
            Cấp tài khoản Quán mới
          </button>
        </div>
      </div>

      {/* Thống kê nhanh + Tìm kiếm & Lọc */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        <div className="grid grid-cols-3 gap-2.5 lg:col-span-5">
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-3.5">
            <div className="text-[11px] font-bold text-[#64748B]">Tổng gian hàng</div>
            <div className="mt-1 font-mono text-2xl font-extrabold text-[#111827] tabular-nums">
              {stats.total}
            </div>
          </div>
          <div className="rounded-2xl border border-[#BBF7D0] bg-[#DCFCE7] p-3.5">
            <div className="text-[11px] font-bold text-[#15803D]">TK đang mở</div>
            <div className="mt-1 font-mono text-2xl font-extrabold text-[#15803D] tabular-nums">
              {stats.activeAccounts}
            </div>
          </div>
          <div className="rounded-2xl border border-[#BFDBFE] bg-[#EBF3FF] p-3.5">
            <div className="text-[11px] font-bold text-[#0A4396]">TK đang khóa</div>
            <div className="mt-1 font-mono text-2xl font-extrabold text-[#0A4396] tabular-nums">
              {stats.lockedAccounts}
            </div>
          </div>
        </div>

        <div className="flex flex-col justify-between gap-2.5 rounded-2xl border border-[#E2E8F0] bg-white p-3.5 sm:flex-row sm:items-center lg:col-span-7">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm tên quán, chủ quán, email hoặc SĐT..."
              className="h-10 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] pr-3 pl-9 text-xs font-medium text-[#111827] placeholder:text-[#94A3B8] focus:border-[#0A4396] focus:bg-white focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(["ALL", "PARTNER", "LHU_INTERNAL", "STUDENT_SHOP"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`h-9 rounded-full px-3 text-xs font-bold transition ${
                  typeFilter === t
                    ? "bg-[#0A4396] text-white"
                    : "border border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] hover:text-[#111827]"
                }`}
              >
                {t === "ALL" ? "Tất cả" : VENDOR_TYPE_LABEL[t]}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Danh sách Quán & Tài khoản */}
      {loading ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center text-sm font-semibold text-[#64748B]">
          Đang tải danh sách quán và tài khoản...
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center">
          <Store className="mx-auto h-9 w-9 text-[#94A3B8]" />
          <div className="mt-2 text-sm font-extrabold text-[#111827]">
            Chưa có quán phù hợp bộ lọc
          </div>
          <p className="mt-1 text-xs text-[#64748B]">
            Bấm &ldquo;Cấp tài khoản Quán mới&rdquo; để khởi tạo quán đối tác và bàn giao mật khẩu.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
          {filteredItems.map((entry) => {
            const { vendor, account, compliance } = entry;
            const statusMeta = VENDOR_STATUS_META[vendor.vendor_status];
            const isBusy = busyVendorId === vendor.id;
            const pinned = isPinnedOnMap(vendor);
            const servedCampuses = vendor.campus_ids
              .map((cid) => campuses.find((c) => c.id === cid))
              .filter((c): c is Campus => Boolean(c));

            return (
              <article
                key={vendor.id}
                className={`rounded-2xl border bg-white p-4 shadow-[0_1px_2px_rgba(22,33,62,0.04)] transition ${
                  account.is_active ? "border-[#E2E8F0]" : "border-red-300 bg-red-50/20"
                }`}
              >
                {/* Header quán */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-[#F5F7FA] px-2 py-0.5 text-[10px] font-extrabold text-[#64748B]">
                        {VENDOR_TYPE_LABEL[vendor.vendor_type]}
                      </span>
                      <span
                        title={
                          pinned
                            ? `Tọa độ: ${vendor.map_y?.toFixed(5)}, ${vendor.map_x?.toFixed(5)}`
                            : "Chưa gắn tọa độ trên Bản đồ LHU (vào Bản đồ LHU → Chế độ Cắm Ghim)"
                        }
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                          pinned
                            ? "bg-[#DCFCE7] text-[#15803D]"
                            : "bg-[#FEF3C7] text-[#B45309]"
                        }`}
                      >
                        {pinned ? (
                          <>
                            <MapPin className="h-3 w-3" />
                            Đã cắm ghim
                          </>
                        ) : (
                          <>
                            <MapPinOff className="h-3 w-3" />
                            Chưa cắm ghim
                          </>
                        )}
                      </span>
                    </div>
                    <h2 className="mt-1 truncate text-base font-extrabold text-[#111827]">
                      {vendor.name}
                    </h2>
                    <div className="mt-0.5 text-xs font-medium text-[#64748B]">
                      Hoa hồng{" "}
                      <strong className="font-mono text-[#111827]">
                        {Math.round(vendor.current_commission_rate * 100)}%
                      </strong>{" "}
                      · Công suất{" "}
                      <strong className="font-mono text-[#111827]">
                        {vendor.total_portions_per_slot}
                      </strong>{" "}
                      suất/đợt
                    </div>
                  </div>

                  <select
                    aria-label={`Trạng thái hoạt động của ${vendor.short_name}`}
                    value={vendor.vendor_status}
                    disabled={isBusy || !account.is_active}
                    onChange={(e) =>
                      void handleChangeVendorStatus(entry, e.target.value as VendorStatus)
                    }
                    className={`h-8 shrink-0 rounded-full border px-2.5 text-[11px] font-extrabold focus:outline-none disabled:opacity-60 ${statusMeta.style}`}
                  >
                    <option value="OPEN">Đang nhận đơn</option>
                    <option value="PAUSED">Tạm nghỉ</option>
                    <option value="OVERLOADED">Quá tải</option>
                    <option value="CLOSED_BY_SLOT">Hết khung giờ</option>
                  </select>
                </div>

                {/* Danh sách Cơ sở phục vụ (vendor_campuses) + nút sửa nhanh */}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#F1F5F9] bg-[#F8FAFC]/70 px-3 py-2">
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="mr-1 text-[11px] font-bold text-[#64748B]">Phục vụ:</span>
                    {servedCampuses.length === 0 ? (
                      <span className="text-[11px] font-semibold text-[#0A4396]">
                        Chưa chọn cơ sở
                      </span>
                    ) : (
                      servedCampuses.map((c) => (
                        <span
                          key={c.id}
                          className="rounded-md bg-white px-2 py-0.5 font-mono text-[10px] font-extrabold text-[#111827] ring-1 ring-[#E2E8F0]"
                        >
                          {formatCampusCardCode(c.short_code)}
                        </span>
                      ))
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => {
                      setEditCampusesTarget(entry);
                      setEditCampusIds([...vendor.campus_ids]);
                    }}
                    className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-[11px] font-bold text-[#111827] transition hover:border-[#0A4396] hover:text-[#0A4396]"
                  >
                    <Pencil className="h-3 w-3" />
                    Sửa cơ sở
                  </button>
                </div>

                {/* Khối Tài khoản đăng nhập do Admin kiểm soát */}
                <div className="mt-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#111827]">
                      <UserCheck className="h-3.5 w-3.5 text-[#16A34A]" />
                      <span>Tài khoản đăng nhập Quán</span>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                        account.is_active
                          ? "bg-[#DCFCE7] text-[#15803D]"
                          : "bg-red-100 text-red-800"
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          account.is_active ? "bg-[#16A34A]" : "bg-red-600"
                        }`}
                      />
                      {account.is_active ? "Đang hoạt động" : "Admin đã khóa TK"}
                    </span>
                  </div>

                  <div className="mt-2 grid grid-cols-1 gap-1 text-xs text-[#64748B] sm:grid-cols-2">
                    <div className="truncate">
                      Chủ quán: <strong className="text-[#111827]">{account.full_name}</strong>
                    </div>
                    <div className="truncate font-mono text-[11px] font-semibold text-[#111827]">
                      {account.email}
                    </div>
                    {account.phone && (
                      <div className="font-mono text-[11px]">SĐT: {account.phone}</div>
                    )}
                  </div>

                  <div className="mt-2.5 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        setResetTarget(entry);
                        setCustomResetPassword("");
                      }}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 text-xs font-bold text-[#111827] transition hover:border-[#111827] disabled:opacity-50"
                    >
                      <KeyRound className="h-3.5 w-3.5 text-[#0A4396]" />
                      Đặt lại mật khẩu
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleToggleAccountLock(entry)}
                      className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-bold transition disabled:opacity-50 ${
                        account.is_active
                          ? "border-red-200 bg-white text-red-700 hover:bg-red-50"
                          : "border-[#BBF7D0] bg-[#16A34A] text-white hover:bg-[#15803D]"
                      }`}
                    >
                      {account.is_active ? (
                        <>
                          <Lock className="h-3.5 w-3.5" />
                          Khóa tài khoản
                        </>
                      ) : (
                        <>
                          <Unlock className="h-3.5 w-3.5" />
                          Mở khóa tài khoản
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Compliance & Hybrid */}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#F1F5F9] pt-3 text-xs">
                  <div className="flex flex-wrap items-center gap-2 text-[#64748B]">
                    {compliance ? (
                      <span className="inline-flex items-center gap-1 font-bold text-[#111827]">
                        {compliance.is_eligible ? (
                          <ShieldCheck className="h-3.5 w-3.5 text-[#16A34A]" />
                        ) : (
                          <ShieldAlert className="h-3.5 w-3.5 text-[#D97706]" />
                        )}
                        ATTP: {compliance.food_safety_status}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[#94A3B8]">
                        <ShieldAlert className="h-3.5 w-3.5" />
                        Chưa cập nhật hồ sơ ATTP
                      </span>
                    )}
                    <span className="text-[#CBD5E1]">|</span>
                    <span>
                      Xác nhận:{" "}
                      <strong className="text-[#111827]">
                        {vendor.confirmation_mode === "SELF_MANAGED"
                          ? "Quán tự bấm"
                          : "Admin hỗ trợ"}
                      </strong>
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleToggleHybridMode(entry)}
                    className="rounded-lg border border-[#BFDBFE] bg-[#EBF3FF] px-2.5 py-1.5 text-[11px] font-extrabold text-[#0A4396] transition hover:border-[#0A4396] disabled:opacity-50"
                  >
                    Đổi sang{" "}
                    {vendor.confirmation_mode === "SELF_MANAGED" ? "Admin hỗ trợ" : "Quán tự bấm"}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* MODAL 1: Cấp tài khoản Quán mới (1 bước) */}
      {showCreateModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Cấp tài khoản Quán đối tác mới"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/60 p-4 backdrop-blur-[2px]"
        >
          <div className="max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xl">
            <div className="flex items-start justify-between gap-2 border-b border-[#F1F5F9] pb-3">
              <div>
                <h2 className="text-base font-extrabold text-[#111827]">
                  Tạo Quán &amp; Cấp Tài khoản Đăng nhập
                </h2>
                <p className="mt-0.5 text-xs text-[#64748B]">
                  Tạo đồng thời hồ sơ quán và tài khoản VENDOR thuộc quyền kiểm soát của Admin.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                aria-label="Đóng"
                className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F5F7FA]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleProvisionSubmit} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-[#111827]">
                    Tên quán hiển thị *
                  </label>
                  <input
                    required
                    value={formState.name}
                    onChange={(e) => setFormState((s) => ({ ...s, name: e.target.value }))}
                    placeholder="VD: Cơm Tấm Cô Ba — Cổng Cơ sở 3"
                    className="mt-1 h-10 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-sm text-[#111827] focus:border-[#0A4396] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#111827]">
                    Tên ngắn (hiện trên tem/bản đồ) *
                  </label>
                  <input
                    required
                    value={formState.short_name}
                    onChange={(e) => setFormState((s) => ({ ...s, short_name: e.target.value }))}
                    placeholder="VD: Cơm Cô Ba"
                    className="mt-1 h-10 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-sm text-[#111827] focus:border-[#0A4396] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#111827]">
                    Loại gian hàng *
                  </label>
                  <select
                    value={formState.vendor_type}
                    onChange={(e) => {
                      const nextType = e.target.value as VendorType;
                      setFormState((s) => ({
                        ...s,
                        vendor_type: nextType,
                        commission_percent:
                          nextType === "LHU_INTERNAL"
                            ? 0
                            : s.commission_percent === 0
                              ? 5
                              : s.commission_percent,
                      }));
                    }}
                    className="mt-1 h-10 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-sm text-[#111827] focus:border-[#0A4396] focus:bg-white focus:outline-none"
                  >
                    <option value="PARTNER">Quán đối tác quanh LHU (5%)</option>
                    <option value="LHU_INTERNAL">Kho bán lẻ LHU (0%)</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="block text-xs font-bold text-[#111827]">
                      Cơ sở phục vụ * · Đã chọn {formState.campus_ids.length}
                    </label>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={activeCampusIds.length === 0}
                        onClick={() =>
                          setFormState((s) => ({ ...s, campus_ids: [...activeCampusIds] }))
                        }
                        className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#BBF7D0] bg-[#DCFCE7] px-2.5 text-[11px] font-extrabold text-[#15803D] transition hover:bg-[#16A34A] hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <CheckCheck className="h-3 w-3" />
                        Tất cả cơ sở đang mở
                      </button>
                      <button
                        type="button"
                        disabled={formState.campus_ids.length === 0}
                        onClick={() => setFormState((s) => ({ ...s, campus_ids: [] }))}
                        className="h-7 rounded-lg border border-[#E2E8F0] bg-white px-2 text-[11px] font-bold text-[#64748B] hover:text-[#111827] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Xóa chọn
                      </button>
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                    {campuses.length === 0 ? (
                      <div className="flex w-full flex-col items-start justify-between gap-2 py-1 sm:flex-row sm:items-center">
                        <p className="text-xs font-medium text-[#64748B]">
                          Chưa có cơ sở LHU nào trên hệ thống. Bấm nút bên cạnh để khởi tạo đủ 9 cơ
                          sở mặc định (CS 1–6, Dược, KTX, GDTC).
                        </p>
                        {isLive && (
                          <button
                            type="button"
                            disabled={seedingCampuses}
                            onClick={() => void handleSeedDefaultCampuses()}
                            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-[#0A4396] px-3 text-xs font-extrabold text-white transition hover:bg-[#08357A] disabled:opacity-60"
                          >
                            <MapPin className="h-3.5 w-3.5" />
                            {seedingCampuses ? "Đang khởi tạo..." : "Khởi tạo 9 cơ sở LHU"}
                          </button>
                        )}
                      </div>
                    ) : (
                      campuses.map((c) => {
                        const checked = formState.campus_ids.includes(c.id);
                        return (
                          <button
                            key={c.id}
                            type="button"
                            aria-pressed={checked}
                            onClick={() =>
                              setFormState((s) => ({
                                ...s,
                                campus_ids: toggleCampusSelection(s.campus_ids, c.id),
                              }))
                            }
                            className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-xs font-extrabold transition ${
                              checked
                                ? "border-[#0A4396] bg-[#0A4396] text-white"
                                : "border-[#E2E8F0] bg-white text-[#111827] hover:border-[#0A4396]"
                            }`}
                          >
                            <span
                              className={`h-2 w-2 rounded-full ${
                                c.status === "ACTIVE"
                                  ? "bg-[#16A34A]"
                                  : c.status === "COMING_SOON"
                                    ? "bg-[#D97706]"
                                    : "bg-[#94A3B8]"
                              }`}
                            />
                            <span>{formatCampusCardCode(c.short_code)}</span>
                            {checked && <Check className="h-3 w-3 text-[#93C5FD]" />}
                          </button>
                        );
                      })
                    )}
                  </div>
                  <div className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-[#B45309]">
                    <MapPinOff className="h-3.5 w-3.5" />
                    Trạng thái bản đồ: <strong>Chưa cắm ghim</strong> — sau khi tạo, gắn vị trí tại
                    Bản đồ LHU → Chế độ Cắm Ghim.
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#111827]">
                    Công suất suất/đợt
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={5000}
                    value={formState.total_portions_per_slot}
                    onChange={(e) =>
                      setFormState((s) => ({
                        ...s,
                        total_portions_per_slot: Number(e.target.value),
                      }))
                    }
                    className="mt-1 h-10 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 font-mono text-sm text-[#111827] focus:border-[#0A4396] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#111827]">
                    Hoa hồng (%) — chuẩn quán là 5%
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    step={0.5}
                    value={formState.commission_percent}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, commission_percent: Number(e.target.value) }))
                    }
                    className="mt-1 h-10 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 font-mono text-sm text-[#111827] focus:border-[#0A4396] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                <div className="mb-2.5 text-xs font-extrabold uppercase tracking-wide text-[#0A4396]">
                  Tài khoản đăng nhập cấp cho Chủ quán
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-bold text-[#111827]">
                      Họ tên chủ quán *
                    </label>
                    <input
                      required
                      value={formState.owner_full_name}
                      onChange={(e) =>
                        setFormState((s) => ({ ...s, owner_full_name: e.target.value }))
                      }
                      placeholder="VD: Nguyễn Thị Ba"
                      className="mt-1 h-10 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-sm text-[#111827] focus:border-[#0A4396] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#111827]">
                      Số điện thoại (tùy chọn)
                    </label>
                    <input
                      value={formState.owner_phone}
                      onChange={(e) => setFormState((s) => ({ ...s, owner_phone: e.target.value }))}
                      placeholder="090xxxxxxx"
                      className="mt-1 h-10 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 font-mono text-sm text-[#111827] focus:border-[#0A4396] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#111827]">
                      Email đăng nhập *
                    </label>
                    <input
                      type="email"
                      required
                      value={formState.owner_email}
                      onChange={(e) => setFormState((s) => ({ ...s, owner_email: e.target.value }))}
                      placeholder="comcoba@lhu-partner.vn"
                      className="mt-1 h-10 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 font-mono text-sm text-[#111827] focus:border-[#0A4396] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#111827]">
                      Mật khẩu khởi tạo (để trống = tự sinh)
                    </label>
                    <input
                      type="text"
                      value={formState.initial_password}
                      onChange={(e) =>
                        setFormState((s) => ({ ...s, initial_password: e.target.value }))
                      }
                      placeholder="Tự sinh mật khẩu mạnh 12 ký tự"
                      className="mt-1 h-10 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 font-mono text-sm text-[#111827] focus:border-[#0A4396] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="h-10 rounded-xl border border-[#E2E8F0] bg-white px-4 text-xs font-bold text-[#64748B] hover:text-[#111827]"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="h-10 rounded-xl bg-[#111827] px-5 text-xs font-extrabold text-white transition hover:bg-[#0A4396] disabled:opacity-60"
                >
                  {creating ? "Đang khởi tạo..." : "Tạo quán & Cấp tài khoản"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 1.5: Sửa danh sách Cơ sở phục vụ của Quán / Kho */}
      {editCampusesTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Sửa cơ sở phục vụ của gian hàng"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/60 p-4 backdrop-blur-[2px]"
          onClick={() => setEditCampusesTarget(null)}
        >
          <form
            onSubmit={(e) => void handleSaveVendorCampuses(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xl"
          >
            <div className="flex items-start justify-between gap-2 border-b border-[#F1F5F9] pb-3">
              <div>
                <h2 className="text-base font-extrabold text-[#111827]">
                  Cơ sở phục vụ — {editCampusesTarget.vendor.short_name}
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                  <span>{VENDOR_TYPE_LABEL[editCampusesTarget.vendor.vendor_type]}</span>
                  <span>·</span>
                  {isPinnedOnMap(editCampusesTarget.vendor) ? (
                    <span className="inline-flex items-center gap-1 font-bold text-[#15803D]">
                      <MapPin className="h-3.5 w-3.5" />
                      Đã cắm ghim ({editCampusesTarget.vendor.map_y?.toFixed(4)},{" "}
                      {editCampusesTarget.vendor.map_x?.toFixed(4)})
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 font-bold text-[#B45309]">
                      <MapPinOff className="h-3.5 w-3.5" />
                      Chưa cắm ghim trên bản đồ
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditCampusesTarget(null)}
                aria-label="Đóng"
                className="rounded-lg p-1 text-[#64748B] hover:bg-[#F5F7FA]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#111827]">
                  Chọn các cơ sở phục vụ ({editCampusIds.length}/{campuses.length})
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={activeCampusIds.length === 0}
                    onClick={() => setEditCampusIds([...activeCampusIds])}
                    className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#BBF7D0] bg-[#DCFCE7] px-2.5 text-[11px] font-extrabold text-[#15803D] transition hover:bg-[#16A34A] hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <CheckCheck className="h-3 w-3" />
                    Tất cả cơ sở đang mở
                  </button>
                  <button
                    type="button"
                    disabled={editCampusIds.length === 0}
                    onClick={() => setEditCampusIds([])}
                    className="h-7 rounded-lg border border-[#E2E8F0] bg-white px-2 text-[11px] font-bold text-[#64748B] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Xóa chọn
                  </button>
                </div>
              </div>

              {campuses.length === 0 ? (
                <div className="mt-2.5 flex flex-col items-start justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 sm:flex-row sm:items-center">
                  <p className="text-xs font-medium text-[#64748B]">
                    Chưa có cơ sở LHU nào trên hệ thống. Khởi tạo 9 cơ sở mặc định để gán cho gian
                    hàng.
                  </p>
                  {isLive && (
                    <button
                      type="button"
                      disabled={seedingCampuses}
                      onClick={() => void handleSeedDefaultCampuses()}
                      className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-[#0A4396] px-3 text-xs font-extrabold text-white transition hover:bg-[#08357A] disabled:opacity-60"
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      {seedingCampuses ? "Đang khởi tạo..." : "Khởi tạo 9 cơ sở LHU"}
                    </button>
                  )}
                </div>
              ) : (
                <div className="mt-2.5 grid grid-cols-3 gap-2">
                  {campuses.map((c) => {
                    const checked = editCampusIds.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        aria-pressed={checked}
                        onClick={() =>
                          setEditCampusIds((prev) => toggleCampusSelection(prev, c.id))
                        }
                        className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-extrabold transition ${
                          checked
                            ? "border-[#0A4396] bg-[#0A4396] text-white"
                            : "border-[#E2E8F0] bg-[#F8FAFC] text-[#111827] hover:border-[#0A4396]"
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            className={`h-2 w-2 rounded-full ${
                              c.status === "ACTIVE"
                                ? "bg-[#16A34A]"
                                : c.status === "COMING_SOON"
                                  ? "bg-[#D97706]"
                                  : "bg-[#94A3B8]"
                            }`}
                          />
                          {formatCampusCardCode(c.short_code)}
                        </span>
                        {checked && <Check className="h-3.5 w-3.5 text-[#93C5FD]" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditCampusesTarget(null)}
                className="h-10 rounded-xl border border-[#E2E8F0] bg-white px-4 text-xs font-bold text-[#64748B]"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={savingCampuses || editCampusIds.length === 0}
                className="h-10 rounded-xl bg-[#0A4396] px-5 text-xs font-extrabold text-white transition hover:bg-[#08357A] disabled:opacity-50"
              >
                {savingCampuses ? "Đang lưu..." : "Lưu cơ sở phục vụ"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 2: Đặt lại mật khẩu */}
      {resetTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Đặt lại mật khẩu tài khoản quán"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/60 p-4 backdrop-blur-[2px]"
        >
          <form
            onSubmit={handleResetPasswordConfirm}
            className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-extrabold text-[#111827]">
                  Đặt lại mật khẩu cho {resetTarget.vendor.short_name}
                </h2>
                <p className="mt-0.5 font-mono text-xs text-[#64748B]">
                  {resetTarget.account.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="rounded-lg p-1 text-[#64748B] hover:bg-[#F5F7FA]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4">
              <label className="block text-xs font-bold text-[#111827]">
                Mật khẩu mới (để trống hệ thống sẽ tự sinh mật khẩu mạnh)
              </label>
              <input
                type="text"
                value={customResetPassword}
                onChange={(e) => setCustomResetPassword(e.target.value)}
                placeholder="VD: LhuPartner@2026"
                className="mt-1.5 h-10 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 font-mono text-sm text-[#111827] focus:border-[#0A4396] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="h-10 rounded-xl border border-[#E2E8F0] bg-white px-4 text-xs font-bold text-[#64748B]"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={resetting}
                className="h-10 rounded-xl bg-[#0A4396] px-4 text-xs font-extrabold text-white transition hover:bg-[#08357A] disabled:opacity-60"
              >
                {resetting ? "Đang cấp lại..." : "Xác nhận đặt lại"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 3: Bàn giao thông tin đăng nhập (hiển thị 1 lần) */}
      {credentialModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Thông tin bàn giao tài khoản quán"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/60 p-4 backdrop-blur-[2px]"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xl">
            <div className="flex items-center gap-2 text-[#16A34A]">
              <ShieldCheck className="h-5 w-5" />
              <h2 className="text-base font-extrabold text-[#111827]">{credentialModal.title}</h2>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#64748B]">{credentialModal.note}</p>

            <div className="mt-4 space-y-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-[#64748B]">Quán:</span>
                <strong className="text-right text-[#111827]">{credentialModal.vendorName}</strong>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#64748B]">Email đăng nhập:</span>
                <strong className="font-mono text-[#111827]">{credentialModal.email}</strong>
              </div>
              <div className="flex justify-between gap-2 border-t border-[#F1F5F9] pt-2">
                <span className="text-[#64748B]">Mật khẩu:</span>
                <strong className="rounded bg-[#EBF3FF] px-2 py-0.5 font-mono text-sm text-[#0A4396] select-all">
                  {credentialModal.password}
                </strong>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => void handleCopyCredentials()}
                className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#111827] px-4 text-xs font-extrabold text-white transition hover:bg-[#0A4396]"
              >
                {copiedCredential ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copiedCredential ? "Đã sao chép!" : "Sao chép gửi Zalo"}
              </button>
              <button
                type="button"
                onClick={() => setCredentialModal(null)}
                className="h-10 rounded-xl border border-[#E2E8F0] bg-white px-4 text-xs font-bold text-[#64748B]"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
