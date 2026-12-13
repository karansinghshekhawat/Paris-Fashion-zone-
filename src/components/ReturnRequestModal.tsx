import React, { useState } from 'react';
import { AlertCircle, Camera, CheckCircle2, RotateCcw, X } from 'lucide-react';
import { compressReturnPhoto } from '../lib/imageUpload.ts';
import { requestRefundByCustomer } from '../lib/storeService.ts';
import type { Order } from '../types.ts';

const RETURN_ISSUES = [
  {
    value: 'Defective / Damaged Product',
    label: 'Defective / Damaged Product (Photo Required)',
    requiresPhoto: true,
  },
  {
    value: 'Wrong Item / Color Received',
    label: 'Wrong Item / Color Received (Photo Required)',
    requiresPhoto: true,
  },
  {
    value: 'Size / Fit Exchange Needed',
    label: 'Size / Fit Exchange Needed',
    requiresPhoto: false,
  },
  {
    value: 'Quality / Other Reason',
    label: 'Quality / Other Reason',
    requiresPhoto: false,
  },
];

interface ReturnRequestModalProps {
  order: Order;
  onClose: () => void;
  onSuccess: () => Promise<void> | void;
  notify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export const ReturnRequestModal: React.FC<ReturnRequestModalProps> = ({
  order,
  onClose,
  onSuccess,
  notify,
}) => {
  const [issueType, setIssueType] = useState(RETURN_ISSUES[0].value);
  const [reason, setReason] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const selectedIssue =
    RETURN_ISSUES.find((i) => i.value === issueType) || RETURN_ISSUES[0];

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    const remainingSlots = Math.max(0, 3 - photos.length);
    if (remainingSlots === 0) {
      setErrorMsg('You can upload a maximum of 3 photos per return request.');
      return;
    }

    setErrorMsg('');
    setUploadingPhoto(true);
    try {
      const processed: string[] = [];
      for (const file of files.slice(0, remainingSlots)) {
        const compressed = await compressReturnPhoto(file);
        processed.push(compressed);
      }
      setPhotos((prev) => [...prev, ...processed].slice(0, 3));
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not load image. Please select a valid photo.',
      );
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (reason.trim().length < 5) {
      setErrorMsg('Please briefly describe the issue with your product (at least 5 characters).');
      return;
    }
    if (selectedIssue.requiresPhoto && photos.length === 0) {
      setErrorMsg('Please upload at least 1 clear photo of the defective or wrong product.');
      return;
    }

    setSubmitting(true);
    try {
      await requestRefundByCustomer(order.id, {
        issueType,
        reason: reason.trim(),
        photos,
      });
      await onSuccess();
      notify('Return / replacement request submitted with proof!', 'success');
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not submit return request. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Return or Report Defective Product"
    >
      <div className="bg-white border border-black/10 rounded-2xl max-w-lg w-full max-h-[92vh] overflow-y-auto shadow-2xl">
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-black/8 sticky top-0 bg-white z-10">
          <div className="flex items-center gap-2">
            <RotateCcw className="w-4 h-4 text-[#8E6B29]" />
            <div>
              <h2 className="font-display text-xl font-semibold text-[#111111]">
                Return / Defective Product Request
              </h2>
              <p className="text-xs font-mono text-[#6B665E]">
                Order #{order.orderNumber}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close return dialog"
            className="p-1.5 rounded-lg text-[#6B665E] hover:text-[#111111] hover:bg-black/5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {errorMsg && (
            <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Issue Type */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#111111] block">
              Select Issue / Return Reason
            </label>
            <select
              value={issueType}
              onChange={(e) => {
                setIssueType(e.target.value);
                setErrorMsg('');
              }}
              className="w-full rounded-lg border border-black/15 bg-white px-3 py-2.5 text-sm font-medium focus:outline-none focus:border-[#B68D40]"
            >
              {RETURN_ISSUES.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>

          {/* Clear Photo Guidelines: What photo is needed & what to do */}
          <div className="rounded-xl bg-[#FAF7F2] border border-[#B68D40]/35 p-4 space-y-2 text-xs text-[#3D3A34]">
            <p className="font-semibold text-[#111111] flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-[#8E6B29]" />
              Kaisi Photo Upload Karein (Photo Proof Guide)
            </p>
            <ul className="space-y-1 list-disc pl-4 text-[11px] sm:text-xs leading-relaxed">
              <li>
                <strong>1. Defect / Damage Close-up:</strong> Kapde par daag, kata-phata hissa ya kharab silai ki saaf photo khichein.
              </li>
              <li>
                <strong>2. Poora Product + Brand Tag:</strong> Poore item aur size/price tag ko saaf dikhate hue photo upload karein.
              </li>
              <li>
                <strong>3. Parcel / Shipping Label:</strong> Agar parcel packet kharab ya galat item aaya ho toh box/label ki photo lagayein.
              </li>
            </ul>
          </div>

          {/* Photo Upload Area */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-[#111111]">
                Upload Product Photo(s){' '}
                {selectedIssue.requiresPhoto ? (
                  <span className="text-red-600">*Required</span>
                ) : (
                  <span className="text-[#6B665E]">(Optional)</span>
                )}
              </label>
              <span className="text-[11px] text-[#6B665E] tabular-nums">
                {photos.length} / 3 uploaded
              </span>
            </div>

            {photos.length < 3 && (
              <label className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-black/20 hover:border-[#B68D40] bg-[#FAF7F2]/60 px-4 py-5 cursor-pointer transition-colors">
                <Camera className="w-6 h-6 text-[#8E6B29]" />
                <span className="text-xs font-semibold text-[#111111]">
                  {uploadingPhoto
                    ? 'Processing photo...'
                    : 'Click to Take Photo or Choose from Gallery'}
                </span>
                <span className="text-[11px] text-[#6B665E]">
                  JPG, PNG or WEBP · Up to 3 clear photos
                </span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={uploadingPhoto}
                  onChange={(e) => void handlePhotoUpload(e)}
                  className="hidden"
                />
              </label>
            )}

            {photos.length > 0 && (
              <div className="grid grid-cols-3 gap-3">
                {photos.map((src, idx) => (
                  <div
                    key={idx}
                    className="relative aspect-square rounded-lg overflow-hidden border border-black/15 bg-[#FAF7F2]"
                  >
                    <img
                      src={src}
                      alt={`Return proof ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setPhotos((prev) => prev.filter((_, pIdx) => pIdx !== idx))
                      }
                      aria-label={`Remove photo ${idx + 1}`}
                      className="absolute top-1.5 right-1.5 h-6 w-6 rounded-full bg-[#111111]/85 text-white flex items-center justify-center hover:bg-red-600 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Written Reason */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#111111] block">
              Describe Problem in Detail
            </label>
            <textarea
              rows={3}
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Batayein product me kya kami hai ya kaunsa size chahiye..."
              className="w-full rounded-lg border border-black/15 bg-white px-3 py-2 text-sm focus:outline-none focus:border-[#B68D40]"
            />
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={submitting || uploadingPhoto}
              className="flex-1 py-3 rounded-lg bg-[#111111] text-white text-sm font-semibold hover:bg-[#B68D40] hover:text-[#111111] disabled:opacity-50 transition-colors cursor-pointer"
            >
              {submitting ? 'Submitting Return...' : 'Submit Return Request'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-3 rounded-lg border border-black/15 text-sm font-medium text-[#111111] cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
