export const metadata = { title: "File deleted", robots: { index: false } };

export default function FileDeletedPage() {
  return (
    <main className="flex min-h-[60vh] items-center justify-center p-6">
      <div className="max-w-md text-center">
        <h1 className="mb-3 text-2xl font-bold text-appleGray-900">
          This file was deleted
        </h1>
        <p className="text-appleGray-600">
          The record is still saved, but this file is no longer available.
          Contact GIDZ UniPath if you need it again.
        </p>
      </div>
    </main>
  );
}
