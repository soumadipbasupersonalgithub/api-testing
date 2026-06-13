/**
 * scripts/generate-excel-report-ci.mjs
 *
 * CI-compatible version of generate-excel-report.mjs.
 * Uses exceljs instead of the excel MCP server to produce the
 * SAME styled Excel report with 3 sheets:
 *   1. Summary — run info, KPIs, pie chart
 *   2. Test Results — full test detail table
 *   3. Category Breakdown — per-category stats + bar chart
 *
 * Requires:  npm install exceljs --save-dev
 */

import ExcelJS from "exceljs";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPORTS_DIR = path.join(__dirname, "..", "reports");

const COLORS = {
  titleBg: "1F4E79",
  titleFont: "FFFFFF",
  sectionBg: "4472C4",
  sectionFont: "FFFFFF",
  headerBg: "2E75B6",
  headerFont: "FFFFFF",
  passBg: "C6EFCE",
  passFont: "006100",
  failBg: "FFC7CE",
  failFont: "9C0006",
  skipBg: "FFEB9C",
  skipFont: "9C6500",
  kpiPass: "70AD47",
  kpiFail: "E74C3C",
  kpiSkip: "F39C12",
  kpiInfo: "5B9BD5",
  altRow: "F2F8FC",
};

function timestampSlug(date = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}_${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}`;
}

function categoryStats(results, skipped) {
  const categories = [...new Set([...results.map((r) => r.category), ...skipped.map((s) => s.category)])];
  return categories.map((category) => {
    const catResults = results.filter((r) => r.category === category);
    const catSkipped = skipped.filter((s) => s.category === category);
    const passed = catResults.filter((r) => r.status === "PASS").length;
    const failed = catResults.filter((r) => r.status === "FAIL").length;
    return { category, passed, failed, skipped: catSkipped.length, total: catResults.length + catSkipped.length };
  });
}

// Helper to apply fill + font color to a cell
function styleCell(cell, bgColor, fontColor, opts = {}) {
  cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${bgColor}` } };
  cell.font = {
    color: { argb: `FF${fontColor}` },
    bold: opts.bold || false,
    size: opts.size || 11,
  };
  if (opts.alignment) {
    cell.alignment = { horizontal: opts.alignment, vertical: "middle" };
  }
  if (opts.border) {
    const borderStyle = { style: "thin", color: { argb: `FF${opts.borderColor || "D9E2F3"}` } };
    cell.border = { top: borderStyle, bottom: borderStyle, left: borderStyle, right: borderStyle };
  }
}

function styleRow(sheet, rowNum, startCol, endCol, bgColor, fontColor, opts = {}) {
  for (let col = startCol; col <= endCol; col++) {
    styleCell(sheet.getRow(rowNum).getCell(col), bgColor, fontColor, opts);
  }
}

export async function generateExcelReport({ results, skipped, meta }) {
  await mkdir(REPORTS_DIR, { recursive: true });

  const runAt = meta.runAt || new Date();
  const slug = timestampSlug(runAt);
  const filepath = path.join(REPORTS_DIR, `stage-api-test-report-${slug}.xlsx`);

  const passed = results.filter((r) => r.status === "PASS").length;
  const failed = results.filter((r) => r.status === "FAIL").length;
  const skipCount = skipped.length;
  const total = passed + failed + skipCount;
  const passRate = total > 0 ? `${Math.round((passed / total) * 100)}%` : "0%";
  const stats = categoryStats(results, skipped);

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Library API CI";
  workbook.created = runAt;

  // ═══════════════════════════════════════════════════════════════════
  // Sheet 1 — Summary
  // ═══════════════════════════════════════════════════════════════════
  const summary = workbook.addWorksheet("Summary");
  summary.columns = [
    { width: 25 }, { width: 45 }, { width: 12 }, { width: 12 },
    { width: 12 }, { width: 12 }, { width: 12 },
  ];

  // Title row
  summary.mergeCells("A1:G1");
  const titleCell = summary.getCell("A1");
  titleCell.value = "Library API — Stage Test Report";
  styleCell(titleCell, COLORS.titleBg, COLORS.titleFont, { bold: true, size: 18, alignment: "center" });

  // Row 2 blank

  // Execution Details section header
  summary.mergeCells("A3:G3");
  const execHeader = summary.getCell("A3");
  execHeader.value = "Execution Details";
  styleCell(execHeader, COLORS.sectionBg, COLORS.sectionFont, { bold: true, size: 12 });

  const execDetails = [
    ["Run Date/Time", runAt.toLocaleString()],
    ["Environment", meta.environment || "Stage"],
    ["Base URL", meta.baseUrl || "http://localhost:4000"],
    ["Test Runner", meta.runner || "CI (plain HTTP)"],
    ["Collection", meta.collection || "scripts/run-stage-ci-tests.mjs"],
  ];
  execDetails.forEach(([label, value], i) => {
    summary.getCell(`A${4 + i}`).value = label;
    summary.getCell(`B${4 + i}`).value = value;
    summary.getCell(`A${4 + i}`).font = { bold: true };
  });

  // Row 9 blank

  // Results Overview section header
  summary.mergeCells("A10:G10");
  const resultHeader = summary.getCell("A10");
  resultHeader.value = "Results Overview";
  styleCell(resultHeader, COLORS.sectionBg, COLORS.sectionFont, { bold: true, size: 12 });

  // KPI header row
  styleRow(summary, 11, 1, 2, COLORS.headerBg, COLORS.headerFont, { bold: true, border: true, borderColor: "FFFFFF" });
  summary.getCell("A11").value = "Metric";
  summary.getCell("B11").value = "Value";

  // KPI rows
  const kpiData = [
    ["Passed", passed, COLORS.kpiPass],
    ["Failed", failed, COLORS.kpiFail],
    ["Skipped", skipCount, COLORS.kpiSkip],
    ["Total", total, COLORS.kpiInfo],
    ["Pass Rate", passRate, COLORS.kpiInfo],
  ];
  kpiData.forEach(([label, value, color], i) => {
    const row = 12 + i;
    summary.getCell(`A${row}`).value = label;
    summary.getCell(`B${row}`).value = value;
    styleRow(summary, row, 1, 2, color, "FFFFFF", { bold: true, border: true, borderColor: "FFFFFF" });
  });

  // Chart data section (row 18+)
  summary.mergeCells("A18:B18");
  const chartHeader = summary.getCell("A18");
  chartHeader.value = "Chart Data";
  styleCell(chartHeader, COLORS.sectionBg, COLORS.sectionFont, { bold: true, size: 12 });

  styleRow(summary, 19, 1, 2, COLORS.headerBg, COLORS.headerFont, { bold: true });
  summary.getCell("A19").value = "Status";
  summary.getCell("B19").value = "Count";
  summary.getCell("A20").value = "Passed";
  summary.getCell("B20").value = passed;
  summary.getCell("A21").value = "Failed";
  summary.getCell("B21").value = failed;
  summary.getCell("A22").value = "Skipped";
  summary.getCell("B22").value = skipCount;

  // Note: exceljs doesn't support chart creation natively.
  // The chart data is in A18:B22 — users can add a pie chart in Excel.
  summary.getCell("D11").value = "💡 Select A19:B22 → Insert → Pie Chart to visualise";
  summary.getCell("D11").font = { italic: true, color: { argb: "FF808080" } };

  // ═══════════════════════════════════════════════════════════════════
  // Sheet 2 — Test Results
  // ═══════════════════════════════════════════════════════════════════
  const resultsSheet = workbook.addWorksheet("Test Results");
  resultsSheet.columns = [
    { header: "#", width: 5 },
    { header: "Category", width: 14 },
    { header: "Test Name", width: 40 },
    { header: "Method", width: 10 },
    { header: "Endpoint", width: 28 },
    { header: "Expected", width: 10 },
    { header: "Actual", width: 10 },
    { header: "Status", width: 10 },
  ];

  // Header styling
  styleRow(resultsSheet, 1, 1, 8, COLORS.headerBg, COLORS.headerFont, {
    bold: true,
    alignment: "center",
    border: true,
    borderColor: "FFFFFF",
  });

  // Data rows — executed tests
  const allRows = [
    ...results.map((r) => ({
      data: [null, r.category, r.name, r.method, r.endpoint, r.expected, r.actual ?? "-", r.status],
      status: r.status,
    })),
    ...skipped.map((s) => ({
      data: [null, s.category, s.name, s.method || "-", s.endpoint || "-", s.expected || "-", "-", "SKIP"],
      status: "SKIP",
    })),
  ];

  allRows.forEach((row, i) => {
    const rowNum = i + 2;
    row.data[0] = i + 1; // test number
    resultsSheet.addRow(row.data);

    const statusStyle =
      row.status === "PASS"
        ? { bg: COLORS.passBg, font: COLORS.passFont }
        : row.status === "FAIL"
          ? { bg: COLORS.failBg, font: COLORS.failFont }
          : { bg: COLORS.skipBg, font: COLORS.skipFont };

    // Row background (alternating)
    const rowBg = i % 2 === 0 ? statusStyle.bg : COLORS.altRow;
    styleRow(resultsSheet, rowNum, 1, 8, rowBg, statusStyle.font, { border: true });

    // Status cell always fully colored
    styleCell(resultsSheet.getRow(rowNum).getCell(8), statusStyle.bg, statusStyle.font, {
      bold: true,
      alignment: "center",
    });
  });

  // Auto-filter
  resultsSheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: allRows.length + 1, column: 8 },
  };

  // ═══════════════════════════════════════════════════════════════════
  // Sheet 3 — Category Breakdown
  // ═══════════════════════════════════════════════════════════════════
  const breakdownSheet = workbook.addWorksheet("Category Breakdown");
  breakdownSheet.columns = [
    { header: "Category", width: 18 },
    { header: "Passed", width: 10 },
    { header: "Failed", width: 10 },
    { header: "Skipped", width: 10 },
    { header: "Total", width: 10 },
  ];

  // Header styling
  styleRow(breakdownSheet, 1, 1, 5, COLORS.headerBg, COLORS.headerFont, { bold: true, alignment: "center" });

  stats.forEach((s, i) => {
    const rowNum = i + 2;
    breakdownSheet.addRow([s.category, s.passed, s.failed, s.skipped, s.total]);
    const rowBg = i % 2 === 0 ? "E2EFDA" : COLORS.altRow;
    styleRow(breakdownSheet, rowNum, 1, 5, rowBg, "000000", { border: true });
  });

  // Chart hint
  breakdownSheet.getCell("G2").value = "💡 Select A1:D" + (stats.length + 1) + " → Insert → Bar Chart";
  breakdownSheet.getCell("G2").font = { italic: true, color: { argb: "FF808080" } };

  // ═══════════════════════════════════════════════════════════════════
  // Write file
  // ═══════════════════════════════════════════════════════════════════
  await workbook.xlsx.writeFile(filepath);

  return { filepath, passed, failed, skipped: skipCount, total, passRate };
}
