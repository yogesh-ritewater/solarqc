import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Phone, MapPin, Search, X } from 'lucide-react';
import { useQcJobs } from '@/hooks/useQcJobs';
import { QC_STATUS_LABELS, QC_STATUS_COLOR } from '@/config/qcStatus';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { directionsUrl } from '@/utils/directionsUrl';
import type { QcJob, QcStatus } from '@/types/qc';

// Group order — active work first, terminal states last. Purely a display
// grouping over the single list useQcJobs already fetched; no per-status
// queries, per the phase's own instruction not to build new query
// infrastructure just for this.
const GROUP_ORDER: QcStatus[] = [
  'assigned', 'in_progress', 'rework', 'pending_approval', 'approved', 'unassigned', 'cancelled',
];

// Client-side filter over the inspector's own jobs. The shared searchJobs()
// (useJobSearch) can't be reused here: it doesn't filter by inspectorUid,
// and Firestore's list rule rejects an inspector query that could match
// someone else's job. An inspector's non-archived list is small, so matching
// locally is fine.
function matchesSearch(job: QcJob, term: string): boolean {
  const t = term.trim().toLowerCase();
  if (!t) return true;
  const c = job.customer;
  const haystack = [job.qcNum, c.name, c.mobile, c.address, c.district, c.state]
    .filter(Boolean).join(' ').toLowerCase();
  if (t.split(/\s+/).every((w) => haystack.includes(w))) return true;
  // "86" or "000086" should find QC-000086; "98600 50906" should find the mobile.
  const digits = t.replace(/\D/g, '');
  if (digits.length >= 2 && digits === t.replace(/[\s-]/g, '')) {
    return job.qcNum.replace(/\D/g, '').replace(/^0+/, '').includes(digits.replace(/^0+/, '') || '0')
      || (c.mobile ?? '').replace(/\D/g, '').includes(digits);
  }
  return false;
}

function JobCard({ job }: { job: QcJob }) {
  const navigate = useNavigate();
  const color = QC_STATUS_COLOR[job.status];
  return (
    <div
      className="rounded-xl border border-gray-200 bg-white px-4 py-3 cursor-pointer hover:border-brand-blue/40 hover:bg-blue-50/30 transition-colors"
      onClick={() => navigate(`/jobs/${job.id}/fill`)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') navigate(`/jobs/${job.id}/fill`); }}
      aria-label={`Open ${job.qcNum} — ${job.customer.name}`}
    >
      <div className="flex items-center gap-2 flex-wrap">
        <span className="font-mono text-xs text-gray-400">{job.qcNum}</span>
        <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-semibold', color.bg, color.text)}>
          {QC_STATUS_LABELS[job.status]}
        </span>
      </div>
      <p className="text-sm font-medium text-gray-900 mt-1">{job.customer.name}</p>
      {job.customer.address && (
        <p className="text-xs text-gray-500 mt-0.5">{job.customer.address}</p>
      )}
      <p className="text-xs text-gray-400 mt-0.5">
        {job.customer.district}{job.customer.district && job.customer.state ? ', ' : ''}{job.customer.state}
      </p>
      <div className="flex items-center gap-3 mt-1.5">
        {job.customer.mobile && (
          <a
            href={`tel:${job.customer.mobile}`}
            onClick={(e) => e.stopPropagation()}
            className="flex items-center gap-1 text-xs font-medium text-brand-blue hover:underline"
          >
            <Phone className="h-3.5 w-3.5" />{job.customer.mobile}
          </a>
        )}
        <a
          href={directionsUrl(job.customer)}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="flex items-center gap-1 text-xs font-medium text-brand-blue hover:underline"
        >
          <MapPin className="h-3.5 w-3.5" />Directions
        </a>
      </div>
      {job.scheduledDate && (
        <p className="text-xs text-gray-400 mt-1">
          Scheduled {job.scheduledDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
        </p>
      )}
    </div>
  );
}

export function MyJobsPage() {
  const { jobs, loading, hasMore, loadingMore, loadMore } = useQcJobs();
  const [search, setSearch] = useState('');
  const isSearching = search.trim().length > 0;

  // Search should cover every job, not just the first page — pull the
  // remaining pages in while a search is active.
  useEffect(() => {
    if (isSearching && hasMore && !loadingMore) void loadMore();
  }, [isSearching, hasMore, loadingMore, loadMore]);

  const filtered = useMemo(
    () => (isSearching ? jobs.filter((j) => matchesSearch(j, search)) : jobs),
    [jobs, search, isSearching],
  );

  const grouped = useMemo(() => {
    const map = new Map<QcStatus, QcJob[]>();
    for (const status of GROUP_ORDER) map.set(status, []);
    for (const job of filtered) {
      if (!map.has(job.status)) map.set(job.status, []);
      map.get(job.status)!.push(job);
    }
    return GROUP_ORDER
      .map((status) => ({ status, jobs: map.get(status) ?? [] }))
      .filter((g) => g.jobs.length > 0);
  }, [filtered]);

  return (
    <div className="w-full max-w-2xl mx-auto">
      <h1 className="text-xl font-bold text-gray-900 mb-1">My Jobs</h1>
      <p className="text-sm text-gray-500 mb-4">
        {loading ? 'Loading…' : `${jobs.length} job${jobs.length !== 1 ? 's' : ''} assigned to you`}
      </p>

      {!loading && jobs.length > 0 && (
        <div className="relative mb-5">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400 pointer-events-none" />
          <input
            type="search"
            inputMode="search"
            placeholder="Search name, QC number, mobile, city…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search my jobs"
            className="w-full rounded-lg border border-gray-200 bg-white pl-9 pr-9 py-2.5 text-sm placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-brand-blue/30 focus:border-brand-blue [&::-webkit-search-cancel-button]:hidden"
          />
          {isSearching && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded text-gray-400 hover:text-gray-600"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      )}

      {loading ? (
        <div className="flex flex-col gap-3">
          {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-[84px] rounded-xl" />)}
        </div>
      ) : jobs.length === 0 ? (
        <div className="text-center py-16 text-gray-400 text-sm">
          No jobs assigned to you yet.
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 text-gray-400 text-sm">
          {loadingMore ? 'Searching…' : `No jobs match "${search.trim()}".`}
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          {grouped.map(({ status, jobs: groupJobs }) => (
            <div key={status}>
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
                {QC_STATUS_LABELS[status]} ({groupJobs.length})
              </p>
              <div className="flex flex-col gap-2">
                {groupJobs.map((job) => <JobCard key={job.id} job={job} />)}
              </div>
            </div>
          ))}
        </div>
      )}

      {hasMore && !isSearching && (
        <Button variant="outline" onClick={loadMore} disabled={loadingMore} className="w-full mt-4">
          {loadingMore ? 'Loading…' : 'Load more'}
        </Button>
      )}
    </div>
  );
}
