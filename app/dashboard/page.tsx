export default function DashboardPage() {
  return (
    <main className="min-h-screen bg-gray-50 p-8">
      {/* Dashboard heading */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900">Enquiry Dashboard</h1>

        <p className="mt-2 text-gray-500">
          Manage and review customer enquiries.
        </p>
      </div>

      {/* Statistics */}
      <section className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Total Enquiries", value: "—" },
          { label: "New", value: "—" },
          { label: "Awaiting Review", value: "—" },
          { label: "High Priority", value: "—" },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-xl border bg-white p-5 shadow-sm"
          >
            <p className="text-sm text-gray-500">{item.label}</p>

            <p className="mt-3 text-3xl font-bold text-gray-900">
              {item.value}
            </p>
          </div>
        ))}
      </section>

      {/* Enquiries table */}
      <section className="overflow-hidden rounded-xl border bg-white shadow-sm">
        <div className="border-b p-5">
          <h2 className="text-lg font-semibold">Recent Enquiries</h2>

          <p className="mt-1 text-sm text-gray-500">
            View and manage customer submissions.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 text-gray-500">
              <tr>
                <th className="p-4">Customer</th>
                <th className="p-4">Subject</th>
                <th className="p-4">Priority</th>
                <th className="p-4">Status</th>
                <th className="p-4">Date</th>
              </tr>
            </thead>

            <tbody>
              <tr>
                <td colSpan={5} className="p-10 text-center text-gray-400">
                  Enquiries will appear here.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
