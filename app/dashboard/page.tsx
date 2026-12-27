import { Suspense } from "react";
import { redirect, notFound } from "next/navigation";
import { connection } from "next/server";

import EnquiryDashboard from "../../components/EnquiryDashboard";
import { getAdminContext } from "@/lib/supabase/admin-auth";

function DashboardLoading() {
  return (
    <section className="rounded-xl border bg-white p-8 shadow-sm">
      <p className="text-gray-500">
        Verifying administrator access and loading dashboard...
      </p>
    </section>
  );
}

export default function DashboardPage() {
  return (
    <main className="min-h-screen bg-gray-50 p-8">
      <div className="mx-auto max-w-7xl">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900">
            Enquiry Dashboard
          </h1>

          <p className="mt-2 text-gray-500">
            Manage and review customer enquiries.
          </p>
        </div>

        <Suspense fallback={<DashboardLoading />}>
          <ProtectedDashboard />
        </Suspense>
      </div>
    </main>
  );
}

async function ProtectedDashboard() {
  await connection();

  const { userId, isAdmin } = await getAdminContext();

  if (!userId) {
    redirect("/login");
  }

  if (!isAdmin) {
    notFound();
  }

  return (
    <section className="rounded-xl border bg-white p-5 shadow-sm">
      <h2 className="mb-5 text-lg font-semibold">Recent Enquiries</h2>

      <EnquiryDashboard />
    </section>
  );
}
