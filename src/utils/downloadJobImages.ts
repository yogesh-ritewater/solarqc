import JSZip from 'jszip';
import { groupBySections } from '@/utils/qcSections';
import type { QcJob } from '@/types/qc';

// Filesystem-safe, short-enough segment for a zip entry name.
function safe(s: string, max = 60): string {
  return s.replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim().slice(0, max) || 'untitled';
}

function extFromUrl(url: string, contentType: string | null): string {
  if (contentType?.includes('png'))  return 'png';
  if (contentType?.includes('webp')) return 'webp';
  if (contentType?.includes('jpeg') || contentType?.includes('jpg')) return 'jpg';
  const m = url.split('?')[0].match(/\.(jpe?g|png|webp|gif|heic)$/i);
  return m ? m[1].toLowerCase() : 'jpg';
}

interface Entry { url: string; path: string }

// Every image on a job — DCR nameplates, checklist evidence photos (in
// template section order), and signatures — bundled into one zip named
// after the QC number. Returns counts so the caller can report partial
// failures instead of silently dropping photos.
export async function downloadJobImages(job: QcJob): Promise<{ added: number; failed: number }> {
  const entries: Entry[] = [];

  (job.system.panels ?? []).forEach((p, i) => {
    if (!p.photoUrl) return;
    const serial = p.serialNumber ? `_${safe(p.serialNumber, 40)}` : '';
    entries.push({ url: p.photoUrl, path: `DCR Panels/Panel ${i + 1}${serial}` });
  });

  groupBySections(job.template).forEach((section, si) => {
    const folder = `${String(si + 1).padStart(2, '0')} ${safe(section.title)}`;
    for (const field of section.fields) {
      const urls = job.answers[field.fieldId]?.photoUrls ?? [];
      const base = safe(field.code ? `${field.code} ${field.label}` : field.label);
      urls.forEach((url, i) => {
        entries.push({ url, path: `${folder}/${base}${urls.length > 1 ? `_${i + 1}` : ''}` });
      });
    }
  });

  const signOffs = [
    ['Inspector', job.inspectorSignOff],
    ['Customer',  job.customerSignOff],
    ['Approver',  job.approverSignOff],
  ] as const;
  for (const [label, s] of signOffs) {
    if (s?.signatureUrl) entries.push({ url: s.signatureUrl, path: `Signatures/${label} - ${safe(s.name, 40)}` });
  }

  if (entries.length === 0) return { added: 0, failed: 0 };

  const zip = new JSZip();
  const root = zip.folder(safe(job.qcNum))!;
  let failed = 0;

  // Small concurrency pool — a job can carry 50+ photos and firing them
  // all at once stalls on slow site connections.
  let next = 0;
  async function worker() {
    while (next < entries.length) {
      const { url, path } = entries[next++];
      try {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const blob = await res.blob();
        root.file(`${path}.${extFromUrl(url, res.headers.get('content-type'))}`, blob);
      } catch (err) {
        console.error('[downloadJobImages] fetch failed:', url, err);
        failed++;
      }
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker));

  const added = entries.length - failed;
  if (added === 0) return { added, failed };

  const blob = await zip.generateAsync({ type: 'blob' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${safe(job.qcNum)}_${safe(job.customer.name, 40)}_images.zip`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);

  return { added, failed };
}
