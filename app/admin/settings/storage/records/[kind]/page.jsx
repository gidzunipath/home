"use client";

import { useParams } from "next/navigation";
import StorageRecords from "../../../../components/StorageRecords";

export default function StorageRecordsPage() {
  const { kind } = useParams();
  // The key resets search, sort and page when switching tabs.
  return <StorageRecords key={kind} kind={kind} />;
}
