import { useState } from 'react';
import { ArrowRight, BookOpenCheck, ShieldCheck, Users } from 'lucide-react';
import { signInWithGoogle } from '../lib/firebase';
import { PWAInstallButton } from './PWAInstallButton';

export function AuthGate() {
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleLogin = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal masuk dengan Google.';
      if (!msg.includes('popup-closed-by-user')) {
        setErrorMsg(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            Kebunku
          </span>
          <div className="hidden md:flex items-center gap-6 text-sm text-slate-600">
            <span className="whitespace-nowrap shrink-0">Panen &amp; Kaleng</span>
            <span className="whitespace-nowrap shrink-0">Upah Petik &amp; Jaga</span>
            <span className="whitespace-nowrap shrink-0">Bagi Hasil Saham</span>
            <span className="whitespace-nowrap shrink-0">Laporan Transparan</span>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={handleLogin}
              disabled={loading}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              {loading ? 'Menghubungkan...' : 'Masuk Akun'}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center">
        <div className="max-w-6xl mx-auto px-6 py-16 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-7 space-y-6">
            <p className="text-xs font-medium tracking-wide text-emerald-800">
              Pembukuan Kebun Kopi · Sistem Bagi Hasil Terbuka
            </p>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 leading-[1.15] [text-wrap:balance]">
              Pembukuan Panen Kebun Kopi &amp; Bagi Hasil Pemegang Saham yang Transparan
            </h1>
            <p className="text-base text-slate-600 leading-relaxed max-w-2xl">
              Catat hasil panen dan harga jual kopi per kaleng ke pengepul, hitung
              otomatis upah petik metode kaleng serta upah jaga kebun, dan bagikan laba
              bersih sesuai porsi saham yang dapat diaudit bersama.
            </p>

            {errorMsg && (
              <div className="p-3.5 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg">
                {errorMsg}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                onClick={handleLogin}
                disabled={loading}
                className="inline-flex items-center gap-2.5 px-5 py-3 text-sm font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
              >
                <span>{loading ? 'Memproses Masuk...' : 'Masuk dengan Google'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <span className="text-xs text-slate-500">
                Bendahara mengelola pembukuan · Pemegang saham memantau laporan secara langsung
              </span>
            </div>
          </div>

          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
            <div className="pb-4 border-b border-slate-100">
              <p className="text-xs text-slate-500 mb-1">Alur Transparansi Kebun Kopi</p>
              <h2 className="text-base font-semibold text-slate-900">
                Dari Kaleng Petik &amp; Jaga Kebun hingga Dividen Saham
              </h2>
            </div>

            <div className="space-y-5">
              <div className="flex items-start gap-3.5">
                <div className="w-9 h-9 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0 text-emerald-800">
                  <BookOpenCheck className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Upah Petik Kaleng &amp; Jaga Kebun Bagi 2
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    Kalkulator otomatis jumlah kaleng × tarif petik per kaleng serta
                    pembagian upah jaga kebun bagi 2 (50%) dari hasil panen bersih.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5">
                <div className="w-9 h-9 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0 text-slate-700">
                  <Users className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Kalkulasi Bagi Hasil Otomatis (100% Porsi)
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    Laba bersih periode tutup buku langsung dibagi sesuai persentase saham
                    dan dilacak status transfernya.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5">
                <div className="w-9 h-9 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0 text-slate-700">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Akses Audit Pemegang Saham Read-Only
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    Pemegang saham yang emailnya terdaftar dapat memeriksa laporan laba
                    rugi, nota penjualan kopi, dan bukti upah secara transparan.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
