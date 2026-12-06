import React from "react";
import { useTranslation } from "react-i18next";
import { Loader2 } from "lucide-react";

type ReportStatus = "idle" | "sending" | "sent" | "error";

export default function SchoolReportForm({ slug }: { slug: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = React.useState(false);
  const [message, setMessage] = React.useState("");
  const [name, setName] = React.useState("");
  const [contact, setContact] = React.useState("");
  const [status, setStatus] = React.useState<ReportStatus>("idle");
  const [errorKey, setErrorKey] = React.useState<"catalog.reportError" | "catalog.reportRateLimited" | null>(
    null
  );
  const fieldRef = React.useRef<HTMLTextAreaElement>(null);

  React.useEffect(() => {
    if (open) fieldRef.current?.focus();
  }, [open]);

  const trimmed = message.trim();
  const inputClass =
    "mt-3 w-full rounded-xl border border-gray-200 px-4 py-3 text-gray-900 outline-none focus:border-indigo-400";

  function noteEdit() {
    if (status === "sent" || status === "error") {
      setStatus("idle");
      setErrorKey(null);
    }
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!trimmed || status === "sending") return;

    setStatus("sending");
    setErrorKey(null);
    try {
      const response = await fetch(`/api/schools/${encodeURIComponent(slug)}/report`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: trimmed,
          name: name.trim(),
          contact: contact.trim(),
        }),
      });
      if (!response.ok) {
        setErrorKey(response.status === 429 ? "catalog.reportRateLimited" : "catalog.reportError");
        setStatus("error");
        return;
      }
      setMessage("");
      setName("");
      setContact("");
      setStatus("sent");
    } catch {
      setErrorKey("catalog.reportError");
      setStatus("error");
    }
  }

  return (
    <form onSubmit={onSubmit} className="mt-6">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="text-left text-gray-800 underline decoration-gray-300 underline-offset-4 hover:text-indigo-700"
      >
        {t("catalog.reportPrompt")}
      </button>
      {open && (
        <>
          <textarea
            ref={fieldRef}
            value={message}
            onChange={(event) => {
              setMessage(event.target.value);
              noteEdit();
            }}
            maxLength={2000}
            rows={4}
            placeholder={t("catalog.reportPlaceholder")}
            className={`${inputClass} resize-y`}
          />
          <input
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              noteEdit();
            }}
            maxLength={200}
            placeholder={t("catalog.reportName")}
            aria-label={t("catalog.reportName")}
            className={inputClass}
          />
          <input
            value={contact}
            onChange={(event) => {
              setContact(event.target.value);
              noteEdit();
            }}
            maxLength={300}
            placeholder={t("catalog.reportContact")}
            aria-label={t("catalog.reportContact")}
            className={inputClass}
          />
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={!trimmed || status === "sending"}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {status === "sending" && <Loader2 className="h-4 w-4 animate-spin" />}
              {status === "sending" ? t("catalog.reportSending") : t("catalog.reportSend")}
            </button>
            {status === "sent" && <p className="text-sm text-emerald-700">{t("catalog.reportSuccess")}</p>}
            {status === "error" && errorKey && <p className="text-sm text-red-600">{t(errorKey)}</p>}
          </div>
        </>
      )}
    </form>
  );
}
