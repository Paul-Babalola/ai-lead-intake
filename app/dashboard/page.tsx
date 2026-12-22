import { redirect, notFound } from "next/navigation";

import EnquiryDashboard from "../../components/EnquiryDashboard";
import { getAdminContext } from "@/lib/supabase/admin-auth";

export default async function DashboardPage() {
  const { userId, isAdmin } = await getAdminContext();

  // Check whether the user is signed in.
  if (!userId) {
    redirect("/login");
  }

  // Check whether the user has administrator privileges.
  if (!isAdmin) {
    notFound();
  }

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

        <section className="rounded-xl border bg-white p-5 shadow-sm">
          <h2 className="mb-5 text-lg font-semibold">Recent Enquiries</h2>

          <EnquiryDashboard />
        </section>
      </div>
    </main>
  );
}
