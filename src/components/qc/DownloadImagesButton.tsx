import { useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { _emitToast } from '@/components/ui/toast';
import { downloadJobImages } from '@/utils/downloadJobImages';
import type { QcJob } from '@/types/qc';

// Read-only job views only (JobDetailPage for admin/qc_manager/viewer,
// ApprovalReviewPage for approvers) — zips every photo on the job.
export function DownloadImagesButton({ job, className }: { job: QcJob; className?: string }) {
  const [busy, setBusy] = useState(false);

  async function handleClick() {
    setBusy(true);
    try {
      const { added, failed } = await downloadJobImages(job);
      if (added === 0 && failed === 0) _emitToast('No images on this job yet.', 'info');
      else if (added === 0)            _emitToast('Could not download any images. Please try again.', 'error');
      else if (failed > 0)             _emitToast(`Downloaded ${added} images; ${failed} could not be fetched.`, 'warning');
      else                             _emitToast(`Downloaded ${added} images.`, 'success');
    } catch (err) {
      console.error('[DownloadImagesButton] failed:', err);
      _emitToast('Download failed. Please try again.', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button type="button" variant="destructive" size="sm" onClick={handleClick} disabled={busy} className={cn('gap-1.5', className)}>
      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
      {busy ? 'Preparing…' : 'Download Images'}
    </Button>
  );
}
