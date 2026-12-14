import { Film, Image as ImageIcon, Loader2, Upload, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import type { AdInput } from '../context/StoreContext';
import type { AdItem, AdPlacement, AdType } from '../types/store';

interface AdEditorModalProps {
  isOpen: boolean;
  editingAd: AdItem | null;
  onClose: () => void;
  onSave: (payload: AdInput) => Promise<void>;
  onUploadMedia: (file: File) => Promise<{ url: string; kind: 'image' | 'video' }>;
}

export function AdEditorModal({
  isOpen,
  editingAd,
  onClose,
  onSave,
  onUploadMedia,
}: AdEditorModalProps) {
  const [type, setType] = useState<AdType>('image');
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [posterUrl, setPosterUrl] = useState('');
  const [targetUrl, setTargetUrl] = useState('');
  const [ctaLabel, setCtaLabel] = useState('Shop Now');
  const [placement, setPlacement] = useState<AdPlacement>('top_banner');
  const [isActive, setIsActive] = useState(true);
  const [autoplayVideo, setAutoplayVideo] = useState(true);

  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [uploadingPoster, setUploadingPoster] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (editingAd) {
      setType(editingAd.type);
      setTitle(editingAd.title);
      setSubtitle(editingAd.subtitle || '');
      setMediaUrl(editingAd.mediaUrl);
      setPosterUrl(editingAd.posterUrl || '');
      setTargetUrl(editingAd.targetUrl || '');
      setCtaLabel(editingAd.ctaLabel || 'Shop Now');
      setPlacement(editingAd.placement);
      setIsActive(editingAd.isActive);
      setAutoplayVideo(Boolean(editingAd.autoplayVideo ?? true));
    } else {
      setType('image');
      setTitle('');
      setSubtitle('');
      setMediaUrl('');
      setPosterUrl('');
      setTargetUrl('https://');
      setCtaLabel('Shop Now');
      setPlacement('top_banner');
      setIsActive(true);
      setAutoplayVideo(true);
    }
  }, [isOpen, editingAd]);

  if (!isOpen) return null;

  const handleMediaUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploadingMedia(true);
    setError(null);
    try {
      const res = await onUploadMedia(file);
      setMediaUrl(res.url);
      setType(res.kind);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Media upload failed.');
    } finally {
      setUploadingMedia(false);
    }
  };

  const handlePosterUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploadingPoster(true);
    setError(null);
    try {
      const res = await onUploadMedia(file);
      setPosterUrl(res.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Poster upload failed.');
    } finally {
      setUploadingPoster(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!title.trim()) {
      setError('Enter an ad title.');
      return;
    }
    if (!mediaUrl.trim()) {
      setError('Upload an image/video or paste a media URL.');
      return;
    }
    const cleanTarget = targetUrl.trim();
    if (cleanTarget && cleanTarget !== 'https://' && !cleanTarget.startsWith('http')) {
      setError('Destination link must start with http:// or https://.');
      return;
    }

    setSaving(true);
    try {
      await onSave({
        title: title.trim(),
        subtitle: subtitle.trim() || undefined,
        type,
        mediaUrl: mediaUrl.trim(),
        posterUrl: posterUrl.trim() || undefined,
        targetUrl: cleanTarget && cleanTarget !== 'https://' ? cleanTarget : undefined,
        ctaLabel: ctaLabel.trim() || 'Shop Now',
        placement,
        isActive,
        autoplayVideo: type === 'video' ? autoplayVideo : undefined,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save ad.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 bg-white/95 backdrop-blur-sm px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="font-display font-bold text-lg text-slate-900">
            {editingAd ? 'Edit Ad' : 'Create Image / Video Ad'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close ad editor"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {error && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium">
              {error}
            </div>
          )}

          {/* Ad Type Segmented Selector */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">Ad Format</label>
            <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setType('image')}
                className={`flex items-center justify-center gap-2 min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                  type === 'image'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ImageIcon className="w-4 h-4 text-indigo-600" />
                <span>Image Ad</span>
              </button>
              <button
                type="button"
                onClick={() => setType('video')}
                className={`flex items-center justify-center gap-2 min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                  type === 'video'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Film className="w-4 h-4 text-rose-500" />
                <span>Video Ad</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Ad Headline / Title *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Weekend Flash Sale — Up to 50% Off Viral Desk Gear"
                className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Short Description (Optional)
              </label>
              <input
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="Limited-time drop featured on @sofriday Reels"
                className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="sm:col-span-2 space-y-2">
              <label className="block text-xs font-semibold text-slate-700">
                {type === 'video'
                  ? 'Upload Video (MP4/WEBM max 15 MB) or Paste Video / YouTube URL *'
                  : 'Upload Banner Image (max 3 MB) or Paste Image URL *'}
              </label>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  required
                  value={mediaUrl}
                  onChange={(e) => setMediaUrl(e.target.value)}
                  placeholder={
                    type === 'video'
                      ? 'https://...mp4, YouTube/Reel URL, or upload below'
                      : 'https://... or /uploads/...'
                  }
                  className="flex-1 h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-indigo-500"
                />
                <label className="inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer shrink-0">
                  {uploadingMedia ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Upload className="w-4 h-4" />
                  )}
                  <span>
                    {uploadingMedia
                      ? 'Uploading...'
                      : type === 'video'
                        ? 'Upload Video'
                        : 'Upload Image'}
                  </span>
                  <input
                    type="file"
                    accept={
                      type === 'video'
                        ? 'video/mp4,video/webm'
                        : 'image/png,image/jpeg,image/webp,image/gif'
                    }
                    className="hidden"
                    onChange={(e) => void handleMediaUpload(e.target.files?.[0])}
                  />
                </label>
              </div>
            </div>

            {type === 'video' && (
              <div className="sm:col-span-2 space-y-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Video Poster / Thumbnail Image (Optional)
                </label>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    value={posterUrl}
                    onChange={(e) => setPosterUrl(e.target.value)}
                    placeholder="Optional cover thumbnail URL"
                    className="flex-1 h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-indigo-500"
                  />
                  <label className="inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer shrink-0">
                    {uploadingPoster ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Upload className="w-4 h-4" />
                    )}
                    <span>{uploadingPoster ? 'Uploading...' : 'Upload Poster'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      className="hidden"
                      onChange={(e) => void handlePosterUpload(e.target.files?.[0])}
                    />
                  </label>
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Placement on Storefront
              </label>
              <select
                value={placement}
                onChange={(e) => setPlacement(e.target.value as AdPlacement)}
                className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-indigo-500"
              >
                <option value="top_banner">Top Banner (Above Products)</option>
                <option value="in_grid">In Product Grid (After Top 4)</option>
                <option value="bottom_banner">Bottom Banner (Above Footer)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Button Label
              </label>
              <input
                type="text"
                value={ctaLabel}
                onChange={(e) => setCtaLabel(e.target.value)}
                placeholder="Shop Now"
                className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Click Destination URL (Optional)
              </label>
              <input
                type="text"
                value={targetUrl}
                onChange={(e) => setTargetUrl(e.target.value)}
                placeholder="https://www.amazon.in/... or https://instagram.com/..."
                className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6 pt-1">
            <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="w-4 h-4 rounded text-indigo-600 border-slate-300"
              />
              <span className="text-sm font-medium text-slate-800">Active (Show on Storefront)</span>
            </label>

            {type === 'video' && (
              <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={autoplayVideo}
                  onChange={(e) => setAutoplayVideo(e.target.checked)}
                  className="w-4 h-4 rounded text-indigo-600 border-slate-300"
                />
                <span className="text-sm font-medium text-slate-800">
                  Autoplay Muted Loop (MP4/WebM)
                </span>
              </label>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="h-11 px-4 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || uploadingMedia || uploadingPoster}
              className="h-11 px-5 rounded-xl bg-[#0F172A] hover:bg-indigo-600 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{editingAd ? 'Save Ad Changes' : 'Publish Ad'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
