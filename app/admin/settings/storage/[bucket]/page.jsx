"use client";

import { Suspense } from "react";
import { useParams, useSearchParams } from "next/navigation";
import BucketFiles from "../../../components/BucketFiles";

function BucketFilesContent() {
  const { bucket } = useParams();
  const source = useSearchParams().get("source") === "r2" ? "r2" : "supabase";
  return <BucketFiles bucket={decodeURIComponent(bucket)} source={source} />;
}

export default function BucketFilesPage() {
  return (
    <Suspense fallback={null}>
      <BucketFilesContent />
    </Suspense>
  );
}
