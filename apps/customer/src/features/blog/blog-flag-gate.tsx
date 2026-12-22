"use client";

import type { ReactNode } from "react";
import {
  FeatureUnavailableNotice,
  useFeatureFlags,
} from "@/features/config/feature-flags-context";

export function BlogFlagGate({ children }: { children: ReactNode }) {
  const { flags } = useFeatureFlags();
  if (!flags.enable_blog_cms) {
    return (
      <FeatureUnavailableNotice
        title="Cẩm nang LHU tạm thời đóng"
        description="Chuyên mục bài viết và cẩm nang hiện đang tạm ẩn. Bạn có thể quay về trang chính để đặt đồ ăn và đồ học tập."
      />
    );
  }
  return <>{children}</>;
}

export function StudentShopFlagGate({
  isStudentShop,
  children,
}: {
  isStudentShop: boolean;
  children: ReactNode;
}) {
  const { flags } = useFeatureFlags();
  if (isStudentShop && !flags.enable_student_shop) {
    return (
      <FeatureUnavailableNotice
        title="Góc Shop Sinh viên tạm thời đóng"
        description="Gian hàng sinh viên hiện đang tạm ẩn. Mời bạn xem thực đơn quán đối tác và Kho LHU trên trang chủ."
      />
    );
  }
  return <>{children}</>;
}
