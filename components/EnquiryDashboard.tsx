"use client";

import { useEffect, useState } from "react";

type EnquiryStatus =
  | "new"
  | "processing"
  | "needs_review"
  | "approved"
  | "closed"
  | "failed";

type Enquiry = {
  id: string;
  name: string;
  subject: string;
  priority: "low" | "normal" | "high" | null;
  status: EnquiryStatus;
  created_at: string;
};

type EnquiriesResponse = {
  enquiries: Enquiry[];
  count: number;
};

export default function EnquiryDashboard() {
  const [enquiries, setEnquiries] = useState<Enquiry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function fetchEnquiries() {
      try {
        const response = await fetch("/api/enquiries", {
          signal: controller.signal,
          cache: "no-store",
        });

        if (!response.ok) {
          throw new Error("Could not retrieve enquiries.");
        }

        const result: EnquiriesResponse = await response.json();

        setEnquiries(result.enquiries);
      } catch (error) {
        if (error instanceof Error && error.name !== "AbortError") {
          setError(error.message);
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    }

    fetchEnquiries();

    return () => controller.abort();
  }, []);

  if (isLoading) {
    return <p>Loading enquiries...</p>;
  }

  if (error) {
    return <p className="text-red-600">{error}</p>;
  }

  return (
    <div className="overflow-x-auto rounded-xl border bg-white">
      <table className="w-full text-left text-sm">
        <thead className="bg-gray-50 text-gray-700">
          <tr>
            <th className="p-4">Customer</th>
            <th className="p-4">Subject</th>
            <th className="p-4">Priority</th>
            <th className="p-4">Status</th>
            <th className="p-4">Date</th>
          </tr>
        </thead>

        <tbody className="text-gray-900">
          {enquiries.length === 0 ? (
            <tr>
              <td colSpan={5} className="p-8 text-center">
                No enquiries found.
              </td>
            </tr>
          ) : (
            enquiries.map((enquiry) => (
              <tr key={enquiry.id} className="border-t">
                <td className="p-4">{enquiry.name}</td>
                <td className="p-4">{enquiry.subject}</td>
                <td className="p-4">{enquiry.priority ?? "Not analysed"}</td>
                <td className="p-4">{enquiry.status}</td>
                <td className="p-4">
                  {new Date(enquiry.created_at).toLocaleDateString()}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>

      <p className="border-t p-3 text-xs text-gray-700">
        Showing {enquiries.length} enquiries.
      </p>
    </div>
  );
}
