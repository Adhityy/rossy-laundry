"use client";
import { useEffect, useMemo, useState } from "react";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import { Download, ShieldAlert } from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
  Legend,
} from "recharts";
import ExcelJS from "exceljs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ORDER_STATUSES } from "@/lib/data";
import { formatCurrency } from "@/lib/utils";
import { belongsToPeriod, jakartaDateAsUtc, jakartaDateParts } from "@/lib/business";
import type { Order } from "@/lib/types";

type Expense = {
  id: string;
  description: string;
  amount: number;
  category: string;
  date: string;
};

const SELESAI_KEY = ORDER_STATUSES.find((s) => s.label === "Selesai")?.key ?? "SELESAI";

const EXPENSE_CATEGORIES = [
  { value: "BAHAN", label: "Bahan (detergen, pewangi)" },
  { value: "GAJI", label: "Gaji karyawan" },
  { value: "OPERASIONAL", label: "Operasional (listrik, air, sewa)" },
  { value: "LAINNYA", label: "Lainnya" },
];

const CATEGORY_LABELS: Record<string, string> = {
  BAHAN: "Bahan (detergen, pewangi)",
  GAJI: "Gaji karyawan",
  OPERASIONAL: "Operasional (listrik, air, sewa)",
  LAINNYA: "Lainnya",
};

const inputBase =
  "h-9 rounded-md border border-input bg-transparent px-2.5 text-sm " +
  "focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50";

export default function ReportsPage() {
  const { data: session, status } = useSession();
  const isOwner = (session?.user as any)?.role === "OWNER";

  const [orders, setOrders] = useState<Order[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [periodType, setPeriodType] = useState<"month" | "year">("month");
  const [selectedYear, setSelectedYear] = useState(() => jakartaDateParts(new Date()).year);
  const [selectedMonth, setSelectedMonth] = useState(() => jakartaDateParts(new Date()).month);

  // 1. Ambil Data HANYA JIKA Owner
  useEffect(() => {
    if (status === "authenticated" && isOwner) {
      Promise.all([
        fetch("/api/orders/admin").then((r) => r.json()),
        fetch("/api/admin/expenses").then((r) => r.json()),
      ])
        .then(([ordersData, expensesData]) => {
          setOrders(Array.isArray(ordersData) ? (ordersData as Order[]) : []);
          setExpenses(Array.isArray(expensesData) ? (expensesData as Expense[]) : []);
        })
        .catch(() => toast.error("Gagal memuat data"))
        .finally(() => setLoading(false));
    } else if (status === "unauthenticated" || (status === "authenticated" && !isOwner)) {
      setLoading(false);
    }
  }, [status, isOwner]);

  const pesananSelesai = useMemo(
    () => orders.filter((o) => o.status === SELESAI_KEY),
    [orders]
  );

  const availableYears = useMemo(() => {
    const years = new Set<number>([jakartaDateParts(new Date()).year]);
    orders.forEach((order) => years.add(jakartaDateParts(order.createdAt).year));
    expenses.forEach((expense) => years.add(jakartaDateParts(expense.date).year));
    return Array.from(years).sort((a, b) => b - a);
  }, [orders, expenses]);

  const months = useMemo(
    () =>
      Array.from({ length: 12 }, (_, month) => ({
        value: month,
        label: new Date(selectedYear, month, 1).toLocaleDateString("id-ID", { month: "long" }),
      })),
    [selectedYear]
  );

  const periodIncomeOrders = useMemo(
    () =>
      pesananSelesai.filter((order) => {
        return (
          belongsToPeriod(order.createdAt, {
            year: selectedYear,
            ...(periodType === "month" ? { month: selectedMonth } : {}),
          })
        );
      }),
    [pesananSelesai, periodType, selectedMonth, selectedYear]
  );

  const periodExpenses = useMemo(
    () =>
      expenses.filter((expense) => {
        return (
          belongsToPeriod(expense.date, {
            year: selectedYear,
            ...(periodType === "month" ? { month: selectedMonth } : {}),
          })
        );
      }),
    [expenses, periodType, selectedMonth, selectedYear]
  );

  const pendapatanPeriode = useMemo(() => {
    const daysInMonth = new Date(selectedYear, selectedMonth + 1, 0).getDate();
    const periodCount = periodType === "year" ? 12 : daysInMonth;
    const data = Array.from({ length: periodCount }, (_, index) => ({
      key: index,
      label:
        periodType === "year"
          ? months[index].label.slice(0, 3)
          : String(index + 1),
      income: 0,
      expense: 0,
      profit: 0,
    }));

    periodIncomeOrders.forEach((order) => {
      const { month, day } = jakartaDateParts(order.createdAt);
      const index = periodType === "year" ? month : day - 1;
      data[index].income += order.total - (order.refundedAmount ?? 0);
    });
    periodExpenses.forEach((expense) => {
      const { month, day } = jakartaDateParts(expense.date);
      const index = periodType === "year" ? month : day - 1;
      data[index].expense += expense.amount;
    });
    data.forEach((row) => {
      row.profit = row.income - row.expense;
    });
    return data;
  }, [months, periodExpenses, periodIncomeOrders, periodType, selectedMonth, selectedYear]);

  const pengeluaranPerKategoriPerBulan = useMemo(() => {
    return months.map((month) => {
      const row: Record<string, string | number> = { label: month.label.slice(0, 3) };
      EXPENSE_CATEGORIES.forEach(({ value }) => {
        row[value] = expenses
          .filter((expense) => {
            return belongsToPeriod(expense.date, { year: selectedYear, month: month.value }) && expense.category === value;
          })
          .reduce((sum, expense) => sum + expense.amount, 0);
      });
      return row;
    });
  }, [expenses, months, selectedYear]);

  const pengeluaranPerKategoriPeriode = useMemo(
    () =>
      EXPENSE_CATEGORIES.map(({ value, label }) => ({
        category: label,
        amount: periodExpenses
          .filter((expense) => expense.category === value)
          .reduce((sum, expense) => sum + expense.amount, 0),
      })),
    [periodExpenses]
  );

  const totalPendapatanPeriode = periodIncomeOrders.reduce(
    (sum, order) => sum + order.total - (order.refundedAmount ?? 0),
    0
  );
  const totalPengeluaranPeriode = periodExpenses.reduce((sum, expense) => sum + expense.amount, 0);
  const labaRugi = totalPendapatanPeriode - totalPengeluaranPeriode;

  async function exportReport() {
    const periodLabel =
      periodType === "year"
        ? String(selectedYear)
        : `${months[selectedMonth].label} ${selectedYear}`;
    try {
      const workbook = new ExcelJS.Workbook();
      workbook.creator = "Rossy Laundry";
      workbook.subject = `Laporan keuangan ${periodLabel}`;
      workbook.created = new Date();

      const colors = {
        navy: "FF17324D",
        blue: "FF2563EB",
        paleBlue: "FFEFF6FF",
        paleGreen: "FFECFDF5",
        paleRed: "FFFEF2F2",
        paleGray: "FFF4F4F5",
        white: "FFFFFFFF",
        text: "FF18181B",
        muted: "FF52525B",
        border: "FFE4E4E7",
      };
      const currencyFormat = '"Rp" #,##0;[Red]("Rp" #,##0)';

      function addTableHeading(
        sheet: ExcelJS.Worksheet,
        title: string,
        subtitle: string,
        headers: string[]
      ) {
        const lastColumn = sheet.columns.length;
        sheet.mergeCells(1, 1, 1, lastColumn);
        sheet.getCell(1, 1).value = title;
        sheet.getCell(1, 1).font = { name: "Aptos Display", size: 18, bold: true, color: { argb: colors.white } };
        sheet.getCell(1, 1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: colors.navy } };
        sheet.getCell(1, 1).alignment = { vertical: "middle" };
        sheet.getRow(1).height = 34;

        sheet.mergeCells(2, 1, 2, lastColumn);
        sheet.getCell(2, 1).value = subtitle;
        sheet.getCell(2, 1).font = { name: "Aptos", size: 10, italic: true, color: { argb: colors.muted } };
        sheet.getCell(2, 1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: colors.paleBlue } };
        sheet.getCell(2, 1).alignment = { vertical: "middle" };
        sheet.getRow(2).height = 22;
        sheet.getRow(3).height = 8;

        const headerRow = sheet.addRow(headers);
        headerRow.height = 26;
        headerRow.eachCell((cell) => {
          cell.font = { name: "Aptos", size: 10, bold: true, color: { argb: colors.white } };
          cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: colors.blue } };
          cell.alignment = { vertical: "middle", horizontal: "left", wrapText: true };
          cell.border = { bottom: { style: "thin", color: { argb: colors.navy } } };
        });

        sheet.views = [{ state: "frozen", ySplit: 4, showGridLines: false }];
        sheet.autoFilter = `A4:${sheet.getColumn(lastColumn).letter}4`;
        sheet.pageSetup = {
          orientation: "landscape",
          fitToPage: true,
          fitToWidth: 1,
          fitToHeight: 0,
          margins: { left: 0.3, right: 0.3, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 },
        };
      }

      const summarySheet = workbook.addWorksheet("Ringkasan");
      summarySheet.columns = [{ width: 25 }, { width: 19 }, { width: 25 }, { width: 19 }];
      summarySheet.mergeCells("A1:D1");
      summarySheet.getCell("A1").value = "LAPORAN KEUANGAN";
      summarySheet.getCell("A1").font = { name: "Aptos Display", size: 20, bold: true, color: { argb: colors.white } };
      summarySheet.getCell("A1").fill = { type: "pattern", pattern: "solid", fgColor: { argb: colors.navy } };
      summarySheet.getCell("A1").alignment = { vertical: "middle" };
      summarySheet.getRow(1).height = 40;
      summarySheet.mergeCells("A2:D2");
      summarySheet.getCell("A2").value = `Rossy Laundry  •  Periode ${periodLabel}`;
      summarySheet.getCell("A2").font = { name: "Aptos", size: 11, color: { argb: colors.muted } };
      summarySheet.getCell("A2").fill = { type: "pattern", pattern: "solid", fgColor: { argb: colors.paleBlue } };
      summarySheet.getCell("A2").alignment = { vertical: "middle" };
      summarySheet.getRow(2).height = 26;

      summarySheet.mergeCells("A4:B4");
      summarySheet.mergeCells("C4:D4");
      summarySheet.getCell("A4").value = "TOTAL PENDAPATAN";
      summarySheet.getCell("C4").value = "TOTAL PENGELUARAN";
      summarySheet.mergeCells("A5:B5");
      summarySheet.mergeCells("C5:D5");
      summarySheet.getCell("A5").value = totalPendapatanPeriode;
      summarySheet.getCell("C5").value = totalPengeluaranPeriode;
      summarySheet.mergeCells("A7:B7");
      summarySheet.mergeCells("C7:D7");
      summarySheet.getCell("A7").value = "LABA / RUGI";
      summarySheet.getCell("C7").value = labaRugi;
      for (const [labelCell, valueCell, fill] of [
        ["A4", "A5", colors.paleGreen],
        ["C4", "C5", colors.paleRed],
        ["A7", "C7", labaRugi >= 0 ? colors.paleGreen : colors.paleRed],
      ] as const) {
        summarySheet.getCell(labelCell).font = { name: "Aptos", size: 10, bold: true, color: { argb: colors.muted } };
        summarySheet.getCell(labelCell).alignment = { vertical: "middle" };
        summarySheet.getCell(labelCell).fill = { type: "pattern", pattern: "solid", fgColor: { argb: fill } };
        summarySheet.getCell(valueCell).font = { name: "Aptos Display", size: 18, bold: true, color: { argb: colors.text } };
        summarySheet.getCell(valueCell).numFmt = currencyFormat;
        summarySheet.getCell(valueCell).alignment = { vertical: "middle" };
        summarySheet.getCell(valueCell).fill = { type: "pattern", pattern: "solid", fgColor: { argb: fill } };
      }
      summarySheet.getCell("C7").font = {
        name: "Aptos Display",
        size: 18,
        bold: true,
        color: { argb: labaRugi >= 0 ? "FF166534" : "FF991B1B" },
      };
      summarySheet.getRow(4).height = 24;
      summarySheet.getRow(5).height = 38;
      summarySheet.getRow(6).height = 10;
      summarySheet.getRow(7).height = 38;
      summarySheet.mergeCells("A9:B9");
      summarySheet.mergeCells("C9:D9");
      summarySheet.getCell("A9").value = "Pesanan selesai";
      summarySheet.getCell("C9").value = periodIncomeOrders.length;
      summarySheet.mergeCells("A10:B10");
      summarySheet.mergeCells("C10:D10");
      summarySheet.getCell("A10").value = "Transaksi pengeluaran";
      summarySheet.getCell("C10").value = periodExpenses.length;
      for (const rowNumber of [9, 10]) {
        for (const column of ["A", "C"]) {
          const cell = summarySheet.getCell(`${column}${rowNumber}`);
          cell.font = { name: "Aptos", size: 10, color: { argb: colors.muted } };
          cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: colors.paleGray } };
          cell.alignment = { vertical: "middle" };
        }
        summarySheet.getCell(`C${rowNumber}`).font = { name: "Aptos", size: 11, bold: true, color: { argb: colors.text } };
        summarySheet.getCell(`C${rowNumber}`).alignment = { vertical: "middle", horizontal: "right" };
        summarySheet.getRow(rowNumber).height = 24;
      }
      summarySheet.views = [{ state: "normal", showGridLines: false }];
      summarySheet.pageSetup = {
        orientation: "landscape",
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 1,
        margins: { left: 0.5, right: 0.5, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 },
      };

      const profitLossSheet = workbook.addWorksheet("Laba Rugi");
      profitLossSheet.columns = [
        { header: "Keterangan", key: "description", width: 38 },
        { header: "Jumlah", key: "amount", width: 24, style: { numFmt: currencyFormat } },
      ];
      addTableHeading(
        profitLossSheet,
        "LAPORAN LABA / RUGI",
        `Rossy Laundry  •  Periode ${periodLabel}`,
        ["Keterangan", "Jumlah"]
      );
      profitLossSheet.addRow({ description: "Pendapatan bersih", amount: totalPendapatanPeriode });
      profitLossSheet.addRow({ description: "", amount: null });
      pengeluaranPerKategoriPeriode.forEach(({ category, amount }) => {
        profitLossSheet.addRow({ description: `Pengeluaran - ${category}`, amount });
      });
      profitLossSheet.addRow({ description: "", amount: null });
      profitLossSheet.addRow({ description: "Total pengeluaran", amount: totalPengeluaranPeriode });
      profitLossSheet.addRow({ description: "LABA / RUGI", amount: labaRugi });

      const profitLossTotalRow = profitLossSheet.rowCount;
      profitLossSheet.getRow(profitLossTotalRow - 1).font = { name: "Aptos", size: 11, bold: true };
      profitLossSheet.getRow(profitLossTotalRow - 1).fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: colors.paleRed },
      };
      profitLossSheet.getRow(profitLossTotalRow).font = {
        name: "Aptos",
        size: 12,
        bold: true,
        color: { argb: labaRugi >= 0 ? "FF166534" : "FF991B1B" },
      };
      profitLossSheet.getRow(profitLossTotalRow).fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: labaRugi >= 0 ? colors.paleGreen : colors.paleRed },
      };

      const trendSheet = workbook.addWorksheet("Tren");
      trendSheet.columns = [
        { header: "Periode", key: "period", width: 20 },
        { header: "Pendapatan", key: "income", width: 22, style: { numFmt: currencyFormat } },
        { header: "Pengeluaran", key: "expense", width: 22, style: { numFmt: currencyFormat } },
        { header: "Laba / rugi", key: "profit", width: 22, style: { numFmt: currencyFormat } },
      ];
      addTableHeading(trendSheet, "Tren keuangan", `Pendapatan, pengeluaran, dan laba/rugi • ${periodLabel}`, ["Periode", "Pendapatan", "Pengeluaran", "Laba / rugi"]);
      pendapatanPeriode.forEach((row) =>
        trendSheet.addRow({
          period: row.label,
          income: row.income,
          expense: row.expense,
          profit: row.profit,
        })
      );

      const categorySheet = workbook.addWorksheet("Pengeluaran kategori");
      categorySheet.columns = [
        { header: "Bulan", key: "month", width: 18 },
        ...EXPENSE_CATEGORIES.map(({ value, label }) => ({
          header: label.split(" (")[0],
          key: value,
          width: 20,
          style: { numFmt: currencyFormat },
        })),
      ];
      addTableHeading(
        categorySheet,
        "Pengeluaran per kategori",
        `Rincian pengeluaran berdasarkan kategori • ${periodLabel}`,
        ["Bulan", ...EXPENSE_CATEGORIES.map(({ label }) => label.split(" (")[0])]
      );
      const categoryRows: Array<Record<string, string | number>> = periodType === "year"
        ? pengeluaranPerKategoriPerBulan
        : [{
            label: months[selectedMonth].label.slice(0, 3),
            BAHAN: pengeluaranPerKategoriPeriode.find((row) => row.category.startsWith("Bahan"))?.amount ?? 0,
            GAJI: pengeluaranPerKategoriPeriode.find((row) => row.category.startsWith("Gaji"))?.amount ?? 0,
            OPERASIONAL: pengeluaranPerKategoriPeriode.find((row) => row.category.startsWith("Operasional"))?.amount ?? 0,
            LAINNYA: pengeluaranPerKategoriPeriode.find((row) => row.category.startsWith("Lainnya"))?.amount ?? 0,
          }];
      categoryRows.forEach((row) => {
        categorySheet.addRow({
          month: row.label,
          ...Object.fromEntries(EXPENSE_CATEGORIES.map(({ value }) => [value, row[value]])),
        });
      });

      const expenseSheet = workbook.addWorksheet("Riwayat pengeluaran");
      expenseSheet.columns = [
        { header: "Tanggal", key: "date", width: 18 },
        { header: "Deskripsi", key: "description", width: 32 },
        { header: "Kategori", key: "category", width: 20 },
        { header: "Jumlah", key: "amount", width: 22, style: { numFmt: currencyFormat } },
      ];
      addTableHeading(expenseSheet, "Riwayat pengeluaran", `Seluruh transaksi pengeluaran • laporan ${periodLabel}`, ["Tanggal", "Deskripsi", "Kategori", "Jumlah"]);
      [...periodExpenses]
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
        .forEach((expense) =>
        expenseSheet.addRow({
          date: jakartaDateAsUtc(expense.date),
          description: expense.description,
          category: CATEGORY_LABELS[expense.category] ?? expense.category,
          amount: expense.amount,
        })
      );
      expenseSheet.getColumn("date").numFmt = "dd mmmm yyyy";
      expenseSheet.addRow({ date: null, description: "TOTAL PENGELUARAN", category: "", amount: totalPengeluaranPeriode });
      const expenseTotalRow = expenseSheet.rowCount;
      expenseSheet.getRow(expenseTotalRow).font = { name: "Aptos", size: 11, bold: true };
      expenseSheet.getRow(expenseTotalRow).fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: colors.paleRed },
      };

      const incomeSheet = workbook.addWorksheet("Pendapatan pesanan");
      incomeSheet.columns = [
        { header: "Tanggal", key: "date", width: 18 },
        { header: "No. order", key: "orderNumber", width: 22 },
        { header: "Pelanggan", key: "customer", width: 28 },
        { header: "Nilai pesanan", key: "gross", width: 22, style: { numFmt: currencyFormat } },
        { header: "Refund", key: "refund", width: 22, style: { numFmt: currencyFormat } },
        { header: "Pendapatan bersih", key: "income", width: 24, style: { numFmt: currencyFormat } },
      ];
      addTableHeading(incomeSheet, "Pendapatan pesanan", `Pendapatan bersih setelah refund • laporan ${periodLabel}`, ["Tanggal", "No. order", "Pelanggan", "Nilai pesanan", "Refund", "Pendapatan bersih"]);
      periodIncomeOrders.forEach((order) =>
        incomeSheet.addRow({
          date: jakartaDateAsUtc(order.createdAt),
          orderNumber: order.orderNumber,
          customer: order.customerName || order.user?.name || "Tanpa nama",
          gross: order.total,
          refund: order.refundedAmount ?? 0,
          income: order.total - (order.refundedAmount ?? 0),
        })
      );
      incomeSheet.getColumn("date").numFmt = "dd mmmm yyyy";

      [trendSheet, profitLossSheet, categorySheet, expenseSheet, incomeSheet].forEach((sheet) => {
        sheet.eachRow((row, rowNumber) => {
          if (rowNumber > 4) {
            row.height = 22;
            row.eachCell((cell) => {
              cell.font = { name: "Aptos", size: 10, color: { argb: colors.text } };
              cell.alignment = { vertical: "middle" };
              cell.border = { bottom: { style: "hair", color: { argb: colors.border } } };
              if (rowNumber % 2 === 1) {
                cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: colors.paleGray } };
              }
            });
          }
        });
      });
      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer as BlobPart], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `laporan-rossy-laundry-${periodType === "year" ? selectedYear : `${selectedYear}-${String(selectedMonth + 1).padStart(2, "0")}`}.xlsx`;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      console.error("Gagal mengekspor laporan Excel", error);
      toast.error("Gagal mengekspor laporan ke Excel.");
    }
  }

  // 2. Tampilan Loading (kalau sesi atau data masih dimuat)
  if (status === "loading" || loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-4 px-4 py-12 sm:px-6">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-32 w-full rounded-xl" />
        <Skeleton className="h-72 w-full rounded-xl" />
      </div>
    );
  }

  // 3. Tampilan Jika BUKAN Owner (Biar gak blink, langsung ditolak)
  if (!isOwner) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center px-4">
        <ShieldAlert size={64} className="text-destructive mb-4" />
        <h1 className="text-2xl font-bold text-destructive mb-2">Akses Ditolak</h1>
        <p className="text-muted-foreground text-center max-w-md">
          Halaman laporan keuangan ini bersifat rahasia dan hanya dapat diakses oleh Pemilik (Owner) usaha.
        </p>
      </div>
    );
  }

  // 4. Tampilan Utama Jika Owner
  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 py-12 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">Laporan keuangan</h1>
        <p className="mt-2 max-w-[60ch] text-sm leading-relaxed text-muted-foreground">
            Ringkasan pendapatan, pengeluaran, dan laba/rugi dalam satu menu.
        </p>
        </div>
        <Button type="button" variant="outline" onClick={exportReport}>
          <Download size={16} /> Export Excel
        </Button>
      </header>

      <Card>
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-end sm:p-5">
          <div className="space-y-2">
            <Label htmlFor="period-type">Periode laporan</Label>
            <select
              id="period-type"
              className={inputBase + " w-full sm:w-40"}
              value={periodType}
              onChange={(event) => setPeriodType(event.target.value as "month" | "year")}
            >
              <option value="month">Per bulan</option>
              <option value="year">Per tahun</option>
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="period-year">Tahun</Label>
            <select
              id="period-year"
              className={inputBase + " w-full sm:w-32"}
              value={selectedYear}
              onChange={(event) => setSelectedYear(Number(event.target.value))}
            >
              {availableYears.map((year) => <option key={year} value={year}>{year}</option>)}
            </select>
          </div>
          {periodType === "month" && (
            <div className="space-y-2">
              <Label htmlFor="period-month">Bulan</Label>
              <select
                id="period-month"
                className={inputBase + " w-full sm:w-40"}
                value={selectedMonth}
                onChange={(event) => setSelectedMonth(Number(event.target.value))}
              >
                {months.map((month) => <option key={month.value} value={month.value}>{month.label}</option>)}
              </select>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="p-4 pb-2 sm:p-6 sm:pb-2">
            <CardDescription className="text-xs sm:text-sm">Pendapatan {periodType === "year" ? "tahun" : "bulan"} ini</CardDescription>
          </CardHeader>
          <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
            <p className="tabular text-lg font-semibold sm:text-2xl">{formatCurrency(totalPendapatanPeriode)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="p-4 pb-2 sm:p-6 sm:pb-2">
            <CardDescription className="text-xs sm:text-sm">Pengeluaran {periodType === "year" ? "tahun" : "bulan"} ini</CardDescription>
          </CardHeader>
          <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
            <p className="tabular text-lg font-semibold sm:text-2xl">{formatCurrency(totalPengeluaranPeriode)}</p>
          </CardContent>
        </Card>
        <Card className="col-span-2 md:col-span-1">
          <CardHeader className="p-4 pb-2 sm:p-6 sm:pb-2">
            <CardDescription className="text-xs sm:text-sm">Laba / rugi {periodType === "year" ? "tahun" : "bulan"} ini</CardDescription>
          </CardHeader>
          <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
            <p className={"tabular text-lg font-semibold sm:text-2xl " + (labaRugi >= 0 ? "text-primary" : "text-destructive")}>
              {formatCurrency(labaRugi)}
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="p-4 sm:p-6 pb-2 sm:pb-3">
            <CardTitle className="text-sm sm:text-base">
              Pendapatan, pengeluaran & laba/rugi {periodType === "year" ? `per bulan (${selectedYear})` : `per hari (${months[selectedMonth].label} ${selectedYear})`}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 sm:p-6 pt-0">
            {pendapatanPeriode.every((row) => row.income === 0 && row.expense === 0) ? (
              <p className="py-12 text-center text-sm text-muted-foreground">Belum ada data untuk periode ini.</p>
            ) : (
              <div className="h-56 sm:h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={pendapatanPeriode}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                    <XAxis dataKey="label" fontSize={12} tickLine={false} axisLine={false} />
                    <YAxis fontSize={12} tickLine={false} axisLine={false} tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`} />
                    <Tooltip formatter={(v) => formatCurrency(Number(v))} contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                    <Legend />
                    <Bar dataKey="income" name="Pendapatan" fill="#2563eb" />
                    <Bar dataKey="expense" name="Pengeluaran" fill="#64748b" />
                    <Bar dataKey="profit" name="Laba / rugi" fill="#16a34a" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="p-4 sm:p-6 pb-2 sm:pb-3">
            <CardTitle className="text-sm sm:text-base">Pengeluaran per kategori per bulan ({selectedYear})</CardTitle>
          </CardHeader>
          <CardContent className="p-4 sm:p-6 pt-0">
            {periodExpenses.length === 0 ? (
              <p className="py-12 text-center text-sm text-muted-foreground">Belum ada pengeluaran.</p>
            ) : (
              <div className="h-56 sm:h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={pengeluaranPerKategoriPerBulan}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                    <XAxis dataKey="label" fontSize={12} tickLine={false} axisLine={false} />
                    <YAxis fontSize={12} tickLine={false} axisLine={false} tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`} />
                    <Tooltip formatter={(v) => formatCurrency(Number(v))} contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                    <Legend />
                    {EXPENSE_CATEGORIES.map(({ value, label }, index) => (
                      <Bar
                        key={value}
                        dataKey={value}
                        name={label.split(" (")[0]}
                        fill={["#64748b", "#2563eb", "#f59e0b", "#a855f7"][index]}
                        radius={[4, 4, 0, 0]}
                      />
                    ))}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

    </div>
  );
}