import { useState } from 'react';
import { Download, Laptop, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export function PWAInstallButton({ compact = false }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, isInIframe, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Sembunyikan tombol jika aplikasi sudah berjalan dalam mode terpasang (standalone)
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={
          compact
            ? 'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap shrink-0'
            : 'inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap shrink-0'
        }
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span className="sm:hidden">Pasang</span>
        <span className="hidden sm:inline">Pasang Aplikasi</span>
      </button>

      {showGuide && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 space-y-5 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-emerald-800">
                  Aplikasi Terpasang · Kebunku
                </p>
                <h3 className="text-lg font-bold text-slate-900 mt-0.5">
                  Pasang Kebunku di HP &amp; PC
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Tutup panduan pasang aplikasi"
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isInIframe && (
              <div className="p-3 text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg leading-relaxed">
                Anda sedang membuka pratinjau di dalam frame. Untuk memunculkan tombol pasang langsung di HP/PC, buka tautan aplikasi Kebunku langsung di tab browser utama (Chrome, Edge, atau Safari).
              </div>
            )}

            <div className="space-y-3">
              {isIOS ? (
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <Share className="w-4 h-4 text-emerald-800 shrink-0" />
                    <span>iPhone / iPad (Safari)</span>
                  </div>
                  <ol className="text-xs text-slate-600 space-y-1.5 list-decimal list-inside leading-relaxed">
                    <li>
                      Ketuk tombol <strong>Bagikan (Share)</strong> di bilah bawah atau atas Safari.
                    </li>
                    <li>
                      Gulir ke bawah lalu pilih <strong>Tambah ke Layar Utama (Add to Home Screen)</strong>.
                    </li>
                    <li>
                      Pastikan nama aplikasi tertulis <strong>Kebunku</strong>, lalu ketuk <strong>Tambah</strong>.
                    </li>
                  </ol>
                </div>
              ) : (
                <>
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                      <Smartphone className="w-4 h-4 text-emerald-800 shrink-0" />
                      <span>HP Android (Chrome / Edge) &amp; iPhone (Safari)</span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Di Android Chrome, ketuk menu <strong>⋮</strong> di pojok kanan atas lalu pilih <strong>Tambahkan ke layar utama</strong> atau <strong>Instal aplikasi Kebunku</strong>. Di iPhone Safari, ketuk <strong>Bagikan</strong> lalu pilih <strong>Tambah ke Layar Utama</strong>.
                    </p>
                  </div>

                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                      <Laptop className="w-4 h-4 text-emerald-800 shrink-0" />
                      <span>PC / Laptop (Windows &amp; Mac)</span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Di Google Chrome atau Microsoft Edge, klik ikon <strong>Instal Kebunku</strong> di sisi kanan bilah alamat browser (atau buka menu browser &rarr; <strong>Simpan dan bagikan</strong> &rarr; <strong>Instal Kebunku</strong>).
                    </p>
                  </div>
                </>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-1">
              {isInstallable && (
                <button
                  type="button"
                  onClick={() => {
                    void install();
                    setShowGuide(false);
                  }}
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg transition-colors whitespace-nowrap"
                >
                  Pasang Sekarang
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
