import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  buildCashflowTrend,
  calculateFinancialSummary,
  formatDateID,
  formatIDR,
  formatKaleng,
  formatShortIDR,
  getTodayISO,
  type CashflowTrendPoint,
} from './format';
import {
  COFFEE_TYPE_LABELS,
  EXPENSE_CATEGORY_LABELS,
  type DistributionBatch,
  type Estate,
  type ExpenseRecord,
  type HarvestRecord,
  type Shareholder,
} from '../types/treasury';

const CHART_COLORS = [
  '#065f46', // emerald-800
  '#334155', // slate-700
  '#059669', // emerald-600
  '#d97706', // amber-600
  '#475569', // slate-600
  '#0f766e', // teal-700
];

type JsPdfWithAutoTable = jsPDF & {
  lastAutoTable?: { finalY: number };
};

function createHiDpiCanvas(width: number, height: number, scale = 2.5) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  return { canvas, ctx };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function renderAllocationChartPng(
  totalRevenue: number,
  nonGuardExpenses: number,
  netHarvestResult: number,
  effectiveGuardCost: number,
  distributableProfit: number
): string {
  const W = 760;
  const H = 195;
  const { canvas, ctx } = createHiDpiCanvas(W, H);

  // Outer card frame
  drawRoundedRect(ctx, 1, 1, W - 2, H - 2, 10);
  ctx.fillStyle = '#f8fafc';
  ctx.fill();
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Header
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('Diagram Alur Pembagian Hasil Panen Kopi', 18, 26);

  ctx.fillStyle = '#64748b';
  ctx.font = '11px sans-serif';
  ctx.fillText('Proporsi dari Pendapatan Kotor hingga Bagian Pemegang Saham', 18, 43);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 12px monospace';
  ctx.textAlign = 'right';
  ctx.fillText(`Total: ${formatIDR(totalRevenue)}`, W - 18, 28);
  ctx.textAlign = 'left';

  // Stacked allocation bar
  const barX = 18;
  const barY = 58;
  const barW = W - 36;
  const barH = 26;
  const base = Math.max(1, totalRevenue, nonGuardExpenses + effectiveGuardCost + distributableProfit);

  drawRoundedRect(ctx, barX, barY, barW, barH, 6);
  ctx.fillStyle = '#e2e8f0';
  ctx.fill();

  ctx.save();
  drawRoundedRect(ctx, barX, barY, barW, barH, 6);
  ctx.clip();

  const wNonGuard = (nonGuardExpenses / base) * barW;
  const wGuard = (effectiveGuardCost / base) * barW;
  const wOwner = Math.max(0, barW - wNonGuard - wGuard);

  let curX = barX;
  if (wNonGuard > 0) {
    ctx.fillStyle = '#475569';
    ctx.fillRect(curX, barY, wNonGuard, barH);
    curX += wNonGuard;
  }
  if (wGuard > 0) {
    ctx.fillStyle = '#d97706';
    ctx.fillRect(curX, barY, wGuard, barH);
    curX += wGuard;
  }
  if (wOwner > 0 && distributableProfit > 0) {
    ctx.fillStyle = '#065f46';
    ctx.fillRect(curX, barY, wOwner, barH);
  }
  ctx.restore();

  // 3 summary legend boxes
  const boxes = [
    {
      color: '#475569',
      title: 'Biaya Petik & Operasional',
      value: formatIDR(nonGuardExpenses),
      sub:
        totalRevenue > 0
          ? `${((nonGuardExpenses / totalRevenue) * 100).toFixed(1)}% dari pendapatan`
          : '0%',
      valColor: '#0f172a',
    },
    {
      color: '#d97706',
      title: 'Upah Jaga Kebun (Bagi 2)',
      value: formatIDR(effectiveGuardCost),
      sub: `50% hasil bersih (${formatIDR(netHarvestResult)})`,
      valColor: '#0f172a',
    },
    {
      color: '#065f46',
      title: 'Bagian Pemegang Saham',
      value: formatIDR(distributableProfit),
      sub:
        totalRevenue > 0
          ? `${((distributableProfit / totalRevenue) * 100).toFixed(1)}% dari pendapatan`
          : '0%',
      valColor: '#065f46',
    },
  ];

  const boxW = (W - 36 - 24) / 3;
  const boxY = 98;
  const boxH = 80;

  boxes.forEach((b, idx) => {
    const bx = 18 + idx * (boxW + 12);
    drawRoundedRect(ctx, bx, boxY, boxW, boxH, 8);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = b.color;
    ctx.fillRect(bx + 12, boxY + 14, 10, 10);

    ctx.fillStyle = '#475569';
    ctx.font = '11px sans-serif';
    ctx.fillText(b.title, bx + 28, boxY + 23);

    ctx.fillStyle = b.valColor;
    ctx.font = 'bold 14px monospace';
    ctx.fillText(b.value, bx + 12, boxY + 47);

    ctx.fillStyle = '#64748b';
    ctx.font = '10px sans-serif';
    ctx.fillText(b.sub, bx + 12, boxY + 65);
  });

  return canvas.toDataURL('image/png');
}

function renderTrendChartPng(trend: CashflowTrendPoint[]): string {
  const W = 760;
  const H = 250;
  const { canvas, ctx } = createHiDpiCanvas(W, H);

  drawRoundedRect(ctx, 1, 1, W - 2, H - 2, 10);
  ctx.fillStyle = '#f8fafc';
  ctx.fill();
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('Grafik Tren Pendapatan Panen & Pengeluaran Kas', 18, 26);

  ctx.fillStyle = '#64748b';
  ctx.font = '11px sans-serif';
  ctx.fillText('Perbandingan arus kas per tanggal/periode beserta volume kaleng', 18, 43);

  // Legend
  ctx.fillStyle = '#065f46';
  ctx.fillRect(W - 220, 17, 10, 10);
  ctx.fillStyle = '#334155';
  ctx.font = '11px sans-serif';
  ctx.fillText('Pendapatan', W - 204, 26);

  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(W - 125, 17, 10, 10);
  ctx.fillStyle = '#334155';
  ctx.fillText('Pengeluaran', W - 109, 26);

  // Inner plot box
  const plotX = 18;
  const plotY = 56;
  const plotW = W - 36;
  const plotH = 178;
  drawRoundedRect(ctx, plotX, plotY, plotW, plotH, 8);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#e2e8f0';
  ctx.stroke();

  if (trend.length === 0) {
    ctx.fillStyle = '#64748b';
    ctx.font = '12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Belum ada data transaksi panen atau pengeluaran pada periode ini.', W / 2, plotY + plotH / 2);
    return canvas.toDataURL('image/png');
  }

  const maxVal = Math.max(1, ...trend.map((t) => Math.max(t.revenue, t.expenses)));
  const axisLeft = plotX + 74;
  const axisRight = plotX + plotW - 18;
  const chartBottom = plotY + plotH - 36;
  const chartTop = plotY + 18;
  const chartHeight = chartBottom - chartTop;

  // Gridlines
  for (let i = 0; i <= 4; i++) {
    const ratio = i / 4;
    const y = chartBottom - ratio * chartHeight;
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(axisLeft, y);
    ctx.lineTo(axisRight, y);
    ctx.stroke();

    ctx.fillStyle = '#64748b';
    ctx.font = '10px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(formatShortIDR(maxVal * ratio), axisLeft - 8, y + 3);
  }

  const visibleTrend = trend.slice(-14);
  const slotW = (axisRight - axisLeft) / visibleTrend.length;
  const barW = Math.min(24, Math.max(8, slotW * 0.28));

  visibleTrend.forEach((pt, idx) => {
    const cx = axisLeft + idx * slotW + slotW / 2;
    const revH = (pt.revenue / maxVal) * chartHeight;
    const expH = (pt.expenses / maxVal) * chartHeight;

    if (pt.revenue > 0) {
      drawRoundedRect(ctx, cx - barW - 2, chartBottom - Math.max(2, revH), barW, Math.max(2, revH), 2);
      ctx.fillStyle = '#065f46';
      ctx.fill();
    }
    if (pt.expenses > 0) {
      drawRoundedRect(ctx, cx + 2, chartBottom - Math.max(2, expH), barW, Math.max(2, expH), 2);
      ctx.fillStyle = '#b91c1c';
      ctx.fill();
    }

    ctx.fillStyle = '#334155';
    ctx.font = '10px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(pt.label, cx, chartBottom + 15);

    if (pt.cans > 0) {
      ctx.fillStyle = '#065f46';
      ctx.font = '9.5px monospace';
      ctx.fillText(`${pt.cans} klg`, cx, chartBottom + 28);
    }
  });

  return canvas.toDataURL('image/png');
}

function renderShareholderAndExpenseChartPng(
  shareholderEntitlements: { shareholder: Shareholder; entitledAmount: number }[],
  expenseByCategory: { label: string; amount: number; sharePct: number; category: string }[]
): string {
  const W = 760;
  const H = 240;
  const { canvas, ctx } = createHiDpiCanvas(W, H);

  const leftW = 372;
  const rightW = 372;

  // Left Card: Shareholder Donut
  drawRoundedRect(ctx, 1, 1, leftW, H - 2, 10);
  ctx.fillStyle = '#f8fafc';
  ctx.fill();
  ctx.strokeStyle = '#e2e8f0';
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 12.5px sans-serif';
  ctx.fillText('Diagram Porsi Bagi Hasil Saham', 16, 25);
  ctx.fillStyle = '#64748b';
  ctx.font = '10.5px sans-serif';
  ctx.fillText('Distribusi 50% laba bersih bagian pemilik', 16, 41);

  drawRoundedRect(ctx, 14, 52, leftW - 28, H - 66, 8);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#e2e8f0';
  ctx.stroke();

  const totalPct = shareholderEntitlements.reduce(
    (s, item) => s + item.shareholder.sharePercent,
    0
  );

  if (shareholderEntitlements.length === 0) {
    ctx.fillStyle = '#64748b';
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Belum ada pemegang saham aktif.', leftW / 2, 140);
    ctx.textAlign = 'left';
  } else {
    const cx = 86;
    const cy = 142;
    const radius = 48;
    const ringW = 16;

    // Track ring
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = ringW;
    ctx.stroke();

    let startAngle = -Math.PI / 2;
    shareholderEntitlements.forEach((item, idx) => {
      const ratio = totalPct > 0 ? item.shareholder.sharePercent / totalPct : 0;
      const sweep = ratio * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, startAngle, startAngle + sweep);
      ctx.strokeStyle = CHART_COLORS[idx % CHART_COLORS.length];
      ctx.lineWidth = ringW;
      ctx.stroke();
      startAngle += sweep;
    });

    ctx.fillStyle = '#64748b';
    ctx.font = '9.5px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Total Porsi', cx, cy - 3);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 13px monospace';
    ctx.fillText(`${totalPct.toFixed(0)}%`, cx, cy + 13);
    ctx.textAlign = 'left';

    // Legend rows
    const legendX = 154;
    let legendY = 82;
    shareholderEntitlements.slice(0, 5).forEach((item, idx) => {
      const color = CHART_COLORS[idx % CHART_COLORS.length];
      ctx.fillStyle = color;
      ctx.fillRect(legendX, legendY - 8, 9, 9);

      ctx.fillStyle = '#1e293b';
      ctx.font = 'bold 10.5px sans-serif';
      const label =
        item.shareholder.name.length > 18
          ? item.shareholder.name.slice(0, 17) + '…'
          : item.shareholder.name;
      ctx.fillText(label, legendX + 14, legendY);

      ctx.fillStyle = '#475569';
      ctx.font = '10px monospace';
      ctx.fillText(
        `${item.shareholder.sharePercent.toFixed(1)}% · ${formatShortIDR(item.entitledAmount)}`,
        legendX + 14,
        legendY + 13
      );
      legendY += 30;
    });
  }

  // Right Card: Expense & Guard Composition Bars
  const rx = leftW + 16;
  drawRoundedRect(ctx, rx, 1, rightW - 2, H - 2, 10);
  ctx.fillStyle = '#f8fafc';
  ctx.fill();
  ctx.strokeStyle = '#e2e8f0';
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 12.5px sans-serif';
  ctx.fillText('Komposisi Biaya & Upah Jaga Kebun', rx + 16, 25);
  ctx.fillStyle = '#64748b';
  ctx.font = '10.5px sans-serif';
  ctx.fillText('Rincian pos pengeluaran dan porsi bagi 2', rx + 16, 41);

  drawRoundedRect(ctx, rx + 14, 52, rightW - 30, H - 66, 8);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#e2e8f0';
  ctx.stroke();

  const nonZeroCats = expenseByCategory.filter((c) => c.amount > 0).slice(0, 5);
  if (nonZeroCats.length === 0) {
    ctx.fillStyle = '#64748b';
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Belum ada pos pengeluaran tercatat.', rx + rightW / 2, 140);
    ctx.textAlign = 'left';
  } else {
    let rowY = 74;
    const barMaxW = rightW - 60;
    nonZeroCats.forEach((cat) => {
      ctx.fillStyle = '#334155';
      ctx.font = '10.5px sans-serif';
      const lbl = cat.label.length > 26 ? cat.label.slice(0, 25) + '…' : cat.label;
      ctx.fillText(lbl, rx + 26, rowY);

      ctx.fillStyle = '#0f172a';
      ctx.font = '10px monospace';
      ctx.textAlign = 'right';
      ctx.fillText(
        `${cat.sharePct.toFixed(0)}% · ${formatShortIDR(cat.amount)}`,
        rx + rightW - 28,
        rowY
      );
      ctx.textAlign = 'left';

      drawRoundedRect(ctx, rx + 26, rowY + 6, barMaxW, 7, 3.5);
      ctx.fillStyle = '#e2e8f0';
      ctx.fill();

      const fillW = Math.max(4, (Math.min(100, cat.sharePct) / 100) * barMaxW);
      drawRoundedRect(ctx, rx + 26, rowY + 6, fillW, 7, 3.5);
      ctx.fillStyle = cat.category === 'upah_jaga_kebun' ? '#d97706' : '#334155';
      ctx.fill();

      rowY += 32;
    });
  }

  return canvas.toDataURL('image/png');
}

export interface ExportPdfParams {
  estate: Estate;
  periodLabel: string;
  harvests: HarvestRecord[];
  expenses: ExpenseRecord[];
  shareholders: Shareholder[];
  distributions: DistributionBatch[];
}

export function exportFinancialRecapPDF({
  estate,
  periodLabel,
  harvests,
  expenses,
  shareholders,
  distributions,
}: ExportPdfParams): void {
  const summary = calculateFinancialSummary(harvests, expenses, shareholders);
  const trend = buildCashflowTrend(harvests, expenses);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  }) as JsPdfWithAutoTable;

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;

  // Header Banner
  doc.setFillColor(6, 95, 70); // emerald-800
  doc.rect(0, 0, pageWidth, 26, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('Kebunku — Rekapan Keuangan & Bagi Hasil Kebun Kopi', marginX, 11);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(
    `${estate.name} · ${estate.location || 'Indonesia'} · Luas ${estate.areaHa} Ha`,
    marginX,
    17
  );
  doc.text(
    `Periode: ${periodLabel} · Dicetak: ${formatDateID(getTodayISO())} · Bendahara: ${estate.ownerEmail}`,
    marginX,
    22
  );

  let y = 33;

  // 4 KPI Cards
  const kpiGap = 3.5;
  const kpiW = (contentWidth - kpiGap * 3) / 4;
  const kpiH = 20;
  const kpis = [
    {
      label: 'Pendapatan Panen',
      value: formatIDR(summary.totalRevenue),
      sub: `${formatKaleng(summary.totalCans)} · ${formatIDR(summary.avgPricePerCan)}/klg`,
      accent: [15, 23, 42] as [number, number, number],
    },
    {
      label: 'Hasil Panen Bersih',
      value: formatIDR(summary.netHarvestResult),
      sub: `Biaya kebun ${formatIDR(summary.nonGuardExpenses)}`,
      accent: [15, 23, 42] as [number, number, number],
    },
    {
      label: 'Jaga Kebun (Bagi 2)',
      value: formatIDR(summary.effectiveGuardCost),
      sub: `Terbayar ${formatIDR(summary.guardPaidExpenses)}`,
      accent: [180, 83, 9] as [number, number, number],
    },
    {
      label: 'Laba Pemegang Saham',
      value: formatIDR(summary.netProfit),
      sub: `Margin ${summary.profitMarginPct.toFixed(1)}%`,
      accent: [6, 95, 70] as [number, number, number],
    },
  ];

  kpis.forEach((k, idx) => {
    const kx = marginX + idx * (kpiW + kpiGap);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(kx, y, kpiW, kpiH, 2, 2, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(k.label, kx + 3, y + 5.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(k.accent[0], k.accent[1], k.accent[2]);
    doc.text(k.value, kx + 3, y + 12);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(100, 116, 139);
    doc.text(k.sub, kx + 3, y + 17);
  });

  y += kpiH + 6;

  // Diagram 1: Allocation Bar
  const allocPng = renderAllocationChartPng(
    summary.totalRevenue,
    summary.nonGuardExpenses,
    summary.netHarvestResult,
    summary.effectiveGuardCost,
    summary.distributableProfit
  );
  const allocH = (contentWidth * 195) / 760;
  doc.addImage(allocPng, 'PNG', marginX, y, contentWidth, allocH);
  y += allocH + 5;

  // Diagram 2: Trend Chart
  const trendPng = renderTrendChartPng(trend);
  const trendH = (contentWidth * 250) / 760;
  doc.addImage(trendPng, 'PNG', marginX, y, contentWidth, trendH);
  y += trendH + 5;

  // Diagram 3: Shareholder Donut + Expense Breakdown
  const donutPng = renderShareholderAndExpenseChartPng(
    summary.shareholderEntitlements,
    summary.expenseByCategory
  );
  const donutH = (contentWidth * 240) / 760;
  if (y + donutH > pageHeight - 16) {
    doc.addPage();
    y = 16;
  }
  doc.addImage(donutPng, 'PNG', marginX, y, contentWidth, donutH);
  y += donutH + 7;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageHeight - 18) {
      doc.addPage();
      y = 16;
    }
  };

  // Section 01: Income Statement Table
  ensureSpace(55);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('01. Laporan Laba Rugi & Pembagian Hasil', marginX, y);
  y += 2.5;

  const incomeRows: (string | number)[][] = [
    [
      `Pendapatan Penjualan Kopi (${harvests.length} pengiriman · ${formatKaleng(summary.totalCans)})`,
      formatIDR(summary.totalRevenue),
    ],
    ...summary.expenseByCategory
      .filter((c) => c.category !== 'upah_jaga_kebun' && c.amount > 0)
      .map((c) => [`   - ${c.label}`, `(${formatIDR(c.amount)})`]),
    ['Subtotal Biaya Petik & Operasional Kebun', `(${formatIDR(summary.nonGuardExpenses)})`],
    ['Hasil Panen Bersih (Sebelum Bagi 2)', formatIDR(summary.netHarvestResult)],
    [
      `Upah Jaga Kebun (Bagi 2 / 50% Hasil Bersih · Terbayar ${formatIDR(summary.guardPaidExpenses)})`,
      `(${formatIDR(summary.effectiveGuardCost)})`,
    ],
    ['Laba / (Rugi) Bersih Bagian Pemegang Saham', formatIDR(summary.netProfit)],
  ];

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    head: [['Pos Keuangan', 'Nilai (IDR)']],
    body: incomeRows,
    theme: 'grid',
    headStyles: { fillColor: [6, 95, 70], textColor: 255, fontSize: 8.5 },
    styles: { fontSize: 8.5, cellPadding: 2.5, textColor: [30, 41, 59] },
    columnStyles: {
      1: { halign: 'right', fontStyle: 'bold' },
    },
    didParseCell(data) {
      if (data.section === 'body') {
        const lastIdx = incomeRows.length - 1;
        if (data.row.index === lastIdx) {
          data.cell.styles.fillColor = [236, 253, 245];
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.textColor = [6, 95, 70];
        } else if (data.row.index === incomeRows.length - 3) {
          data.cell.styles.fillColor = [248, 250, 252];
          data.cell.styles.fontStyle = 'bold';
        }
      }
    },
  });

  y = (doc.lastAutoTable?.finalY ?? y) + 8;

  // Section 02: Shareholders Entitlement Table
  ensureSpace(45);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('02. Transparansi Hak Bagi Hasil Pemegang Saham', marginX, y);
  y += 2.5;

  const shRows =
    summary.shareholderEntitlements.length > 0
      ? [
          ...summary.shareholderEntitlements.map(({ shareholder, entitledAmount }) => [
            shareholder.name,
            `${shareholder.roleLabel || 'Pemegang Saham'}${shareholder.bankInfo ? ` · ${shareholder.bankInfo}` : ''}`,
            formatIDR(shareholder.initialCapital),
            `${shareholder.sharePercent.toFixed(1)}%`,
            formatIDR(entitledAmount),
          ]),
          [
            'Total Alokasi Saham Aktif',
            '',
            '',
            `${summary.totalAllocatedPct.toFixed(1)}%`,
            formatIDR(
              summary.shareholderEntitlements.reduce((s, i) => s + i.entitledAmount, 0)
            ),
          ],
        ]
      : [['Belum ada pemegang saham aktif terdaftar', '-', '-', '0%', 'Rp 0']];

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    head: [['Pemegang Saham', 'Peran & Rekening', 'Modal Awal', 'Porsi', 'Hak Bagi Hasil']],
    body: shRows,
    theme: 'grid',
    headStyles: { fillColor: [51, 65, 85], textColor: 255, fontSize: 8 },
    styles: { fontSize: 8, cellPadding: 2.3, textColor: [30, 41, 59] },
    columnStyles: {
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right', fontStyle: 'bold' },
    },
  });

  y = (doc.lastAutoTable?.finalY ?? y) + 8;

  // Section 03: Harvest Recap Table
  ensureSpace(45);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`03. Rekapan Detail Panen Kopi (${harvests.length} Transaksi)`, marginX, y);
  y += 2.5;

  const harvestRows =
    harvests.length > 0
      ? harvests.map((h) => [
          formatDateID(h.date),
          COFFEE_TYPE_LABELS[h.coffeeType || 'kopi_merah'],
          `${h.millName}${h.ticketNumber ? ` (${h.ticketNumber})` : ''}`,
          formatKaleng(h.canCount || 0),
          h.pricePerKg > 0 ? formatIDR(h.pricePerKg) : '-',
          h.canCount && h.wagePerCan ? formatIDR(h.canCount * h.wagePerCan) : '-',
          formatIDR(h.totalRevenue),
          h.status === 'verified' ? 'Lunas' : 'Menunggu',
        ])
      : [['-', 'Belum ada transaksi panen kopi', '-', '-', '-', '-', '-', '-']];

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    head: [
      ['Tanggal', 'Jenis Kopi', 'Pembeli / Nota', 'Kaleng', 'Harga/Klg', 'Upah Petik', 'Pendapatan', 'Status'],
    ],
    body: harvestRows,
    theme: 'striped',
    headStyles: { fillColor: [6, 95, 70], textColor: 255, fontSize: 7.5 },
    styles: { fontSize: 7.5, cellPadding: 2, textColor: [30, 41, 59] },
    columnStyles: {
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right', fontStyle: 'bold' },
    },
  });

  y = (doc.lastAutoTable?.finalY ?? y) + 8;

  // Section 04: Expenses Recap Table
  ensureSpace(45);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`04. Rekapan Detail Pengeluaran Kas & Upah (${expenses.length} Transaksi)`, marginX, y);
  y += 2.5;

  const expenseRows =
    expenses.length > 0
      ? expenses.map((e) => [
          formatDateID(e.date),
          EXPENSE_CATEGORY_LABELS[e.category],
          e.description,
          e.recipient || '-',
          e.canCount && e.ratePerCan ? `${e.canCount} klg × ${formatIDR(e.ratePerCan)}` : e.receiptRef || '-',
          formatIDR(e.amount),
        ])
      : [['-', '-', 'Belum ada catatan pengeluaran', '-', '-', 'Rp 0']];

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    head: [['Tanggal', 'Kategori', 'Uraian', 'Penerima', 'Rincian / Nota', 'Nominal']],
    body: expenseRows,
    theme: 'striped',
    headStyles: { fillColor: [51, 65, 85], textColor: 255, fontSize: 7.5 },
    styles: { fontSize: 7.5, cellPadding: 2, textColor: [30, 41, 59] },
    columnStyles: {
      5: { halign: 'right', fontStyle: 'bold' },
    },
  });

  y = (doc.lastAutoTable?.finalY ?? y) + 8;

  // Section 05: Distribution History (if any)
  if (distributions.length > 0) {
    ensureSpace(40);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(15, 23, 42);
    doc.text('05. Riwayat Tutup Buku & Pencairan Bagi Hasil', marginX, y);
    y += 2.5;

    autoTable(doc, {
      startY: y,
      margin: { left: marginX, right: marginX },
      head: [['Periode', 'Rentang Tanggal', 'Volume Kopi', 'Pendapatan', 'Biaya & Jaga', 'Dibagikan', 'Status']],
      body: distributions.map((d) => [
        d.periodLabel,
        `${formatDateID(d.startDate)} – ${formatDateID(d.endDate)}`,
        formatKaleng(d.totalHarvestKg),
        formatIDR(d.totalRevenue),
        formatIDR(d.totalExpenses),
        formatIDR(d.distributedAmount),
        d.status === 'settled' ? 'Terkunci' : 'Proses',
      ]),
      theme: 'grid',
      headStyles: { fillColor: [51, 65, 85], textColor: 255, fontSize: 7.5 },
      styles: { fontSize: 7.5, cellPadding: 2, textColor: [30, 41, 59] },
      columnStyles: {
        2: { halign: 'right' },
        3: { halign: 'right' },
        4: { halign: 'right' },
        5: { halign: 'right', fontStyle: 'bold' },
      },
    });
  }

  // Page numbers & audit footer on every page
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(226, 232, 240);
    doc.line(marginX, pageHeight - 12, pageWidth - marginX, pageHeight - 12);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Kebunku · Laporan Rekapan Transparan ${estate.name} · ID Kebun: ${estate.id}`,
      marginX,
      pageHeight - 7
    );
    doc.text(`Halaman ${i} dari ${totalPages}`, pageWidth - marginX, pageHeight - 7, {
      align: 'right',
    });
  }

  const slug = estate.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  doc.save(`rekapan-kebunku-${slug || 'kebun-kopi'}-${getTodayISO()}.pdf`);
}
