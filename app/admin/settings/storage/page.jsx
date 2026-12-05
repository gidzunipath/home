"use client";

import { Suspense } from "react";
import StorageUsage from "../../components/StorageUsage";

export default function StorageUsagePage() {
  return (
    <Suspense fallback={null}>
      <StorageUsage />
    </Suspense>
  );
}
