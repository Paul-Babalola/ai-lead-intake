import EnquiryDashboard from "../../components/EnquiryDashboard";

export default function DashboardPage() {
  return (
    <main className="min-h-screen bg-gray-50 p-8">
      <div className="mx-auto max-w-7xl">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900">
            Enquiry Dashboard
          </h1>

          <p className="mt-2 text-gray-700">
            Manage and review customer enquiries.
          </p>
        </div>

        <section className="rounded-xl border bg-white p-5 shadow-sm">
          <h2 className="mb-5 text-lg font-semibold text-gray-900">Recent Enquiries</h2>

          <EnquiryDashboard />
        </section>
      </div>
    </main>
  );
}
