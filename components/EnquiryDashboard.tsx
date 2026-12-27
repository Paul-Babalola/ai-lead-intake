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
  email: string;
  company: string | null;
  subject: string;
  message: string;
  category: string | null;
  priority: "low" | "normal" | "high" | null;
  summary: string | null;
  draft_response: string | null;
  requires_human_review: boolean | null;
  status: EnquiryStatus;
  created_at: string;
};

type EnquiriesResponse = {
  enquiries: Enquiry[];
  count: number;
};

const statusStyles: Record<EnquiryStatus, string> = {
  new: "bg-blue-50 text-blue-700",
  processing: "bg-purple-50 text-purple-700",
  needs_review: "bg-amber-50 text-amber-700",
  approved: "bg-green-50 text-green-700",
  closed: "bg-gray-100 text-gray-700",
  failed: "bg-red-50 text-red-700",
};

const priorityStyles = {
  low: "bg-gray-100 text-gray-700",
  normal: "bg-blue-50 text-blue-700",
  high: "bg-red-50 text-red-700",
};

function formatLabel(value: string) {
  return value.replaceAll("_", " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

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
        body: JSON.stringify({ id, status }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not update enquiry.");
      }

      setEnquiries((previous) =>
        previous.map((enquiry) =>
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

  const reviewCount = enquiries.filter(
    (enquiry) => enquiry.status === "needs_review",
  ).length;

  const newCount = enquiries.filter(
    (enquiry) => enquiry.status === "new",
  ).length;

  const approvedCount = enquiries.filter(
    (enquiry) => enquiry.status === "approved",
  ).length;

  const highPriorityCount = enquiries.filter(
    (enquiry) => enquiry.priority === "high",
  ).length;

  if (isLoading) {
    return <p className="py-8 text-gray-500">Loading enquiries...</p>;
  }

  if (error) {
    return <p className="rounded-lg bg-red-50 p-4 text-red-700">{error}</p>;
  }

  return (
    <div className="space-y-6">
      {/* Dashboard statistics */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          { label: "Total enquiries", value: enquiries.length },
          { label: "New enquiries", value: newCount },
          { label: "Awaiting review", value: reviewCount },
          { label: "Approved", value: approvedCount },
        ].map((stat) => (
          <div key={stat.label} className="rounded-xl border bg-white p-5">
            <p className="text-sm text-gray-500">{stat.label}</p>
            <p className="mt-2 text-3xl font-semibold text-gray-900">
              {stat.value}
            </p>
          </div>
        ))}
      </div>

      {highPriorityCount > 0 && (
        <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          {highPriorityCount} high-priority{" "}
          {highPriorityCount === 1 ? "enquiry needs" : "enquiries need"}{" "}
          attention.
        </p>
      )}

      {updateError && (
        <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {updateError}
        </p>
      )}

      {/* Enquiry list */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-semibold text-gray-900">
              All enquiries
            </h3>
            <p className="mt-1 text-sm text-gray-500">
              Review customer enquiries and AI-generated suggestions.
            </p>
          </div>

          <span className="text-sm text-gray-500">
            {enquiries.length} records
          </span>
        </div>

        {enquiries.length === 0 ? (
          <div className="rounded-xl border bg-white p-10 text-center">
            <p className="font-medium text-gray-800">No enquiries yet.</p>
            <p className="mt-1 text-sm text-gray-500">
              New customer enquiries will appear here.
            </p>
          </div>
        ) : (
          enquiries.map((enquiry) => (
            <article
              key={enquiry.id}
              className="overflow-hidden rounded-xl border bg-white shadow-sm"
            >
              <div className="space-y-4 p-5">
                {/* Customer information */}
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                  <div>
                    <h4 className="font-semibold text-gray-900">
                      {enquiry.subject}
                    </h4>

                    <p className="mt-1 text-sm text-gray-600">
                      {enquiry.name}
                      {enquiry.company ? ` · ${enquiry.company}` : ""}
                    </p>

                    <a
                      href={`mailto:${encodeURIComponent(enquiry.email)}`}
                      className="mt-1 inline-block text-sm text-blue-700 hover:underline"
                    >
                      {enquiry.email}
                    </a>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-medium ${
                        statusStyles[enquiry.status]
                      }`}
                    >
                      {formatLabel(enquiry.status)}
                    </span>

                    {enquiry.priority && (
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-medium ${
                          priorityStyles[enquiry.priority]
                        }`}
                      >
                        {formatLabel(enquiry.priority)} priority
                      </span>
                    )}
                  </div>
                </div>

                {/* Original message */}
                <div className="rounded-lg bg-gray-50 p-4">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
                    Customer message
                  </p>
                  <p className="whitespace-pre-wrap text-sm leading-6 text-gray-700">
                    {enquiry.message}
                  </p>
                </div>

                {/* AI analysis */}
                {enquiry.summary || enquiry.draft_response ? (
                  <div className="space-y-4 rounded-lg border border-blue-100 bg-blue-50/40 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h5 className="font-semibold text-gray-900">
                        AI analysis
                      </h5>

                      {enquiry.category && (
                        <span className="rounded-full bg-white px-3 py-1 text-xs font-medium text-blue-800">
                          {formatLabel(enquiry.category)}
                        </span>
                      )}
                    </div>

                    {enquiry.summary && (
                      <div>
                        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500">
                          Summary
                        </p>
                        <p className="text-sm leading-6 text-gray-700">
                          {enquiry.summary}
                        </p>
                      </div>
                    )}

                    {enquiry.draft_response && (
                      <div>
                        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500">
                          Suggested response
                        </p>
                        <div className="rounded-lg border bg-white p-4">
                          <p className="whitespace-pre-wrap text-sm leading-6 text-gray-700">
                            {enquiry.draft_response}
                          </p>
                        </div>
                        <p className="mt-2 text-xs text-gray-500">
                          AI-generated suggestion. Review before using.
                        </p>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-sm text-gray-400">
                    AI analysis is not available yet.
                  </p>
                )}

                {/* Date and review actions */}
                <div className="flex flex-col justify-between gap-3 border-t pt-4 sm:flex-row sm:items-center">
                  <p className="text-xs text-gray-500">
                    Submitted {new Date(enquiry.created_at).toLocaleString()}
                  </p>

                  <div className="flex flex-wrap gap-2">
                    {enquiry.status === "needs_review" && (
                      <>
                        <button
                          type="button"
                          disabled={updatingId === enquiry.id}
                          onClick={() =>
                            handleStatusChange(enquiry.id, "approved")
                          }
                          className="rounded-lg bg-green-700 px-4 py-2 text-sm font-medium text-white hover:bg-green-800 disabled:opacity-50"
                        >
                          {updatingId === enquiry.id ? "Saving..." : "Approve"}
                        </button>

                        <button
                          type="button"
                          disabled={updatingId === enquiry.id}
                          onClick={() =>
                            handleStatusChange(enquiry.id, "closed")
                          }
                          className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                        >
                          Close enquiry
                        </button>
                      </>
                    )}

                    <label className="sr-only" htmlFor={`status-${enquiry.id}`}>
                      Change enquiry status
                    </label>

                    <select
                      id={`status-${enquiry.id}`}
                      value={enquiry.status}
                      disabled={updatingId === enquiry.id}
                      onChange={(event) =>
                        handleStatusChange(
                          enquiry.id,
                          event.target.value as EnquiryStatus,
                        )
                      }
                      className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-700"
                    >
                      <option value="new">New</option>
                      <option value="processing">Processing</option>
                      <option value="needs_review">Needs Review</option>
                      <option value="approved">Approved</option>
                      <option value="closed">Closed</option>
                      <option value="failed">Failed</option>
                    </select>
                  </div>
                </div>
              </div>
            </article>
          ))
        )}
      </div>
    </div>
  );
}
