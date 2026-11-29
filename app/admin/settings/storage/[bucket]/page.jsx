"use client";

import { useParams } from "next/navigation";
import BucketFiles from "../../../components/BucketFiles";

export default function BucketFilesPage() {
  const { bucket } = useParams();
  return <BucketFiles bucket={decodeURIComponent(bucket)} />;
}
