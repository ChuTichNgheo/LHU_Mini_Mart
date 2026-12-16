export type MascotMood = "happy" | "hungry" | "delivery" | "empty" | "exam";

interface LhuMascotProps {
  mood?: MascotMood;
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
  decorative?: boolean;
}

const SIZE_MAP: Record<NonNullable<LhuMascotProps["size"]>, string> = {
  xs: "h-10 w-10",
  sm: "h-14 w-14",
  md: "h-20 w-20",
  lg: "h-28 w-28",
};

/**
 * Linh vật độc quyền LHU Mini Mart — Mèo Sinh Viên LHU đội mũ cam #FF5A1F
 * ôm hộp cơm nóng & cây bút phòng thi.
 * Thiết kế SVG vector thuần, hoạt ảnh GPU 60fps (< 6KB), dùng đồng bộ Online & Tem giấy O2O.
 */
export function LhuMascot({
  mood = "happy",
  size = "md",
  className = "",
  decorative = true,
}: LhuMascotProps) {
  const showSteam = mood === "happy" || mood === "hungry" || mood === "delivery";
  const showPen = mood === "exam" || mood === "happy";

  return (
    <svg
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden={decorative ? "true" : undefined}
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : "Linh vật LHU Mini Mart"}
      className={`mascot-float select-none ${SIZE_MAP[size]} ${className}`}
    >
      {/* Đổ bóng mềm dưới chân */}
      <ellipse cx="60" cy="111" rx="30" ry="5.5" fill="#141413" fillOpacity="0.14" />

      {/* Hơi cơm nóng bay lên */}
      {showSteam && (
        <g stroke="#FF8A5B" strokeWidth="2.4" strokeLinecap="round" opacity="0.85">
          <path d="M46 66C44 61 48 58 46 54" />
          <path d="M56 64C54 59 58 56 56 52" />
        </g>
      )}

      {/* Thân mèo ấm Warm Cream */}
      <rect
        x="28"
        y="52"
        width="64"
        height="52"
        rx="28"
        fill="#FFF5E8"
        stroke="#141413"
        strokeWidth="3"
      />

      {/* Tai trái & phải (wiggle nhẹ) */}
      <g className="mascot-ear">
        <path
          d="M32 50L26 24L48 36Z"
          fill="#FFF5E8"
          stroke="#141413"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <path d="M33 44L30 30L42 37Z" fill="#FFD1BE" />
        <path
          d="M88 50L94 24L72 36Z"
          fill="#FFF5E8"
          stroke="#141413"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <path d="M87 44L90 30L78 37Z" fill="#FFD1BE" />
      </g>

      {/* Đầu tròn */}
      <circle
        cx="60"
        cy="54"
        r="30"
        fill="#FFF5E8"
        stroke="#141413"
        strokeWidth="3"
      />

      {/* Mũ lưỡi trai cam Tangerine LHU */}
      <path
        d="M32 41C34 25 46 18 60 18C74 18 86 25 88 41H32Z"
        fill="#FF5A1F"
        stroke="#141413"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      {/* Vành mũ */}
      <path
        d="M27 41H96C98 41 99 44 96 45.5C84 48 40 48 27 45.5C24.5 44 25 41 27 41Z"
        fill="#D9410B"
        stroke="#141413"
        strokeWidth="2.8"
        strokeLinejoin="round"
      />
      {/* Huy hiệu LHU trên mũ */}
      <rect x="52" y="25" width="16" height="10" rx="4" fill="#FAF9F6" stroke="#141413" strokeWidth="2" />
      <circle cx="60" cy="30" r="2.2" fill="#FF5A1F" />

      {/* Má hồng */}
      <ellipse cx="42" cy="60" rx="4.5" ry="2.6" fill="#FF9E7D" opacity="0.7" />
      <ellipse cx="78" cy="60" rx="4.5" ry="2.6" fill="#FF9E7D" opacity="0.7" />

      {/* Mắt biểu cảm theo mood */}
      <g className="mascot-eye">
        {mood === "empty" ? (
          <>
            <path d="M44 54L50 56L44 58" stroke="#141413" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M76 54L70 56L76 58" stroke="#141413" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          </>
        ) : (
          <>
            <circle cx="48" cy="54" r="3.4" fill="#141413" />
            <circle cx="49.2" cy="52.8" r="1.1" fill="#FFFFFF" />
            <circle cx="72" cy="54" r="3.4" fill="#141413" />
            <circle cx="73.2" cy="52.8" r="1.1" fill="#FFFFFF" />
          </>
        )}
      </g>

      {/* Mũi & Miệng */}
      <path
        d={
          mood === "empty"
            ? "M56 62C58 60.5 62 60.5 64 62"
            : mood === "hungry"
              ? "M55 60C57 65 63 65 65 60Z"
              : "M55 60C57 63 60 63 60 60C60 63 63 63 65 60"
        }
        fill={mood === "hungry" ? "#FF5A1F" : "none"}
        stroke="#141413"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Hộp cơm nóng ôm trước bụng */}
      <rect
        x="38"
        y="74"
        width="40"
        height="24"
        rx="7"
        fill="#FFFFFF"
        stroke="#141413"
        strokeWidth="2.8"
      />
      <path d="M38 82H78" stroke="#141413" strokeWidth="2.4" />
      <rect x="44" y="86" width="14" height="6" rx="3" fill="#FF5A1F" />
      <circle cx="68" cy="89" r="3.2" fill="#FBBF24" />

      {/* Cây bút bi phòng thi bên tay phải */}
      {showPen && (
        <g transform="rotate(18 88 82)">
          <rect
            x="84"
            y="62"
            width="8"
            height="32"
            rx="3.5"
            fill="#2563EB"
            stroke="#141413"
            strokeWidth="2.4"
          />
          <path d="M84 90L88 99L92 90Z" fill="#FAF9F6" stroke="#141413" strokeWidth="2" strokeLinejoin="round" />
          <rect x="85.5" y="66" width="5" height="6" rx="1.5" fill="#93C5FD" />
        </g>
      )}

      {/* Hai bàn tay ôm hộp cơm */}
      <circle cx="40" cy="84" r="5.5" fill="#FFF5E8" stroke="#141413" strokeWidth="2.6" />
      <circle cx="77" cy="84" r="5.5" fill="#FFF5E8" stroke="#141413" strokeWidth="2.6" />
    </svg>
  );
}
