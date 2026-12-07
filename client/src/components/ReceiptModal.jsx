import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import Modal from './Modal';
import { formatRp, formatDateTimeID, formatNum } from '../lib/format';
import { apiRequest } from '../lib/api';

/**
 * Receipt preview & browser print component (PRD 6.7 F-NOTA-01..07)
 * - Supports 58mm thermal, 80mm thermal, and A4/A5 formal invoice
 * - Strictly excludes HPP, Laba, and Margin (F-NOTA-05)
 * - Displays "SALINAN" on reprints and "BATAL" on voided sales (F-NOTA-06)
 */
export function ReceiptDocument({ trx, profil, paperSize = '80mm', isSalinan = false, printable = false }) {
  if (!trx) return null;
  const store = profil || trx.profil_toko || {};
  const isThermal = paperSize === '58mm' || paperSize === '80mm';
  const isBatal = trx.status === 'BATAL';
  const divider = paperSize === '58mm' ? '--------------------------------' : '------------------------------------------';

  if (!isThermal) {
    // Formal A4 / A5 Invoice layout
    return (
      <div
        id={printable ? 'printable-receipt-root' : undefined}
        className="bg-white text-black p-6 border border-border-neutral mx-auto max-w-[700px] font-sans text-sm"
      >
        <div className="flex items-start justify-between border-b-2 border-black pb-3 mb-4">
          <div>
            <h2 className="text-lg font-bold uppercase tracking-tight">{store.nama_toko || 'Demo Koperasi'}</h2>
            {store.badan_hukum && <p className="text-xs text-gray-700">{store.badan_hukum}</p>}
            <p className="text-xs text-gray-700 mt-0.5">{store.alamat}</p>
            <p className="text-xs text-gray-700">Telp: {store.telepon}</p>
          </div>
          <div className="text-right">
            <div className="text-base font-bold uppercase">NOTA PENJUALAN</div>
            <div className="font-code-num text-xs font-bold mt-1">{trx.no_transaksi}</div>
            <div className="text-xs mt-0.5">{formatDateTimeID(trx.tanggal)}</div>
            <div className="flex gap-1.5 justify-end mt-1.5">
              {isSalinan && (
                <span className="border-2 border-black px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider">
                  SALINAN
                </span>
              )}
              {isBatal && (
                <span className="border-2 border-black px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider">
                  BATAL
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 text-xs mb-4">
          <div>
            <span className="text-gray-600">Pelanggan:</span>{' '}
            <strong className="text-black">{trx.pelanggan_nama || 'Umum'}</strong>
          </div>
          <div className="text-right">
            <span className="text-gray-600">Metode Bayar:</span>{' '}
            <strong className="text-black">{trx.metode_pembayaran || 'TUNAI'} (LUNAS)</strong>
          </div>
        </div>

        <table className="w-full border-collapse text-xs mb-4">
          <thead>
            <tr className="border-y border-black bg-gray-100">
              <th className="py-1.5 px-2 text-left">No</th>
              <th className="py-1.5 px-2 text-left">Nama Barang</th>
              <th className="py-1.5 px-2 text-right">Qty</th>
              <th className="py-1.5 px-2 text-center">Satuan</th>
              <th className="py-1.5 px-2 text-right">Harga</th>
              <th className="py-1.5 px-2 text-right">Subtotal</th>
            </tr>
          </thead>
          <tbody>
            {(trx.items || []).map((item, idx) => (
              <tr key={idx} className="border-b border-gray-300">
                <td className="py-1.5 px-2">{idx + 1}</td>
                <td className="py-1.5 px-2 font-medium">{item.nama_barang_snapshot || item.nama}</td>
                <td className="py-1.5 px-2 text-right font-code-num">{formatNum(item.qty)}</td>
                <td className="py-1.5 px-2 text-center">{item.satuan_snapshot || item.satuan}</td>
                <td className="py-1.5 px-2 text-right font-code-num">{formatRp(item.harga_jual)}</td>
                <td className="py-1.5 px-2 text-right font-code-num font-semibold">
                  {formatRp(item.pendapatan ?? item.qty * item.harga_jual)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="flex justify-end">
          <div className="w-64 text-xs space-y-1">
            <div className="flex justify-between font-bold text-sm border-t border-black pt-1.5">
              <span>TOTAL</span>
              <span className="font-code-num">{formatRp(trx.total)}</span>
            </div>
            <div className="flex justify-between">
              <span>Bayar ({trx.metode_pembayaran || 'TUNAI'})</span>
              <span className="font-code-num">{formatRp(trx.jumlah_bayar)}</span>
            </div>
            <div className="flex justify-between">
              <span>Kembalian</span>
              <span className="font-code-num">{formatRp(trx.kembalian)}</span>
            </div>
          </div>
        </div>

        {isBatal && trx.alasan_batal && (
          <div className="mt-3 p-2 border border-black text-xs">
            <strong>TRANSAKSI DIBATALKAN:</strong> {trx.alasan_batal}
          </div>
        )}

        <div className="mt-6 pt-3 border-t border-dashed border-gray-500 text-center text-xs whitespace-pre-line">
          {store.footer_nota || 'Terima kasih atas kunjungan Anda!'}
        </div>
      </div>
    );
  }

  // Thermal 58mm / 80mm monochrome receipt (DESIGN.md #7)
  const widthClass = paperSize === '58mm' ? 'w-[240px] text-[11px]' : 'w-[320px] text-[12px]';

  return (
    <div
      id={printable ? 'printable-receipt-root' : undefined}
      className={`bg-white text-black font-mono leading-snug p-3.5 border border-border-neutral mx-auto ${widthClass}`}
    >
      <div className="text-center">
        <div className="font-bold uppercase text-sm">{store.nama_toko || 'Demo Koperasi'}</div>
        {store.alamat && <div className="text-[10px] mt-0.5">{store.alamat}</div>}
        {store.telepon && <div className="text-[10px]">Telp: {store.telepon}</div>}
      </div>

      {(isSalinan || isBatal) && (
        <div className="flex items-center justify-center gap-2 my-1.5">
          {isSalinan && (
            <span className="border-2 border-black px-2 py-0.5 font-bold uppercase text-[11px]">
              SALINAN
            </span>
          )}
          {isBatal && (
            <span className="border-2 border-black px-2 py-0.5 font-bold uppercase text-[11px]">
              BATAL
            </span>
          )}
        </div>
      )}

      <div className="overflow-hidden whitespace-nowrap my-1">{divider}</div>

      <div className="text-[10px] space-y-0.5">
        <div className="flex justify-between">
          <span>No:</span>
          <span className="font-bold">{trx.no_transaksi}</span>
        </div>
        <div className="flex justify-between">
          <span>Tgl:</span>
          <span>{formatDateTimeID(trx.tanggal)}</span>
        </div>
        <div className="flex justify-between">
          <span>Plg:</span>
          <span className="truncate max-w-[160px] text-right">{trx.pelanggan_nama || 'Umum'}</span>
        </div>
        <div className="flex justify-between">
          <span>Bayar:</span>
          <span>{trx.metode_pembayaran || 'TUNAI'} (LUNAS)</span>
        </div>
      </div>

      <div className="overflow-hidden whitespace-nowrap my-1">{divider}</div>

      <div className="space-y-1.5">
        {(trx.items || []).map((item, idx) => {
          const sub = item.pendapatan ?? item.qty * item.harga_jual;
          return (
            <div key={idx}>
              <div className="font-semibold break-words">{item.nama_barang_snapshot || item.nama}</div>
              <div className="flex justify-between text-[11px]">
                <span>
                  {formatNum(item.qty)} {item.satuan_snapshot || item.satuan} x {formatNum(item.harga_jual)}
                </span>
                <span className="font-semibold">{formatRp(sub)}</span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="overflow-hidden whitespace-nowrap my-1">{divider}</div>

      <div className="space-y-0.5">
        <div className="flex justify-between font-bold text-[13px]">
          <span>TOTAL</span>
          <span>{formatRp(trx.total)}</span>
        </div>
        <div className="flex justify-between text-[11px]">
          <span>{trx.metode_pembayaran || 'TUNAI'}</span>
          <span>{formatRp(trx.jumlah_bayar)}</span>
        </div>
        <div className="flex justify-between text-[11px]">
          <span>KEMBALI</span>
          <span>{formatRp(trx.kembalian)}</span>
        </div>
      </div>

      <div className="overflow-hidden whitespace-nowrap my-1">{divider}</div>

      {isBatal && (
        <div className="text-center font-bold border border-black py-1 my-1 text-[10px]">
          *** NOTA DIBATALKAN (VOID) ***
        </div>
      )}

      <div className="text-center text-[10px] whitespace-pre-line mt-1.5">
        {store.footer_nota || 'Terima kasih atas kunjungan Anda!'}
      </div>
    </div>
  );
}

export function ReceiptPrintPortal({ active, trx, profil, paperSize = '80mm', isSalinan = false }) {
  if (!active || !trx || typeof document === 'undefined') return null;
  return createPortal(
    <div className="print-receipt-portal">
      <ReceiptDocument
        trx={trx}
        profil={profil}
        paperSize={paperSize}
        isSalinan={isSalinan}
        printable
      />
    </div>,
    document.body
  );
}

export default function ReceiptModal({ open, onClose, transaksi, profilToko, autoPrint = false, onPrinted }) {
  const [paperSize, setPaperSize] = useState(profilToko?.ukuran_kertas_default || '80mm');
  const [cetakCount, setCetakCount] = useState(transaksi?.cetak_count || 0);

  useEffect(() => {
    if (profilToko?.ukuran_kertas_default) setPaperSize(profilToko.ukuran_kertas_default);
  }, [profilToko?.ukuran_kertas_default]);

  useEffect(() => {
    setCetakCount(transaksi?.cetak_count || 0);
  }, [transaksi?.id, transaksi?.cetak_count]);

  const isSalinan = cetakCount >= 1;

  const handlePrint = async () => {
    let nextCount = cetakCount;
    if (transaksi?.id) {
      try {
        const res = await apiRequest(`/barang-keluar/${transaksi.id}/print`, { method: 'POST' });
        nextCount = res.cetak_count;
      } catch {
        // proceed with browser print even if count update fails
      }
    }

    document.body.classList.add('printing-receipt', `receipt-${paperSize}`);
    setTimeout(() => {
      window.print();
      setTimeout(() => {
        document.body.classList.remove('printing-receipt', 'receipt-58mm', 'receipt-80mm', 'receipt-A4', 'receipt-A5');
        setCetakCount(nextCount);
        onPrinted?.(nextCount);
      }, 300);
    }, 80);
  };

  useEffect(() => {
    if (open && autoPrint && transaksi) {
      const t = setTimeout(() => handlePrint(), 250);
      return () => clearTimeout(t);
    }
  }, [open, autoPrint, transaksi?.id]);

  return (
    <>
      <ReceiptPrintPortal
        active={open && Boolean(transaksi)}
        trx={transaksi}
        profil={profilToko}
        paperSize={paperSize}
        isSalinan={isSalinan}
      />
      <Modal
        open={open}
        onClose={onClose}
        title={`Cetak Nota Penjualan — ${transaksi?.no_transaksi || ''}`}
        subtitle="Pratinjau struk pelanggan (tanpa HPP/margin sesuai PRD F-NOTA-05)"
        maxWidth="max-w-3xl"
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={onClose}>
              Tutup
            </button>
            <button type="button" className="btn-dark" onClick={handlePrint}>
              <span className="material-symbols-outlined text-[18px]">print</span>
              Cetak / Simpan PDF ({paperSize})
            </button>
          </>
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4 pb-3 border-b border-border-neutral">
          <div className="flex items-center gap-1.5">
            {['58mm', '80mm', 'A4', 'A5'].map((size) => (
              <button
                key={size}
                type="button"
                onClick={() => setPaperSize(size)}
                className={`px-3 py-1.5 text-xs font-semibold rounded border transition ${
                  paperSize === size
                    ? 'bg-primary text-white border-primary'
                    : 'bg-surface-white text-text-primary border-border-neutral hover:bg-surface-container-low'
                }`}
              >
                {size === '58mm'
                  ? 'Thermal 58 mm'
                  : size === '80mm'
                  ? 'Thermal 80 mm'
                  : `Kertas ${size}`}
              </button>
            ))}
          </div>
          <div className="text-xs text-text-muted">
            Status cetak:{' '}
            <strong className="text-text-primary">
              {isSalinan ? `Cetak Ulang (SALINAN #${cetakCount})` : 'Nota Asli (Cetakan Pertama)'}
            </strong>
          </div>
        </div>

        <div className="bg-canvas-bg p-4 rounded border border-border-neutral overflow-x-auto">
          <ReceiptDocument
            trx={transaksi}
            profil={profilToko}
            paperSize={paperSize}
            isSalinan={isSalinan}
            printable={false}
          />
        </div>
      </Modal>
    </>
  );
}
