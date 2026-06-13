import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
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

async function connectExcelClient() {
  const transport = new StdioClientTransport({
    command: "uvx",
    args: ["excel-mcp-server", "stdio"],
  });
  const client = new Client({ name: "library-api-report-writer", version: "1.0.0" });
  await client.connect(transport);
  return client;
}

async function excelTool(client, name, args) {
  const result = await client.callTool({ name, arguments: args });
  const text = result.content?.find((c) => c.type === "text")?.text;
  if (result.isError) {
    throw new Error(`${name} failed: ${text || "unknown error"}`);
  }
  return text;
}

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

  const client = await connectExcelClient();

  try {
    await excelTool(client, "create_workbook", { filepath });

    // ── Summary sheet ───────────────────────────────────────────────
    const summarySheet = "Summary";
    await excelTool(client, "rename_worksheet", {
      filepath,
      old_name: "Sheet1",
      new_name: summarySheet,
    });

    const summaryData = [
      ["Library API — Stage Test Report"],
      [],
      ["Execution Details"],
      ["Run Date/Time", runAt.toLocaleString()],
      ["Environment", meta.environment || "Stage"],
      ["Base URL", meta.baseUrl || "http://localhost:4000"],
      ["Test Runner", meta.runner || "mcp-rest-api"],
      ["Collection", meta.collection || "postman/Library-API.postman_collection.json"],
      [],
      ["Results Overview"],
      ["Metric", "Value"],
      ["Passed", passed],
      ["Failed", failed],
      ["Skipped", skipCount],
      ["Total", total],
      ["Pass Rate", passRate],
      [],
      ["Chart Data"],
      ["Status", "Count"],
      ["Passed", passed],
      ["Failed", failed],
      ["Skipped", skipCount],
    ];

    await excelTool(client, "write_data_to_excel", {
      filepath,
      sheet_name: summarySheet,
      start_cell: "A1",
      data: summaryData,
    });

    await excelTool(client, "merge_cells", {
      filepath,
      sheet_name: summarySheet,
      start_cell: "A1",
      end_cell: "G1",
    });

    await excelTool(client, "format_range", {
      filepath,
      sheet_name: summarySheet,
      start_cell: "A1",
      end_cell: "G1",
      bold: true,
      font_size: 18,
      font_color: COLORS.titleFont,
      bg_color: COLORS.titleBg,
      alignment: "center",
    });

    for (const [start, end] of [
      ["A3", "G3"],
      ["A10", "G10"],
      ["A18", "B18"],
    ]) {
      await excelTool(client, "format_range", {
        filepath,
        sheet_name: summarySheet,
        start_cell: start,
        end_cell: end,
        bold: true,
        font_size: 12,
        font_color: COLORS.sectionFont,
        bg_color: COLORS.sectionBg,
      });
    }

    await excelTool(client, "format_range", {
      filepath,
      sheet_name: summarySheet,
      start_cell: "A11",
      end_cell: "B11",
      bold: true,
      font_color: COLORS.headerFont,
      bg_color: COLORS.headerBg,
      border_style: "thin",
      border_color: "FFFFFF",
    });

    const kpiRows = [
      { row: 12, color: COLORS.kpiPass },
      { row: 13, color: COLORS.kpiFail },
      { row: 14, color: COLORS.kpiSkip },
      { row: 15, color: COLORS.kpiInfo },
      { row: 16, color: COLORS.kpiInfo },
    ];

    for (const { row, color } of kpiRows) {
      await excelTool(client, "format_range", {
        filepath,
        sheet_name: summarySheet,
        start_cell: `A${row}`,
        end_cell: `B${row}`,
        bold: true,
        font_color: "FFFFFF",
        bg_color: color,
        border_style: "thin",
        border_color: "FFFFFF",
      });
    }

    await excelTool(client, "format_range", {
      filepath,
      sheet_name: summarySheet,
      start_cell: "A19",
      end_cell: "B19",
      bold: true,
      font_color: COLORS.headerFont,
      bg_color: COLORS.headerBg,
    });

    await excelTool(client, "create_chart", {
      filepath,
      sheet_name: summarySheet,
      data_range: "A19:B22",
      chart_type: "pie",
      target_cell: "D11",
      title: "Test Results Distribution",
    });

    // ── Test Results sheet ────────────────────────────────────────────
    const resultsSheet = "Test Results";
    await excelTool(client, "create_worksheet", { filepath, sheet_name: resultsSheet });

    const resultRows = [
      ["#", "Category", "Test Name", "Method", "Endpoint", "Expected", "Actual", "Status"],
      ...results.map((r, i) => [
        i + 1,
        r.category,
        r.name,
        r.method,
        r.endpoint,
        r.expected,
        r.actual ?? "-",
        r.status,
      ]),
      ...skipped.map((s, i) => [
        results.length + i + 1,
        s.category,
        s.name,
        s.method || "-",
        s.endpoint || "-",
        s.expected || "-",
        "-",
        "SKIP",
      ]),
    ];

    await excelTool(client, "write_data_to_excel", {
      filepath,
      sheet_name: resultsSheet,
      start_cell: "A1",
      data: resultRows,
    });

    await excelTool(client, "format_range", {
      filepath,
      sheet_name: resultsSheet,
      start_cell: "A1",
      end_cell: "H1",
      bold: true,
      font_size: 11,
      font_color: COLORS.headerFont,
      bg_color: COLORS.headerBg,
      alignment: "center",
      border_style: "thin",
      border_color: "FFFFFF",
    });

    const allRows = [
      ...results.map((r) => ({ status: r.status })),
      ...skipped.map(() => ({ status: "SKIP" })),
    ];

    for (let i = 0; i < allRows.length; i++) {
      const rowNum = i + 2;
      const status = allRows[i].status;
      const style =
        status === "PASS"
          ? { bg: COLORS.passBg, font: COLORS.passFont }
          : status === "FAIL"
            ? { bg: COLORS.failBg, font: COLORS.failFont }
            : { bg: COLORS.skipBg, font: COLORS.skipFont };

      await excelTool(client, "format_range", {
        filepath,
        sheet_name: resultsSheet,
        start_cell: `A${rowNum}`,
        end_cell: `H${rowNum}`,
        bg_color: i % 2 === 0 ? style.bg : COLORS.altRow,
        font_color: style.font,
        border_style: "thin",
        border_color: "D9E2F3",
      });

      await excelTool(client, "format_range", {
        filepath,
        sheet_name: resultsSheet,
        start_cell: `H${rowNum}`,
        end_cell: `H${rowNum}`,
        bold: true,
        bg_color: style.bg,
        font_color: style.font,
        alignment: "center",
      });
    }

    await excelTool(client, "create_table", {
      filepath,
      sheet_name: resultsSheet,
      data_range: `A1:H${resultRows.length}`,
      table_name: "StageApiTests",
      table_style: "TableStyleMedium9",
    });

    // ── Category Breakdown sheet ──────────────────────────────────────
    const breakdownSheet = "Category Breakdown";
    await excelTool(client, "create_worksheet", { filepath, sheet_name: breakdownSheet });

    const breakdownRows = [
      ["Category", "Passed", "Failed", "Skipped", "Total"],
      ...stats.map((s) => [s.category, s.passed, s.failed, s.skipped, s.total]),
    ];

    await excelTool(client, "write_data_to_excel", {
      filepath,
      sheet_name: breakdownSheet,
      start_cell: "A1",
      data: breakdownRows,
    });

    await excelTool(client, "format_range", {
      filepath,
      sheet_name: breakdownSheet,
      start_cell: "A1",
      end_cell: "E1",
      bold: true,
      font_color: COLORS.headerFont,
      bg_color: COLORS.headerBg,
      alignment: "center",
    });

    for (let i = 0; i < stats.length; i++) {
      const rowNum = i + 2;
      await excelTool(client, "format_range", {
        filepath,
        sheet_name: breakdownSheet,
        start_cell: `A${rowNum}`,
        end_cell: `E${rowNum}`,
        bg_color: i % 2 === 0 ? "E2EFDA" : COLORS.altRow,
        border_style: "thin",
        border_color: "D9E2F3",
      });
    }

    await excelTool(client, "create_chart", {
      filepath,
      sheet_name: breakdownSheet,
      data_range: `A1:D${breakdownRows.length}`,
      chart_type: "bar",
      target_cell: "G2",
      title: "Results by Category",
      x_axis: "Category",
      y_axis: "Count",
    });

    return { filepath, passed, failed, skipped: skipCount, total, passRate };
  } finally {
    try {
      await client.close();
    } catch {
      // excel-mcp-server may log a harmless stdio shutdown warning on close
    }
  }
}
