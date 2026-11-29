"use client";

import Link from "next/link";
import { Icon } from "@iconify/react";

const SETTINGS = [
  {
    href: "/admin/settings/storage",
    title: "View storage",
    description: "See how much Supabase Storage the app uses, and where.",
    icon: "material-symbols:database-outline",
  },
];

export default function AdminSettingsPage() {
  return (
    <div className="min-h-full bg-gradient-to-br from-appleGray-50 via-white to-sky-50 p-6 sm:p-8">
      <div className="mx-auto w-full max-w-7xl">
        <div className="mb-8">
          <h1 className="mb-2 text-3xl font-bold text-appleGray-800">Settings</h1>
          <p className="text-appleGray-600">System information and configuration</p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {SETTINGS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="flex items-start gap-4 rounded-2xl border border-appleGray-200 bg-white p-5 shadow-soft transition-all hover:border-sky-300 hover:shadow-medium"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
                <Icon icon={item.icon} className="text-2xl" />
              </span>
              <span>
                <span className="block font-semibold text-appleGray-900">
                  {item.title}
                </span>
                <span className="mt-1 block text-sm text-appleGray-600">
                  {item.description}
                </span>
              </span>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
