import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Upload, X } from 'lucide-react';
import { api } from '../services/api';
import type { DatasetInfo } from '../types/api';

interface UploadCsvModalProps {
  open: boolean;
  onClose: () => void;
  datasets: DatasetInfo[];
  onUploaded: (message: string) => void;
}

export function UploadCsvModal({ open, onClose, datasets, onUploaded }: UploadCsvModalProps) {
  const [selectedFiles, setSelectedFiles] = useState<FileList | null>(null);
  const [targetKey, setTargetKey] = useState<string>('');
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open) return null;

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    setSelectedFiles(e.target.files);
    setErrorMsg(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedFiles || selectedFiles.length === 0) {
      setErrorMsg('Please select at least one CSV file to upload.');
      return;
    }

    setUploading(true);
    setErrorMsg(null);
    try {
      const res = await api.uploadDatasets(
        selectedFiles,
        selectedFiles.length === 1 && targetKey ? targetKey : undefined
      );
      const okCount = res.uploads.filter((u) => u.status === 'SUCCESS').length;
      const failItems = res.uploads.filter((u) => u.status !== 'SUCCESS');
      if (failItems.length > 0 && okCount === 0) {
        setErrorMsg(failItems.map((f) => `${f.actual_filename}: ${f.error}`).join('; '));
      } else {
        onUploaded(
          `${okCount} CSV file(s) uploaded into data/raw/datasets/${
            failItems.length > 0 ? ` (${failItems.length} failed)` : ''
          }.`
        );
        setSelectedFiles(null);
        setTargetKey('');
        onClose();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
      <div className="w-full max-w-lg bg-white border border-slate-200 rounded-lg shadow-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">Upload CSV Datasets</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <p className="text-sm text-slate-600 leading-relaxed">
            Select one or more canonical or mentor timestamp-prefixed CSV files. Files are stored inside{' '}
            <code className="font-mono-tabular text-xs bg-slate-100 px-1.5 py-0.5 rounded">
              data/raw/datasets/
            </code>{' '}
            without overwriting existing originals.
          </p>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              CSV File(s)
            </label>
            <input
              type="file"
              accept=".csv,text/csv"
              multiple
              onChange={handleFileChange}
              className="block w-full text-sm text-slate-700 file:mr-4 file:py-2 file:px-4 file:rounded-md file:border file:border-slate-300 file:text-xs file:font-semibold file:bg-slate-50 file:text-slate-700 hover:file:bg-slate-100 cursor-pointer"
            />
            {selectedFiles && selectedFiles.length > 0 && (
              <p className="mt-2 text-xs text-slate-500 font-mono-tabular">
                {selectedFiles.length} file(s) selected:{' '}
                {Array.from(selectedFiles)
                  .map((f) => f.name)
                  .join(', ')}
              </p>
            )}
          </div>

          {selectedFiles && selectedFiles.length === 1 && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-2">
                Target Dataset Slot (Optional — auto-detected by filename)
              </label>
              <select
                value={targetKey}
                onChange={(e) => setTargetKey(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="">Auto-detect from filename</option>
                {datasets.map((ds) => (
                  <option key={ds.key} value={ds.key}>
                    {ds.canonical_filename} — {ds.display_name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-md">
              {errorMsg}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={uploading}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{uploading ? 'Uploading...' : 'Upload & Ingest'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
