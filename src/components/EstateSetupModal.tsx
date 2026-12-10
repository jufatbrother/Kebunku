import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { FIELD_LIMITS } from '../types/treasury';

interface EstateSetupModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: { name: string; location: string; areaHa: number }) => Promise<void>;
  initialValues?: {
    name: string;
    location: string;
    areaHa: number;
  };
  mode: 'create' | 'edit';
}

export function EstateSetupModal({
  isOpen,
  onClose,
  onSubmit,
  initialValues,
  mode,
}: EstateSetupModalProps) {
  const [name, setName] = useState(initialValues?.name || '');
  const [location, setLocation] = useState(initialValues?.location || '');
  const [areaHa, setAreaHa] = useState(initialValues?.areaHa ? String(initialValues.areaHa) : '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setName(initialValues?.name || '');
      setLocation(initialValues?.location || '');
      setAreaHa(initialValues?.areaHa ? String(initialValues.areaHa) : '');
      setError(null);
    }
  }, [isOpen, initialValues]);

  if (!isOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setError('Nama kebun minimal 2 karakter.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSubmit({
        name: name.trim(),
        location: location.trim(),
        areaHa: Number(areaHa) || 0,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan data kebun.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <h2 className="text-base font-semibold text-slate-900">
            {mode === 'create' ? 'Buat Kebun Kopi Baru' : 'Pengaturan Identitas Kebun'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {error && (
            <div className="p-3 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Nama Kebun Kopi / Kelompok
            </label>
            <input
              type="text"
              required
              maxLength={FIELD_LIMITS.estateNameMax}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Kebunku"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Lokasi Kebun
            </label>
            <input
              type="text"
              maxLength={FIELD_LIMITS.locationMax}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Contoh: Takengon, Aceh Tengah"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Luas Lahan (Hektar)
            </label>
            <input
              type="number"
              step="0.1"
              min="0"
              value={areaHa}
              onChange={(e) => setAreaHa(e.target.value)}
              placeholder="Contoh: 14.5"
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
            >
              {saving ? 'Menyimpan...' : mode === 'create' ? 'Simpan Kebun' : 'Perbarui'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
