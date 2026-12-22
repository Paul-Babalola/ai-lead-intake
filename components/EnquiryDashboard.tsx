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
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [updateError, setUpdateError] = useState("");

  async function handleStatusChange(id: string, status: EnquiryStatus) {
    setUpdatingId(id);
    setUpdateError("");

    try {
      const response = await fetch("/api/enquiries", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          id,
          status,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not update enquiry.");
      }

      setEnquiries((previousEnquiries) =>
        previousEnquiries.map((enquiry) =>
          enquiry.id === id ? { ...enquiry, status } : enquiry,
        ),
      );
    } catch (error) {
      setUpdateError(
        error instanceof Error ? error.message : "Something went wrong.",
      );
    } finally {
      setUpdatingId(null);
    }
  }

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
                <td className="p-4">
                  <select
                    value={enquiry.status}
                    disabled={updatingId === enquiry.id}
                    onChange={(event) =>
                      handleStatusChange(
                        enquiry.id,
                        event.target.value as EnquiryStatus,
                      )
                    }
                    className="rounded-md border p-2 text-sm"
                  >
                    <option value="new">New</option>
                    <option value="processing">Processing</option>
                    <option value="needs_review">Needs Review</option>
                    <option value="approved">Approved</option>
                    <option value="closed">Closed</option>
                    <option value="failed">Failed</option>
                  </select>

                  {updatingId === enquiry.id && (
                    <span className="ml-2 text-xs text-gray-500">
                      Saving...
                    </span>
                  )}
                </td>{" "}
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
