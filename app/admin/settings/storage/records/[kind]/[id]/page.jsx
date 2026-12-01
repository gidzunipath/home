"use client";

import { useParams } from "next/navigation";
import StorageRecordFiles from "../../../../../components/StorageRecordFiles";

export default function StorageRecordFilesPage() {
  const { kind, id } = useParams();
  return <StorageRecordFiles kind={kind} id={id} />;
}
