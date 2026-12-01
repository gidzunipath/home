// Shown in place of a view or download button once a file has been deleted.
export default function DeletedFileNotice() {
  return (
    <span className="inline-flex items-center rounded-full bg-red-100 px-3 py-1.5 text-xs font-medium text-red-700">
      This file was deleted
    </span>
  );
}
