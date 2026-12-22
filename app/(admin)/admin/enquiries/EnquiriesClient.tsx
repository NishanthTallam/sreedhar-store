"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import {
  CheckCircle2,
  ExternalLink,
  Loader2,
  Mail,
  MessageSquareReply,
  Phone,
  RotateCcw,
  Send,
  ShoppingBag,
  X,
  AlertTriangle,
} from "lucide-react";
import { ENQUIRY_STATUSES, isReturnEnquiry, type EnquiryStatus } from "@/lib/enquiries";

export interface SerializedEnquiry {
  id: string;
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  status: string;
  adminReply: string | null;
  repliedAt: string | null;
  repliedBy: string | null;
  createdAt: string;
  orderNumber: string | null;
  orderId: string | null;
}

const STATUS_STYLES: Record<string, string> = {
  PENDING: "bg-amber-100 text-amber-800 border-amber-200",
  IN_PROGRESS: "bg-blue-100 text-blue-800 border-blue-200",
  REPLIED: "bg-emerald-100 text-emerald-800 border-emerald-200",
  RESOLVED: "bg-green-100 text-green-800 border-green-200",
  CLOSED: "bg-neutral-200 text-neutral-700 border-neutral-300",
};

function formatStatusLabel(status: string): string {
  return status.replace(/_/g, " ");
}

function getTemplates(enquiry: SerializedEnquiry) {
  const orderRef = enquiry.orderNumber ? ` ${enquiry.orderNumber}` : "";
  return [
    {
      label: "Return Status",
      text: `Hi ${enquiry.name},\n\nWe have received your return request for order${orderRef}. Our team is reviewing it and will update you shortly with pickup/replacement details.\n\nThank you for your patience!`,
    },
    {
      label: "Refund ETA",
      text: `Hi ${enquiry.name},\n\nYour refund for order${orderRef} has been initiated. It typically takes 3–5 business days to reflect in your original payment method. Please let us know if you need any further help.`,
    },
    {
      label: "Delivery Fee Explanation",
      text: `Hi ${enquiry.name},\n\nDelivery charges are calculated automatically based on road distance from Sreedhar Store (within our 20 km delivery area). Orders meeting our free delivery threshold qualify for free delivery, and free Store Pickup is always available.`,
    },
  ];
}

export function EnquiriesClient({ initialEnquiries }: { initialEnquiries: SerializedEnquiry[] }) {
  const [enquiries, setEnquiries] = useState<SerializedEnquiry[]>(initialEnquiries);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draftStatus, setDraftStatus] = useState<EnquiryStatus>("PENDING");
  const [draftReply, setDraftReply] = useState("");
  const [savingStatus, setSavingStatus] = useState(false);
  const [sendingReply, setSendingReply] = useState(false);
  const [toast, setToast] = useState<{
    type: "success" | "warning" | "error";
    text: string;
  } | null>(null);

  const selected = enquiries.find((e) => e.id === selectedId) ?? null;

  const showToast = (type: "success" | "warning" | "error", text: string) => {
    setToast({ type, text });
  };

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!selectedId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedId(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedId]);

  const openEnquiry = (enquiry: SerializedEnquiry) => {
    setSelectedId(enquiry.id);
    const validStatus = ENQUIRY_STATUSES.includes(enquiry.status as EnquiryStatus)
      ? (enquiry.status as EnquiryStatus)
      : "PENDING";
    setDraftStatus(validStatus);
    setDraftReply("");
  };

  const handleSaveStatus = async () => {
    if (!selected) return;
    setSavingStatus(true);
    try {
      const res = await fetch(`/api/admin/enquiries/${selected.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: draftStatus }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
        data?: { status: string };
      };
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to update status.");
      }

      setEnquiries((prev) =>
        prev.map((item) =>
          item.id === selected.id ? { ...item, status: json.data?.status || draftStatus } : item
        )
      );
      showToast("success", `Status updated to ${formatStatusLabel(draftStatus)}.`);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Failed to update status.");
    } finally {
      setSavingStatus(false);
    }
  };

  const handleSendReply = async () => {
    if (!selected) return;
    const trimmed = draftReply.trim();
    if (!trimmed) {
      showToast("error", "Please enter a reply message before sending.");
      return;
    }

    setSendingReply(true);
    try {
      // If status is still PENDING or IN_PROGRESS, default to REPLIED when replying
      const replyStatus: EnquiryStatus =
        draftStatus === "PENDING" || draftStatus === "IN_PROGRESS" ? "REPLIED" : draftStatus;

      const res = await fetch(`/api/admin/enquiries/${selected.id}/reply`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reply: trimmed,
          status: replyStatus,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
        emailSent?: boolean;
        emailError?: string;
        data?: {
          status: string;
          adminReply: string | null;
          repliedAt: string | null;
          repliedBy: string | null;
        };
      };

      if (!res.ok || !json.success || !json.data) {
        throw new Error(json.error || "Failed to send reply.");
      }

      const updated = json.data;
      setEnquiries((prev) =>
        prev.map((item) =>
          item.id === selected.id
            ? {
                ...item,
                status: updated.status,
                adminReply: updated.adminReply,
                repliedAt: updated.repliedAt,
                repliedBy: updated.repliedBy,
              }
            : item
        )
      );
      setDraftStatus(updated.status as EnquiryStatus);
      setDraftReply("");

      if (json.emailSent === false) {
        showToast(
          "warning",
          json.emailError || "Reply saved, but email delivery failed."
        );
      } else {
        showToast("success", `Reply sent to ${selected.email}.`);
      }
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Failed to send reply.");
    } finally {
      setSendingReply(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-neutral-900">Contact Enquiries</h1>
        <p className="text-sm text-neutral-500">
          View full customer messages, update statuses, and reply directly from the dashboard.
        </p>
      </div>

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-[70] flex max-w-sm items-start gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium shadow-lg ${
            toast.type === "success"
              ? "border-green-200 bg-green-50 text-green-800"
              : toast.type === "warning"
                ? "border-amber-200 bg-amber-50 text-amber-800"
                : "border-red-200 bg-red-50 text-red-800"
          }`}
        >
          {toast.type === "success" ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-green-600" />
          ) : (
            <AlertTriangle
              className={`mt-0.5 h-4 w-4 shrink-0 ${
                toast.type === "warning" ? "text-amber-600" : "text-red-600"
              }`}
            />
          )}
          <span className="flex-1">{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-current opacity-60 hover:opacity-100"
            aria-label="Dismiss notification"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Enquiries Table */}
      <div className="rounded-xl border border-neutral-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-neutral-200 bg-neutral-50">
              <tr>
                <th className="px-4 py-3 font-medium text-neutral-900 whitespace-nowrap">Date</th>
                <th className="px-4 py-3 font-medium text-neutral-900">Customer</th>
                <th className="px-4 py-3 font-medium text-neutral-900">Subject</th>
                <th className="px-4 py-3 font-medium text-neutral-900">Message</th>
                <th className="px-4 py-3 font-medium text-neutral-900 whitespace-nowrap">Status</th>
                <th className="px-4 py-3 font-medium text-neutral-900 text-right whitespace-nowrap">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200">
              {enquiries.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-neutral-500">
                    No enquiries found.
                  </td>
                </tr>
              ) : (
                enquiries.map((enquiry) => {
                  const statusClass =
                    STATUS_STYLES[enquiry.status] ||
                    "bg-neutral-100 text-neutral-700 border-neutral-200";
                  return (
                    <tr
                      key={enquiry.id}
                      onClick={() => openEnquiry(enquiry)}
                      className="cursor-pointer align-top transition-colors hover:bg-neutral-50"
                    >
                      <td className="px-4 py-3 whitespace-nowrap text-xs text-neutral-500">
                        {format(new Date(enquiry.createdAt), "MMM d, yyyy")}
                        <div className="text-[11px] text-neutral-400">
                          {format(new Date(enquiry.createdAt), "HH:mm")}
                        </div>
                      </td>
                      <td className="px-4 py-3 min-w-[170px]">
                        <div className="font-medium text-neutral-900 break-words">
                          {enquiry.name}
                        </div>
                        <div className="text-xs text-neutral-500 break-all">{enquiry.email}</div>
                        <div className="text-xs text-neutral-500 whitespace-nowrap">
                          {enquiry.phone}
                        </div>
                      </td>
                      <td className="px-4 py-3 min-w-[160px] max-w-[220px]">
                        <div className="font-medium text-neutral-900 break-words">
                          {enquiry.subject}
                        </div>
                        {enquiry.orderNumber && (
                          <span className="mt-1 inline-flex items-center rounded bg-brand-50 px-1.5 py-0.5 text-[11px] font-medium text-brand-700">
                            {enquiry.orderNumber}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 min-w-[200px] max-w-[280px] text-neutral-600">
                        <p className="line-clamp-2 break-words text-xs leading-relaxed">
                          {enquiry.message}
                        </p>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusClass}`}
                        >
                          {formatStatusLabel(enquiry.status)}
                        </span>
                        {enquiry.adminReply && (
                          <div className="mt-1 text-[11px] font-medium text-emerald-700">
                            Answered
                          </div>
                        )}
                      </td>
                      <td
                        className="px-4 py-3 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => openEnquiry(enquiry)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-brand-200 bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-700 transition-colors hover:bg-brand-100 cursor-pointer"
                        >
                          <MessageSquareReply className="h-3.5 w-3.5" />
                          {enquiry.adminReply ? "View" : "Reply"}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Slide-over Drawer */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[1px]"
          onClick={() => setSelectedId(null)}
        >
          <aside
            className="flex h-full w-full max-w-xl flex-col bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
            aria-label="Enquiry details"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4 border-b border-neutral-200 px-5 py-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-lg font-bold text-neutral-900">Enquiry Details</h2>
                  <span
                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                      STATUS_STYLES[selected.status] ||
                      "bg-neutral-100 text-neutral-700 border-neutral-200"
                    }`}
                  >
                    {formatStatusLabel(selected.status)}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-neutral-500">
                  Submitted {format(new Date(selected.createdAt), "MMM d, yyyy 'at' HH:mm")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 cursor-pointer"
                aria-label="Close drawer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
              {/* Customer Details */}
              <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4 space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
                  Customer
                </p>
                <p className="text-base font-semibold text-neutral-900">{selected.name}</p>
                <div className="flex flex-col gap-1.5 text-sm sm:flex-row sm:flex-wrap sm:gap-4">
                  <a
                    href={`mailto:${selected.email}`}
                    className="inline-flex items-center gap-1.5 text-brand-700 hover:underline break-all"
                  >
                    <Mail className="h-4 w-4 shrink-0" />
                    {selected.email}
                  </a>
                  <a
                    href={`tel:${selected.phone.replace(/\s+/g, "")}`}
                    className="inline-flex items-center gap-1.5 text-brand-700 hover:underline"
                  >
                    <Phone className="h-4 w-4 shrink-0" />
                    {selected.phone}
                  </a>
                </div>
              </div>

              {/* Order / Returns Quick Links */}
              {(selected.orderNumber || isReturnEnquiry(selected.subject, selected.message)) && (
                <div className="flex flex-wrap items-center gap-2">
                  {selected.orderNumber && (
                    <Link
                      href={selected.orderId ? `/admin/orders/${selected.orderId}` : "/admin/orders"}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-brand-200 bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-100"
                    >
                      <ShoppingBag className="h-3.5 w-3.5" />
                      {selected.orderId
                        ? `View Order ${selected.orderNumber}`
                        : `Open Orders (${selected.orderNumber})`}
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                  )}
                  {isReturnEnquiry(selected.subject, selected.message) && (
                    <Link
                      href="/admin/returns"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      View Returns
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                  )}
                </div>
              )}

              {/* Full Subject & Message */}
              <div className="space-y-3 rounded-xl border border-neutral-200 p-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
                    Subject
                  </p>
                  <p className="mt-1 text-sm font-semibold text-neutral-900 break-words">
                    {selected.subject}
                  </p>
                </div>
                <div className="border-t border-neutral-100 pt-3">
                  <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
                    Message
                  </p>
                  <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-neutral-700">
                    {selected.message}
                  </p>
                </div>
              </div>

              {/* Existing Admin Reply */}
              {selected.adminReply && (
                <div className="space-y-1.5 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <p className="text-xs font-semibold uppercase tracking-wider text-emerald-800">
                      Previous Admin Reply
                    </p>
                    {selected.repliedAt && (
                      <span className="text-[11px] text-emerald-700">
                        {format(new Date(selected.repliedAt), "MMM d, yyyy 'at' HH:mm")}
                      </span>
                    )}
                  </div>
                  <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-emerald-950">
                    {selected.adminReply}
                  </p>
                  {selected.repliedBy && (
                    <p className="text-[11px] text-emerald-700">By: {selected.repliedBy}</p>
                  )}
                </div>
              )}

              {/* Status Control */}
              <div className="rounded-xl border border-neutral-200 p-4 space-y-3">
                <label
                  htmlFor="enquiry-status"
                  className="block text-xs font-semibold uppercase tracking-wider text-neutral-500"
                >
                  Update Status
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <select
                    id="enquiry-status"
                    value={draftStatus}
                    onChange={(e) => setDraftStatus(e.target.value as EnquiryStatus)}
                    className="flex-1 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                  >
                    {ENQUIRY_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {formatStatusLabel(st)}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleSaveStatus}
                    disabled={savingStatus}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-4 py-2 text-sm font-semibold text-neutral-800 transition-colors hover:bg-neutral-50 disabled:opacity-60 cursor-pointer"
                  >
                    {savingStatus && <Loader2 className="h-4 w-4 animate-spin" />}
                    {savingStatus ? "Saving..." : "Save Status"}
                  </button>
                </div>
              </div>

              {/* Reply Composer */}
              <div className="rounded-xl border border-neutral-200 p-4 space-y-3">
                <div className="space-y-2">
                  <label
                    htmlFor="enquiry-reply"
                    className="block text-xs font-semibold uppercase tracking-wider text-neutral-500"
                  >
                    {selected.adminReply ? "Send Follow-up Reply" : "Reply to Customer"}
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {getTemplates(selected).map((tpl) => (
                      <button
                        key={tpl.label}
                        type="button"
                        onClick={() => setDraftReply(tpl.text)}
                        className="rounded-full border border-neutral-200 bg-neutral-50 px-2.5 py-1 text-xs font-medium text-neutral-700 transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 cursor-pointer"
                      >
                        {tpl.label}
                      </button>
                    ))}
                  </div>
                </div>

                <textarea
                  id="enquiry-reply"
                  rows={6}
                  value={draftReply}
                  onChange={(e) => setDraftReply(e.target.value)}
                  placeholder={`Write your reply to ${selected.name}...`}
                  className="w-full rounded-lg border border-neutral-300 bg-white p-3 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                />

                <div className="flex items-center justify-between gap-3">
                  <p className="text-[11px] text-neutral-500">
                    Emails are sent to {selected.email} with safe HTML formatting.
                  </p>
                  <button
                    type="button"
                    onClick={handleSendReply}
                    disabled={sendingReply || !draftReply.trim()}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-700 disabled:opacity-60 cursor-pointer"
                  >
                    {sendingReply ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                    {sendingReply ? "Sending..." : "Send Reply"}
                  </button>
                </div>
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
