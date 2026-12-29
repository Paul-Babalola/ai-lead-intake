"use client";

import { useEffect, useMemo, useState } from "react";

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

type EnquiryActivity = {
  id: string;
  actor_type: "customer" | "admin" | "system";
  action: string;
  description: string;
  metadata: Record<string, unknown>;
  created_at: string;
};

type StatusFilter = "all" | EnquiryStatus;
type PriorityFilter = "all" | "low" | "normal" | "high";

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

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>("all");
  const [draftEdits, setDraftEdits] = useState<Record<string, string>>({});
  const [savingDraftId, setSavingDraftId] = useState<string | null>(null);
  const [expandedActivityId, setExpandedActivityId] =
    useState<string | null>(null);
  const [activitiesByEnquiry, setActivitiesByEnquiry] =
    useState<Record<string, EnquiryActivity[]>>({});
  const [activityLoadingId, setActivityLoadingId] =
    useState<string | null>(null);
  const [activityError, setActivityError] = useState("");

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

  async function handleDraftSave(id: string, draft: string) {
    setSavingDraftId(id);
    setUpdateError("");

    try {
      const response = await fetch("/api/enquiries", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          id,
          draft_response: draft,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not save draft.");
      }

      setEnquiries((previous) =>
        previous.map((enquiry) =>
          enquiry.id === id
            ? {
                ...enquiry,
                draft_response: result.enquiry.draft_response,
              }
            : enquiry,
        ),
      );

      setDraftEdits((previous) => {
        const updated = { ...previous };
        delete updated[id];
        return updated;
      });
    } catch (error) {
      setUpdateError(
        error instanceof Error ? error.message : "Could not save draft.",
      );
    } finally {
      setSavingDraftId(null);
    }
  }

  async function toggleActivityHistory(enquiryId: string) {
    if (expandedActivityId === enquiryId) {
      setExpandedActivityId(null);
      return;
    }

    setExpandedActivityId(enquiryId);
    setActivityError("");

    // Reuse previously fetched activity history.
    if (activitiesByEnquiry[enquiryId] !== undefined) {
      return;
    }

    setActivityLoadingId(enquiryId);

    try {
      const response = await fetch(
        `/api/enquiries/${enquiryId}/activities`,
        { cache: "no-store" },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "Could not load activity history.",
        );
      }

      setActivitiesByEnquiry((previous) => ({
        ...previous,
        [enquiryId]: result.activities,
      }));
    } catch (error) {
      setActivityError(
        error instanceof Error
          ? error.message
          : "Could not load activity history.",
      );
    } finally {
      setActivityLoadingId(null);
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

        const result = await response.json();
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

  // Search and filter enquiries.
  const filteredEnquiries = useMemo(() => {
    const query = search.trim().toLowerCase();

    return enquiries.filter((enquiry) => {
      const matchesSearch =
        !query ||
        [
          enquiry.name,
          enquiry.email,
          enquiry.company ?? "",
          enquiry.subject,
          enquiry.message,
        ].some((value) => value.toLowerCase().includes(query));

      const matchesStatus =
        statusFilter === "all" || enquiry.status === statusFilter;

      const matchesPriority =
        priorityFilter === "all" || enquiry.priority === priorityFilter;

      return matchesSearch && matchesStatus && matchesPriority;
    });
  }, [enquiries, search, statusFilter, priorityFilter]);

  const reviewCount = enquiries.filter(
    (e) => e.status === "needs_review",
  ).length;

  const newCount = enquiries.filter((e) => e.status === "new").length;

  const approvedCount = enquiries.filter((e) => e.status === "approved").length;

  const highPriorityCount = enquiries.filter(
    (e) => e.priority === "high",
  ).length;

  if (isLoading) {
    return <p className="py-8 text-gray-500">Loading enquiries...</p>;
  }

  if (error) {
    return <p className="rounded-lg bg-red-50 p-4 text-red-700">{error}</p>;
  }

  return (
    <div className="space-y-6">
      {/* Overview */}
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
          {highPriorityCount} high-priority enquiries need attention.
        </p>
      )}

      {updateError && (
        <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {updateError}
        </p>
      )}

      {/* Search and filters */}
      <section className="space-y-4">
        <div>
          <h3 className="text-lg font-semibold text-gray-900">All enquiries</h3>
          <p className="text-sm text-gray-500">
            Search, filter and manage customer enquiries.
          </p>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, email or subject..."
            className="rounded-lg border bg-white px-4 py-3 text-sm outline-none focus:border-blue-500 md:col-span-1"
          />

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            className="rounded-lg border bg-white px-4 py-3 text-sm"
          >
            <option value="all">All statuses</option>
            <option value="new">New</option>
            <option value="processing">Processing</option>
            <option value="needs_review">Needs Review</option>
            <option value="approved">Approved</option>
            <option value="closed">Closed</option>
            <option value="failed">Failed</option>
          </select>

          <select
            value={priorityFilter}
            onChange={(e) =>
              setPriorityFilter(e.target.value as PriorityFilter)
            }
            className="rounded-lg border bg-white px-4 py-3 text-sm"
          >
            <option value="all">All priorities</option>
            <option value="low">Low</option>
            <option value="normal">Normal</option>
            <option value="high">High</option>
          </select>
        </div>

        <div className="flex items-center justify-between">
          <p className="text-sm text-gray-500">
            Showing {filteredEnquiries.length} of {enquiries.length} enquiries
          </p>

          <button
            type="button"
            onClick={() => {
              setSearch("");
              setStatusFilter("all");
              setPriorityFilter("all");
            }}
            className="text-sm font-medium text-blue-700 hover:underline"
          >
            Clear filters
          </button>
        </div>
      </section>

      {/* Enquiry cards */}
      <div className="space-y-4">
        {filteredEnquiries.length === 0 ? (
          <div className="rounded-xl border bg-white p-10 text-center">
            <p className="font-medium text-gray-800">No matching enquiries.</p>
            <p className="mt-1 text-sm text-gray-500">
              Try changing your search or filters.
            </p>
          </div>
        ) : (
          filteredEnquiries.map((enquiry) => (
            <article
              key={enquiry.id}
              className="overflow-hidden rounded-xl border bg-white shadow-sm"
            >
              <div className="space-y-4 p-5">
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
                      className={`rounded-full px-3 py-1 text-xs font-medium ${statusStyles[enquiry.status]}`}
                    >
                      {formatLabel(enquiry.status)}
                    </span>

                    {enquiry.priority && (
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-medium ${priorityStyles[enquiry.priority]}`}
                      >
                        {formatLabel(enquiry.priority)} priority
                      </span>
                    )}
                  </div>
                </div>

                <div className="rounded-lg bg-gray-50 p-4">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
                    Customer message
                  </p>
                  <p className="whitespace-pre-wrap text-sm leading-6 text-gray-700">
                    {enquiry.message}
                  </p>
                </div>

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

                    {(enquiry.draft_response || enquiry.status === "needs_review") && (
                      <div>
                        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
                          Suggested response
                        </p>

                        {enquiry.status === "needs_review" ? (
                          <div className="space-y-3">
                            <textarea
                              value={
                                draftEdits[enquiry.id] ??
                                enquiry.draft_response ??
                                ""
                              }
                              onChange={(event) =>
                                setDraftEdits((previous) => ({
                                  ...previous,
                                  [enquiry.id]: event.target.value,
                                }))
                              }
                              maxLength={4000}
                              rows={5}
                              className="w-full rounded-lg border bg-white p-4 text-sm leading-6 text-gray-700 focus:border-blue-500 focus:outline-none"
                              placeholder="Write or edit the suggested response..."
                            />

                            <div className="flex items-center justify-between">
                              <span className="text-xs text-gray-500">
                                {(draftEdits[enquiry.id] ?? enquiry.draft_response ?? "").length}/4000 characters
                              </span>

                              <button
                                type="button"
                                disabled={
                                  savingDraftId === enquiry.id ||
                                  !(draftEdits[enquiry.id] ?? enquiry.draft_response ?? "").trim() ||
                                  draftEdits[enquiry.id] === undefined
                                }
                                onClick={() =>
                                  handleDraftSave(
                                    enquiry.id,
                                    draftEdits[enquiry.id] ?? enquiry.draft_response ?? "",
                                  )
                                }
                                className="rounded-lg border border-blue-700 px-4 py-2 text-sm font-medium text-blue-700 hover:bg-blue-50 disabled:opacity-50"
                              >
                                {savingDraftId === enquiry.id ? "Saving..." : "Save draft"}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="rounded-lg border bg-white p-4">
                            <p className="whitespace-pre-wrap text-sm leading-6 text-gray-700">
                              {enquiry.draft_response}
                            </p>
                          </div>
                        )}

                        <p className="mt-2 text-xs text-gray-500">
                          Review and edit the AI-generated suggestion before approval.
                        </p>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-sm text-gray-400">
                    AI analysis is not available yet.
                  </p>
                )}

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

                    <select
                      aria-label={`Change status for ${enquiry.subject}`}
                      value={enquiry.status}
                      disabled={updatingId === enquiry.id}
                      onChange={(e) =>
                        handleStatusChange(
                          enquiry.id,
                          e.target.value as EnquiryStatus,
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

                {/* Activity History */}
                <div className="border-t pt-4">
                  <button
                    type="button"
                    onClick={() => toggleActivityHistory(enquiry.id)}
                    className="text-sm font-medium text-blue-700 hover:underline"
                  >
                    {expandedActivityId === enquiry.id
                      ? "Hide activity history"
                      : "View activity history"}
                  </button>

                  {expandedActivityId === enquiry.id && (
                    <div className="mt-4">
                      {activityLoadingId === enquiry.id ? (
                        <p className="text-sm text-gray-500">
                          Loading activity...
                        </p>
                      ) : activityError ? (
                        <p className="text-sm text-red-600">
                          {activityError}
                        </p>
                      ) : activitiesByEnquiry[enquiry.id]?.length ? (
                        <ol className="ml-2 space-y-4 border-l border-gray-200">
                          {activitiesByEnquiry[enquiry.id].map((activity) => (
                            <li key={activity.id} className="relative ml-5">
                              <span className="absolute -left-[26px] top-1.5 h-3 w-3 rounded-full border-2 border-blue-500 bg-white" />

                              <p className="text-sm font-semibold text-gray-900">
                                {formatLabel(activity.action)}
                              </p>

                              <p className="mt-1 text-sm text-gray-600">
                                {activity.description}
                              </p>

                              <div className="mt-1 flex flex-wrap gap-2 text-xs text-gray-500">
                                <span>
                                  By: {formatLabel(activity.actor_type)}
                                </span>
                                <span>·</span>
                                <span>
                                  {new Date(activity.created_at).toLocaleString()}
                                </span>
                              </div>
                            </li>
                          ))}
                        </ol>
                      ) : (
                        <p className="text-sm text-gray-500">
                          No activity recorded yet.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </article>
          ))
        )}
      </div>
    </div>
  );
}
