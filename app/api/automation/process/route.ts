import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

const BATCH_SIZE = 5;
const MAX_ATTEMPTS = 5;

type AutomationEvent = {
  id: string;
  enquiry_id: string;
  attempts: number;
};

type Enquiry = {
  id: string;
  subject: string;
  message: string;
};

type AnalysisResult = {
  category: string;
  priority: string;
  summary: string;
  draft_response: string;
};

function runMockAnalysis(enquiry: Enquiry): AnalysisResult {
  return {
    category: "sales",
    priority: "normal",
    summary: `Mock analysis: This enquiry regarding "${enquiry.subject}" has been automatically reviewed and requires human approval before a response is sent.`,
    draft_response:
      "Thank you for your enquiry. A member of our team will review your message and be in touch shortly.",
  };
}

export async function POST(request: Request) {
  const secret = process.env.PROCESS_SECRET;

  if (!secret) {
    return NextResponse.json(
      { error: "Processing worker is not configured." },
      { status: 503 },
    );
  }

  const authorization = request.headers.get("authorization");

  if (authorization !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  // --- Stale receipt cleanup ---
  // claim_automation_events() can mark an event terminally failed before
  // returning it, leaving its receipt permanently stuck in processing.
  // Find and terminate any such orphaned receipts before claiming new work.
  {
    const STALE_MS = 5 * 60 * 1000;
    const cleanupThreshold = new Date(Date.now() - STALE_MS).toISOString();
    const cleanupNow = new Date().toISOString();
    const cleanupTerminalError =
      "Receipt exhausted all attempts and lease has expired.";

    try {
      // Find receipts that are still in processing, have exhausted all
      // attempts, and whose lease has been expired for at least five minutes.
      const { data: staleReceipts, error: staleReadError } =
        await supabaseAdmin
          .from("automation_event_receipts")
          .select("event_id")
          .eq("status", "processing")
          .gte("attempts", MAX_ATTEMPTS)
          .lt("claimed_at", cleanupThreshold);

      if (staleReadError) {
        console.error(
          "Stale receipt cleanup: could not query receipts:",
          staleReadError.message,
        );
      } else if (staleReceipts && staleReceipts.length > 0) {
        const staleEventIds = staleReceipts.map((r) => r.event_id);

        // Terminate the receipts. The same conditional guards used in the
        // SELECT prevent overwriting a receipt that another worker has
        // legitimately reclaimed between the read and this write.
        const { data: terminatedReceipts, error: terminateError } =
          await supabaseAdmin
            .from("automation_event_receipts")
            .update({
              status: "failed",
              last_error: cleanupTerminalError,
              updated_at: cleanupNow,
            })
            .in("event_id", staleEventIds)
            .eq("status", "processing")
            .gte("attempts", MAX_ATTEMPTS)
            .lt("claimed_at", cleanupThreshold)
            .select("event_id");

        if (terminateError) {
          console.error(
            "Stale receipt cleanup: could not terminate receipts:",
            terminateError.message,
          );
        } else {
          const terminatedIds =
            terminatedReceipts?.map((r) => r.event_id) ?? [];

          if (terminatedIds.length > 0) {
            // Read the associated events to preserve any existing last_error
            // that claim_automation_events() may have already recorded.
            const { data: staleEvents, error: eventsReadError } =
              await supabaseAdmin
                .from("automation_events")
                .select("id, last_error")
                .in("id", terminatedIds);

            if (eventsReadError) {
              console.error(
                "Stale receipt cleanup: could not read events:",
                eventsReadError.message,
              );
            } else {
              for (const staleEvent of staleEvents ?? []) {
                const { data: reconciledEvent, error: reconcileError } =
                  await supabaseAdmin
                    .from("automation_events")
                    .update({
                      status: "failed",
                      attempts: MAX_ATTEMPTS,
                      last_error:
                        staleEvent.last_error ?? cleanupTerminalError,
                      claimed_at: null,
                      updated_at: cleanupNow,
                    })
                    .eq("id", staleEvent.id)
                    .in("status", ["processing", "failed"])
                    .select("id");

                if (reconcileError) {
                  console.error(
                    `Stale receipt cleanup: could not reconcile event ${staleEvent.id}:`,
                    reconcileError.message,
                  );
                } else if (!reconciledEvent || reconciledEvent.length === 0) {
                  console.warn(
                    `Stale receipt cleanup: reconciliation affected no rows for event ${staleEvent.id}.`,
                  );
                }
              }
            }
          }
        }
      }
    } catch (cleanupError) {
      // Cleanup is best-effort. A failure here must not block new processing.
      console.error(
        "Stale receipt cleanup: unexpected error:",
        cleanupError instanceof Error
          ? cleanupError.message
          : String(cleanupError),
      );
    }
  }

  // Claim a batch of eligible events atomically.
  const { data: events, error: claimError } = await supabaseAdmin.rpc(
    "claim_automation_events",
    { batch_size: BATCH_SIZE },
  );

  if (claimError) {
    console.error("Could not claim automation events:", claimError);

    return NextResponse.json(
      { error: "Could not retrieve automation events." },
      { status: 500 },
    );
  }

  const results = {
    claimed: events?.length ?? 0,
    processed: 0,
    skipped: 0,
    failed: 0,
  };

  for (const event of (events ?? []) as AutomationEvent[]) {
    // Tracks whether this iteration owns the processing receipt.
    // Used to roll back the receipt if processing fails mid-flight.
    let receiptWasClaimed = false;

    try {
      // Retrieve the associated enquiry.
      const { data: enquiry, error: enquiryError } = await supabaseAdmin
        .from("enquiries")
        .select("id, subject, message")
        .eq("id", event.enquiry_id)
        .single();

      if (enquiryError || !enquiry) {
        throw new Error("Could not retrieve associated enquiry.");
      }

      // Atomically claim the processing receipt for this event.
      // Returns true  → this worker now owns the receipt.
      // Returns false → receipt was already claimed or completed.
      const { data: receiptClaimed, error: receiptClaimError } =
        await supabaseAdmin.rpc("claim_automation_receipt", {
          p_event_id: event.id,
        });

      if (receiptClaimError) {
        throw new Error(
          `Could not claim processing receipt: ${receiptClaimError.message}`,
        );
      }

      if (!receiptClaimed) {
        // We did not receive the receipt. Inspect the existing row to decide
        // how to handle the automation event safely.
        const { data: receipt, error: receiptReadError } = await supabaseAdmin
          .from("automation_event_receipts")
          .select("event_id, status, attempts, last_error, claimed_at, updated_at")
          .eq("event_id", event.id)
          .maybeSingle();

        if (receiptReadError) {
          console.error(
            `Could not read receipt for event ${event.id}:`,
            receiptReadError.message,
          );
          // Cannot determine safe state. Skip and let stale recovery handle it.
          results.skipped++;
          continue;
        }

        if (!receipt) {
          // Receipt row does not exist yet — may be mid-creation in a
          // concurrent transaction. Skip; will be retried on next dispatch.
          results.skipped++;
          continue;
        }

        if (receipt.status === "completed") {
          // Receipt is already completed. Reconcile the delivery event so
          // it does not remain indefinitely in processing.
          const { data: reconciledEvent, error: reconcileError } =
            await supabaseAdmin
              .from("automation_events")
              .update({
                status: "completed",
                processed_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
                last_error: null,
                claimed_at: null,
              })
              .eq("id", event.id)
              .eq("status", "processing")
              .select("id");

          if (reconcileError) {
            console.error(
              `Could not reconcile completed event ${event.id}:`,
              reconcileError.message,
            );
          } else if (!reconciledEvent || reconciledEvent.length === 0) {
            console.warn(
              `Completed-receipt reconciliation affected no rows for event ${event.id} — may already be reconciled.`,
            );
          }

          results.skipped++;
          continue;
        }

        if (receipt.status === "processing") {
          const STALE_MS = 5 * 60 * 1000;
          const claimedAt = receipt.claimed_at
            ? new Date(receipt.claimed_at).getTime()
            : null;
          const leaseExpired =
            claimedAt !== null && Date.now() - claimedAt > STALE_MS;
          const attemptsExhausted = receipt.attempts >= MAX_ATTEMPTS;

          if (!attemptsExhausted || !leaseExpired) {
            // Active lease or below the attempt ceiling — do not interfere.
            // claim_automation_events stale-processing recovery handles this.
            results.skipped++;
            continue;
          }

          // The receipt is in processing, has exhausted all attempts, and its
          // lease has expired. claim_automation_receipt() returns false here
          // because the attempt ceiling prevents it re-claiming the row.
          // Terminate the receipt and reconcile the event to their final
          // failed state.
          const terminalError =
            "Receipt exhausted all attempts and lease has expired.";

          const staleThreshold = new Date(Date.now() - STALE_MS).toISOString();

          const { data: terminatedReceipt, error: terminateReceiptError } =
            await supabaseAdmin
              .from("automation_event_receipts")
              .update({
                status: "failed",
                last_error: terminalError,
                updated_at: new Date().toISOString(),
              })
              .eq("event_id", event.id)
              .eq("status", "processing")
              .gte("attempts", MAX_ATTEMPTS)
              .lt("claimed_at", staleThreshold)
              .select("event_id");

          if (terminateReceiptError) {
            console.error(
              `Could not terminate exhausted receipt for event ${event.id}:`,
              terminateReceiptError.message,
            );
            results.skipped++;
            continue;
          }

          if (!terminatedReceipt || terminatedReceipt.length === 0) {
            // Another worker reclaimed the receipt between our read and
            // this update. Leave the event for that worker.
            results.skipped++;
            continue;
          }

          // Receipt terminated. Reconcile the event.
          const { data: terminatedEvent, error: terminateEventError } =
            await supabaseAdmin
              .from("automation_events")
              .update({
                status: "failed",
                attempts: MAX_ATTEMPTS,
                last_error: terminalError,
                claimed_at: null,
                updated_at: new Date().toISOString(),
              })
              .eq("id", event.id)
              .in("status", ["processing", "failed"])
              .select("id");

          if (terminateEventError) {
            console.error(
              `Could not reconcile terminated event ${event.id}:`,
              terminateEventError.message,
            );
          } else if (!terminatedEvent || terminatedEvent.length === 0) {
            console.warn(
              `Terminated-event reconciliation affected no rows for event ${event.id}.`,
            );
          }

          results.failed++;
          continue;
        }

        if (receipt.status === "failed" && receipt.attempts >= MAX_ATTEMPTS) {
          // Receipt has exhausted all attempts. Reconcile the automation event
          // to its final failed state so claim_automation_events stops
          // re-claiming it even if the event's own attempt count was lower.
          const { data: exhaustedEvent, error: exhaustedError } =
            await supabaseAdmin
              .from("automation_events")
              .update({
                status: "failed",
                attempts: MAX_ATTEMPTS,
                last_error: receipt.last_error ?? "Receipt exhausted all attempts.",
                claimed_at: null,
                updated_at: new Date().toISOString(),
              })
              .eq("id", event.id)
              .select("id");

          if (exhaustedError) {
            console.error(
              `Could not reconcile exhausted event ${event.id}:`,
              exhaustedError.message,
            );
          } else if (!exhaustedEvent || exhaustedEvent.length === 0) {
            console.warn(
              `Exhausted-receipt reconciliation affected no rows for event ${event.id}.`,
            );
          }

          results.failed++;
          continue;
        }

        // Unknown receipt status. Skip safely.
        console.warn(
          `Unexpected receipt status "${receipt.status}" for event ${event.id}.`,
        );
        results.skipped++;
        continue;
      }

      // We now own the receipt. Any failure from here must roll back the
      // receipt to prevent it remaining stuck in processing.
      receiptWasClaimed = true;

      // Run analysis.
      const analysis = runMockAnalysis(enquiry);

      const now = new Date().toISOString();

      // Save analysis results to the enquiry and verify the row was updated.
      const { data: updatedEnquiry, error: enquiryUpdateError } =
        await supabaseAdmin
          .from("enquiries")
          .update({
            category: analysis.category,
            priority: analysis.priority,
            summary: analysis.summary,
            draft_response: analysis.draft_response,
            requires_human_review: true,
            status: "needs_review",
            analysis_error: null,
            updated_at: now,
          })
          .eq("id", enquiry.id)
          .select("id");

      if (enquiryUpdateError) {
        throw new Error(
          `Could not save analysis results: ${enquiryUpdateError.message}`,
        );
      }

      if (!updatedEnquiry || updatedEnquiry.length === 0) {
        throw new Error(
          "Analysis update affected no rows — enquiry may no longer exist.",
        );
      }

      // Mark the processing receipt as completed and verify the row was updated.
      // The .eq("status", "processing") guard ensures we only complete a
      // receipt this worker legitimately owns.
      const { data: completedReceipt, error: receiptCompleteError } =
        await supabaseAdmin
          .from("automation_event_receipts")
          .update({
            status: "completed",
            processed_at: now,
            last_error: null,
            updated_at: now,
          })
          .eq("event_id", event.id)
          .eq("status", "processing")
          .select("event_id");

      if (receiptCompleteError) {
        throw new Error(
          `Receipt completion failed: ${receiptCompleteError.message}`,
        );
      }

      if (!completedReceipt || completedReceipt.length === 0) {
        throw new Error(
          "Receipt completion affected no rows — receipt may have been claimed concurrently.",
        );
      }

      // Receipt is now completed. Clear the rollback flag.
      receiptWasClaimed = false;

      // Mark the delivery event as completed.
      // The enquiry and receipt are already committed at this point.
      // Do not throw on failure here — a throw would not roll back those
      // writes, and the receipt is already completed so receiptWasClaimed
      // is false. Log and continue; stale-processing recovery will reconcile
      // any event that remains in processing with a completed receipt.
      const { data: completedEvent, error: eventCompleteError } =
        await supabaseAdmin
          .from("automation_events")
          .update({
            status: "completed",
            processed_at: now,
            updated_at: now,
            last_error: null,
            claimed_at: null,
          })
          .eq("id", event.id)
          .eq("status", "processing")
          .select("id");

      if (eventCompleteError) {
        console.error(
          `Could not mark event ${event.id} completed:`,
          eventCompleteError.message,
        );
      } else if (!completedEvent || completedEvent.length === 0) {
        console.warn(
          `Event completion affected no rows for event ${event.id} — may already be reconciled.`,
        );
      }

      results.processed++;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Unknown error";

      console.error(`Processing event ${event.id} failed:`, message);

      const now = new Date().toISOString();

      // If we claimed the receipt and processing failed, record the failure
      // so the receipt does not remain stuck in processing indefinitely.
      if (receiptWasClaimed) {
        const { data: failedReceipt, error: receiptFailError } =
          await supabaseAdmin
            .from("automation_event_receipts")
            .update({
              status: "failed",
              last_error: message.slice(0, 1000),
              updated_at: now,
            })
            .eq("event_id", event.id)
            .eq("status", "processing")
            .select("event_id");

        if (receiptFailError) {
          console.error(
            `Could not record receipt failure for event ${event.id}:`,
            receiptFailError.message,
          );
        } else if (!failedReceipt || failedReceipt.length === 0) {
          console.warn(
            `Receipt failure update affected no rows for event ${event.id}.`,
          );
        }
      }

      // Exponential backoff: 1, 2, 4, 8 … minutes (capped at 60).
      // The claim_automation_events function uses next_attempt_at and
      // attempts to determine retry eligibility.
      const delayMinutes = Math.min(
        60,
        2 ** Math.max(0, event.attempts - 1),
      );

      const nextAttempt = new Date(
        Date.now() + delayMinutes * 60 * 1000,
      ).toISOString();

      const { data: failedEvent, error: eventFailError } = await supabaseAdmin
        .from("automation_events")
        .update({
          status: "failed",
          last_error: message.slice(0, 1000),
          next_attempt_at: nextAttempt,
          updated_at: now,
          claimed_at: null,
        })
        .eq("id", event.id)
        .eq("status", "processing")
        .select("id");

      if (eventFailError) {
        console.error(
          `Could not record event failure for event ${event.id}:`,
          eventFailError.message,
        );
      } else if (!failedEvent || failedEvent.length === 0) {
        console.warn(
          `Event failure update affected no rows for event ${event.id}.`,
        );
      }

      results.failed++;
    }
  }

  return NextResponse.json({
    message: "Processing completed.",
    results,
  });
}
