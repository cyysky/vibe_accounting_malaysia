"use client";

import { Suspense, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { Activity, Download } from "lucide-react";
import Link from "next/link";
import { api } from "../../lib/api";
import { PageHeader } from "../../components/ui/PageHeader";
import { entityHref, KNOWN_ENTITIES, KNOWN_ACTIONS } from "../../lib/entityHref";
import { StatusBadge } from "../../components/ui/StatusBadge";

const ENTITIES = ["", ...KNOWN_ENTITIES];
const ACTIONS = ["", ...KNOWN_ACTIONS];


function actionColor(a: string) {
  if (a === "CREATE" || a === "POST" || a === "SUBMIT" || a === "PAY" || a === "VALIDATE") return "ISSUED";
  if (a === "DELETE" || a === "CANCEL" || a === "REJECT") return "VOID";
  if (a === "POLL") return "PENDING";
  if (a === "CLOSE") return "PAID";
  if (a === "REOPEN") return "PARTIAL";
  return "DRAFT";
}

function buildExportHref(entity: string, action: string, since: string): string {
  const params: string[] = [];
  if (entity) params.push("entity=" + encodeURIComponent(entity));
  if (action) params.push("action=" + encodeURIComponent(action));
  if (since) params.push("since=" + encodeURIComponent(since));
  // NEXT_PUBLIC_API_URL already carries the deployment prefix (e.g. /vibe/api).
  const apiBase = process.env.NEXT_PUBLIC_API_URL ?? "/api";
  const base = `${apiBase}/audit-log/export.csv`;
  return params.length ? base + "?" + params.join("&") : base;
}

function AuditLogPageInner() {
  const searchParams = useSearchParams();
  const [entity, setEntity] = useState(searchParams.get("entity") ?? "");
  const [action, setAction] = useState("");
  const [since, setSince] = useState("");
  const q = useQuery({
    queryKey: ["auditLog", entity, action, since],
    queryFn: () => api.auditLog(200, entity || undefined, action || undefined, since || undefined),
  });

  return (
    <div>
      <PageHeader
        title="Activity Log"
        description="Audit trail of every change in the system."
        breadcrumbs={[{ label: "Activity" }]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by entity"
              className="rounded-md border px-3 py-2 text-sm"
              value={entity}
              onChange={(e) => setEntity(e.target.value)}
            >
              {ENTITIES.map((e) => (
                <option key={e} value={e}>{e || "All entities"}</option>
              ))}
            </select>
            <select
              aria-label="Filter by action"
              className="rounded-md border px-3 py-2 text-sm"
              value={action}
              onChange={(e) => setAction(e.target.value)}
            >
              {ACTIONS.map((a) => (
                <option key={a} value={a}>{a || "All actions"}</option>
              ))}
            </select>
            <label className="flex items-center gap-2 text-sm text-slate-600">
              Since
              <input
                type="date"
                aria-label="Filter since date"
                className="rounded-md border px-2 py-2 text-sm"
                value={since}
                onChange={(e) => setSince(e.target.value)}
              />
            </label>
            <div className="flex items-center gap-1 text-xs text-slate-500">
              <span>Quick:</span>
              {[
                { label: "Today", days: 0 },
                { label: "7d", days: 7 },
                { label: "30d", days: 30 },
              ].map((p) => (
                <button
                  key={p.label}
                  type="button"
                  className="rounded border border-slate-200 bg-white px-2 py-1 hover:bg-slate-50"
                  onClick={() => {
                    const d = new Date();
                    if (p.days > 0) d.setDate(d.getDate() - p.days);
                    setSince(d.toISOString().slice(0, 10));
                  }}
                >
                  {p.label}
                </button>
              ))}
            </div>
            {(entity || action || since) && (
              <button
                type="button"
                className="rounded-md border bg-white px-3 py-2 text-sm text-slate-600 hover:bg-slate-50"
                onClick={() => { setEntity(""); setAction(""); setSince(""); }}
              >
                Clear
              </button>
            )}
            <Link
              className="inline-flex items-center gap-1 rounded-md border bg-white px-3 py-2 text-sm hover:bg-slate-50"
              href={buildExportHref(entity, action, since)}
            >
              <Download className="h-3.5 w-3.5" /> Export CSV
            </Link>
          </div>
        }
      />
      {q.isLoading ? (
        <ol className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <li key={i} className="flex items-start gap-3 rounded-md border bg-white p-3">
              <div className="h-5 w-16 animate-pulse rounded bg-slate-200" />
              <div className="min-w-0 flex-1 space-y-2">
                <div className="h-3 w-2/3 animate-pulse rounded bg-slate-200" />
                <div className="h-3 w-1/3 animate-pulse rounded bg-slate-100" />
              </div>
              <div className="h-3 w-20 animate-pulse rounded bg-slate-100" />
            </li>
          ))}
        </ol>
      ) : (q.data ?? []).length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-10 text-slate-500">
          <Activity className="h-10 w-10" /> No activity yet.
        </div>
      ) : (
        <ol className="space-y-2">
          {(q.data ?? []).map((e) => (
            <li key={e.id} className="flex items-start gap-3 rounded-md border bg-white p-3">
              <StatusBadge status={actionColor(e.action)} />
              <div className="min-w-0 flex-1 break-words">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                  <span className="font-medium">{e.action}</span>
                  <span className="text-slate-500">on</span>
                  {(() => { const href = entityHref(e.entity, e.entityId); const label = e.entity + "#" + e.entityId.slice(0, 8); return href ? <Link href={href} className="break-all font-mono text-xs text-brand-700 hover:underline">{label}</Link> : <span className="break-all font-mono text-xs text-slate-700">{label}</span>; })()}
                  <Link href={"/audit-log?entity=" + encodeURIComponent(e.entity)} className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 hover:bg-slate-200" title={"Show only " + e.entity + " events"}>
                    filter
                  </Link>
                  {e.user && <span className="text-xs text-slate-500">by {e.user.name ?? e.user.email}</span>}
                </div>
                {e.message && <p className="mt-1 break-words text-sm text-slate-600">{e.message}</p>}
              </div>
              <time className="shrink-0 text-xs text-slate-400">{new Date(e.createdAt).toLocaleString()}</time>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

export default function AuditLogPage() {
  return (
    <Suspense fallback={null}>
      <AuditLogPageInner />
    </Suspense>
  );
}
