import React, { useState, useEffect, useRef, useMemo } from "react";
import axios from "axios";
import Plot from "react-plotly.js";
import { motion } from "framer-motion"; // <-- Added Framer Motion
import Sidebar from "./Sidebar";
import { saveChat, getChatById, generateChatTitle } from "./cache";
import { API_BASE_URL } from "./services/api";
import "./App.css";
import {
  runQuery,
  refineQuery,
  listSessions,
  getSessionDetails,
  deleteSession,
  createSession,
  getBtManifest,
} from "./services/api";
import AutoChart from "./components/AutoChart";
import LoginPage from "./pages/LoginPage";
import Guide from "./components/UserGuide/Guide";

const API_BASE = API_BASE_URL;

const CHART_THEME = {
  paper_bgcolor: "#ffffff",
  plot_bgcolor: "#ffffff",
  font: {
    family: "Inter, sans-serif",
    size: 13,
    color: "#0f172a",
  },
  title: {
    font: { size: 18, color: "#0f172a", family: "Inter, sans-serif" },
    x: 0.02,
  },
  xaxis: {
    gridcolor: "rgba(148,163,184,0.15)",
    zerolinecolor: "rgba(148,163,184,0.2)",
    tickfont: { color: "#64748B" },
  },
  yaxis: {
    gridcolor: "rgba(148,163,184,0.15)",
    zerolinecolor: "rgba(148,163,184,0.2)",
    tickfont: { color: "#64748B" },
  },
  margin: { t: 60, r: 30, l: 50, b: 50 },
};

const CHART_COLORS = [
  "#2563EB", // blue
  "#7C3AED", // violet
  "#059669", // emerald
  "#EA580C", // orange
  "#DC2626", // red
];

// Helper to create the beautiful Bloomberg-style area gradients
const hexToRgb = (hex) => {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result
    ? `${parseInt(result[1], 16)},${parseInt(result[2], 16)},${parseInt(result[3], 16)}`
    : "37,99,235";
};

const extractBackendErrorMessage = async (response) => {
  const contentType = response.headers.get("content-type") || "";

  try {
    if (contentType.includes("application/json")) {
      const payload = await response.json();
      if (typeof payload?.detail === "string") return payload.detail;
      if (typeof payload?.message === "string") return payload.message;
      if (typeof payload?.detail?.message === "string")
        return payload.detail.message;
      if (payload?.detail !== undefined) return JSON.stringify(payload.detail);
      return JSON.stringify(payload);
    }

    const text = (await response.text()).trim();
    return text || null;
  } catch {
    return null;
  }
};

const STREAMING_PROGRESS_PREFIXES = [
  "Analyzing query...",
  "Generating analysis logic...",
  "Running analysis...",
  "Choosing visualizations...",
  "Preparing chart logic...",
  "Rendering charts...",
  "Validating data completeness...",
  "Retrying analysis",
  "Retrying chart generation",
];

const STREAMING_BOUNDARY_PREFIXES = [
  ...STREAMING_PROGRESS_PREFIXES,
  "Execution failed. Please review the error details.",
  "Analysis complete.",
];

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const normalizeStreamingText = (text) => {
  let normalized = String(text || "").replace(/\r\n/g, "\n");

  STREAMING_BOUNDARY_PREFIXES.forEach((prefix) => {
    const pattern = new RegExp(`(^|[^\\n])\\s*(${escapeRegExp(prefix)})`, "g");
    normalized = normalized.replace(
      pattern,
      (match, previousChar, currentPrefix, offset) => {
        if (offset === 0) {
          return currentPrefix;
        }
        return `${previousChar}\n${currentPrefix}`;
      },
    );
  });

  // Ensure statements like "All N companies..." start on a new line
  normalized = normalized.replace(
    /([a-z\.!?>])\s*(All \d+ companies|Overall,|\*\*All \d+)/gi,
    "$1\n$2",
  );
  normalized = normalized.replace(
    /([a-z0-9\.\)])\s*((?:19|20)\d{2}\s*[–-]\s*Top stocks by)/g,
    "$1\n$2",
  );
  normalized = normalized.replace(
    /([a-z0-9\.\)])\s*((?:19|20)\d{2}\s*[–-]\s*Top \d+\s+stocks by)/gi,
    "$1\n$2",
  );
  normalized = normalized.replace(
    /((?:19|20)\d{2}\s*[–-]\s*Top[^\n]*)(\s+)(\d+\))/g,
    "$1\n\n$3",
  );

  return normalized.replace(/\n{3,}/g, "\n\n");
};

const cleanStreamingLine = (line) =>
  line
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/\s+/g, " ")
    .trim();

const isStreamingProgressLine = (line) =>
  STREAMING_PROGRESS_PREFIXES.some((prefix) => line.startsWith(prefix));

const parseStreamingContent = (text) => {
  const lines = normalizeStreamingText(text)
    .split("\n")
    .map(cleanStreamingLine)
    .filter(Boolean);

  const progress = [];
  const summary = [];
  let summaryStarted = false;

  lines.forEach((line) => {
    if (!summaryStarted && isStreamingProgressLine(line)) {
      progress.push(line);
      return;
    }

    summaryStarted = true;
    summary.push(line);
  });

  return { progress, summary };
};

const isPlainObject = (value) =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

const isFiniteNumber = (value) =>
  typeof value === "number" && Number.isFinite(value);

const createNoticeFigure = (message, title = "Notice") => ({
  data: [],
  layout: {
    title: { text: title },
    template: "plotly_white",
    height: 360,
    margin: { t: 56, r: 24, b: 48, l: 24 },
    xaxis: { visible: false },
    yaxis: { visible: false },
    annotations: [
      {
        text: String(message || "No plottable data available."),
        x: 0.5,
        y: 0.5,
        xref: "paper",
        yref: "paper",
        showarrow: false,
        align: "center",
        font: { size: 15, color: "#334155" },
      },
    ],
  },
});

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const parseSerializedArrayString = (value) => {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed.startsWith("[") || !trimmed.endsWith("]")) {
    return null;
  }

  const matches = Array.from(
    trimmed.matchAll(/'([^']*)'|"([^"]*)"|([^\s\[\],]+)/g),
  );
  if (!matches.length) {
    return null;
  }

  return matches
    .map((match) => match[1] ?? match[2] ?? match[3] ?? "")
    .map((token) => {
      const normalizedToken = String(token).trim();
      if (
        !normalizedToken ||
        /^(?:nan|null|none|nat)$/i.test(normalizedToken)
      ) {
        return null;
      }

      if (/^[-+]?\d*\.?\d+(?:e[-+]?\d+)?$/i.test(normalizedToken)) {
        const numericValue = Number(normalizedToken);
        if (Number.isFinite(numericValue)) {
          return numericValue;
        }
      }

      return normalizedToken;
    })
    .filter((item) => item !== null);
};

const normalizeTraceArrayLike = (value) => {
  if (Array.isArray(value)) {
    return value;
  }

  const parsedArray = parseSerializedArrayString(value);
  return parsedArray ?? value;
};

const decodeBase64ToBytes = (base64Value) => {
  if (typeof base64Value !== "string" || !base64Value.trim()) {
    return null;
  }

  try {
    const binary = atob(base64Value);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch (error) {
    console.error("Failed to decode Plotly binary array payload", error);
    return null;
  }
};

const decodePlotlyBinaryArray = (value) => {
  if (
    !isPlainObject(value) ||
    typeof value.dtype !== "string" ||
    typeof value.bdata !== "string"
  ) {
    return null;
  }

  const bytes = decodeBase64ToBytes(value.bdata);
  if (!bytes) {
    return null;
  }

  const buffer = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  );
  const dtype = value.dtype.toLowerCase();

  try {
    switch (dtype) {
      case "f8":
      case "float64":
        return Array.from(new Float64Array(buffer));
      case "f4":
      case "float32":
        return Array.from(new Float32Array(buffer));
      case "i4":
      case "int32":
        return Array.from(new Int32Array(buffer));
      case "u4":
      case "uint32":
        return Array.from(new Uint32Array(buffer));
      case "i2":
      case "int16":
        return Array.from(new Int16Array(buffer));
      case "u2":
      case "uint16":
        return Array.from(new Uint16Array(buffer));
      case "i1":
      case "int8":
        return Array.from(new Int8Array(buffer));
      case "u1":
      case "uint8":
        return Array.from(new Uint8Array(buffer));
      default:
        return null;
    }
  } catch (error) {
    console.error(
      "Failed to parse Plotly binary array for dtype",
      dtype,
      error,
    );
    return null;
  }
};

const normalizeEpochLikeArray = (values) => {
  if (!Array.isArray(values) || values.length === 0) {
    return values;
  }

  const numericValues = values.filter(
    (item) => typeof item === "number" && Number.isFinite(item),
  );
  if (numericValues.length !== values.length) {
    return values;
  }

  const maxAbs = Math.max(...numericValues.map((item) => Math.abs(item)));
  if (maxAbs < 1e11) {
    return values;
  }

  let divisor = null;
  if (maxAbs >= 1e17) {
    divisor = 1e6;
  } else if (maxAbs >= 1e14) {
    divisor = 1e3;
  } else if (maxAbs >= 1e11) {
    divisor = 1;
  }

  if (!divisor) {
    return values;
  }

  return values.map((item) => {
    const asDate = new Date(item / divisor);
    return Number.isNaN(asDate.getTime()) ? item : asDate.toISOString();
  });
};

const normalizePlotlyTrace = (trace) => {
  if (!isPlainObject(trace)) {
    return trace;
  }

  // FIX: Decode binary blob data for the X axis, just like Y and Z!
  const normalizedX =
    decodePlotlyBinaryArray(trace.x) ?? normalizeTraceArrayLike(trace.x);
  const normalizedY =
    decodePlotlyBinaryArray(trace.y) ?? normalizeTraceArrayLike(trace.y);
  const normalizedZ =
    decodePlotlyBinaryArray(trace.z) ?? normalizeTraceArrayLike(trace.z);

  return {
    ...trace,
    x: normalizeEpochLikeArray(normalizedX),
    y: normalizedY,
    z: normalizedZ,
    text: normalizeTraceArrayLike(trace.text),
    customdata: normalizeTraceArrayLike(trace.customdata),
  };
};

const normalizePlotlyAnnotations = (annotations, compact = false) => {
  if (!Array.isArray(annotations)) {
    return annotations;
  }

  let topLeftOffset = 0;

  return annotations.map((annotation) => {
    if (!isPlainObject(annotation)) {
      return annotation;
    }

    const shouldMoveAwayFromModebar =
      annotation.xref === "paper" &&
      annotation.yref === "paper" &&
      typeof annotation.x === "number" &&
      typeof annotation.y === "number" &&
      annotation.x >= 0.85 &&
      annotation.y >= 1;

    if (!shouldMoveAwayFromModebar) {
      return annotation;
    }

    const normalizedAnnotation = {
      ...annotation,
      x: 0.01,
      xanchor: "left",
      align: "left",
      y: compact ? 1.12 - topLeftOffset : 1.14 - topLeftOffset,
      yanchor: "top",
    };
    topLeftOffset += compact ? 0.08 : 0.1;
    return normalizedAnnotation;
  });
};

const buildSeriesFigureFromValues = ({
  values,
  xValues = null,
  title = "Portfolio Equity Curve",
  yaxisTitle = "Value",
  metrics = null,
  seriesName = "Portfolio Value",
}) => {
  if (!Array.isArray(values) || values.length === 0) {
    return createNoticeFigure(
      "This report did not include plottable series data.",
      title,
    );
  }

  const normalizedPoints = values
    .map((value, index) => {
      const numericValue =
        typeof value === "number"
          ? value
          : typeof value === "string" && value.trim() !== ""
            ? Number(value)
            : NaN;
      return {
        x:
          Array.isArray(xValues) && xValues[index] !== undefined
            ? xValues[index]
            : index + 1,
        y: Number.isFinite(numericValue) ? numericValue : null,
      };
    })
    .filter((point) => point.y !== null);

  if (normalizedPoints.length === 0) {
    return createNoticeFigure(
      "This report only contained non-numeric series values.",
      title,
    );
  }

  const annotationLines = [];
  if (isPlainObject(metrics)) {
    [
      ["Initial_Portfolio", "Initial"],
      ["Final_Portfolio", "Final"],
      ["Cumulative_Return", "Return"],
      ["Annualized_Return", "Annualized"],
      ["Volatility", "Volatility"],
      ["Max_Drawdown", "Max Drawdown"],
    ].forEach(([key, label]) => {
      const value = metrics[key];
      if (value === null || value === undefined || value === "") return;
      annotationLines.push(`${label}: ${formatMetricValue(value)}`);
    });
  }

  const traces = [
    {
      x: normalizedPoints.map((point) => point.x),
      y: normalizedPoints.map((point) => point.y),
      type: "scatter",
      mode: "lines",
      name: seriesName,
      line: { color: "#2563eb", width: 2.5 },
    },
  ];

  const initialPortfolio = metrics?.Initial_Portfolio;
  if (isFiniteNumber(initialPortfolio)) {
    traces.push({
      x: normalizedPoints.map((point) => point.x),
      y: normalizedPoints.map(() => initialPortfolio),
      type: "scatter",
      mode: "lines",
      name: "Initial Capital",
      line: { color: "#ef4444", width: 1.6, dash: "dash" },
    });
  }

  return {
    data: traces,
    layout: {
      title: { text: title },
      template: "plotly_white",
      height: 430,
      hovermode: "x unified",
      margin: { t: 70, r: 32, b: 70, l: 60 },
      xaxis: {
        title:
          Array.isArray(xValues) && xValues.length ? "Date" : "Observation",
        automargin: true,
      },
      yaxis: {
        title: yaxisTitle,
        automargin: true,
      },
      annotations: annotationLines.length
        ? [
            {
              text: annotationLines.join("<br>"),
              x: 1,
              y: 1.14,
              xref: "paper",
              yref: "paper",
              xanchor: "right",
              yanchor: "top",
              align: "right",
              showarrow: false,
              bgcolor: "rgba(248,250,252,0.94)",
              bordercolor: "#cbd5e1",
              borderwidth: 1,
              font: { size: 11, color: "#334155" },
            },
          ]
        : [],
    },
  };
};

const legacyBacktestPayloadToFigure = (value) => {
  if (!isPlainObject(value)) {
    return null;
  }

  if (Array.isArray(value.portfolio_value)) {
    return buildSeriesFigureFromValues({
      values: value.portfolio_value,
      xValues: Array.isArray(value.dates) ? value.dates : null,
      title: "Stock Valuation",
      yaxisTitle: "Stock Valuation",
      metrics: isPlainObject(value.metrics) ? value.metrics : null,
      seriesName: "Stock Valuation",
    });
  }

  if (Array.isArray(value.equity_curve)) {
    return buildSeriesFigureFromValues({
      values: value.equity_curve,
      xValues: Array.isArray(value.dates) ? value.dates : null,
      title: "Portfolio Equity Curve",
      yaxisTitle: "Portfolio Value",
      metrics: isPlainObject(value.metrics) ? value.metrics : null,
      seriesName: "Portfolio Value",
    });
  }

  const placeholderText = [
    value.dummy,
    value.strategy,
    value.portfolio,
    value.equity_curve,
  ]
    .filter((item) => typeof item === "string")
    .join(" ");
  if (
    placeholderText &&
    /dummy|placeholder|omitted|simulate/i.test(placeholderText)
  ) {
    return createNoticeFigure(
      "This backtest run produced placeholder plot output. Re-run after the latest generation fixes.",
      "Plot Not Generated",
    );
  }

  return null;
};

const parsePlotlyFigure = (figureData) => {
  try {
    if (!figureData) return null;
    if (typeof figureData === "string") {
      const trimmed = figureData.trim();
      if (!trimmed) return null;
      if (!trimmed.startsWith("{") && !trimmed.startsWith("[")) {
        return null;
      }
      const parsed = JSON.parse(trimmed);
      return legacyBacktestPayloadToFigure(parsed) || parsed;
    }
    if (typeof figureData === "object") {
      return legacyBacktestPayloadToFigure(figureData) || figureData;
    }
    return null;
  } catch (err) {
    console.error("Failed to parse Plotly figure JSON", err);
    return null;
  }
};

const isPlotlyTrace = (trace) =>
  isPlainObject(trace) &&
  (Array.isArray(trace.x) ||
    Array.isArray(trace.y) ||
    Array.isArray(trace.z) ||
    Array.isArray(trace.values) ||
    typeof trace.type === "string");

const isPlotlyFigure = (value) =>
  isPlainObject(value) &&
  Array.isArray(value.data) &&
  (value.data.length === 0 || value.data.every(isPlotlyTrace)) &&
  (isPlainObject(value.layout) || value.data.length > 0);

const isYearLikeNumber = (value) =>
  typeof value === "number" &&
  Number.isFinite(value) &&
  value >= 1900 &&
  value <= 2100 &&
  Math.abs(value - Math.round(value)) < 1e-6;

const normalizeYearAxisFigure = (figure) => {
  if (!isPlotlyFigure(figure)) {
    return figure;
  }

  const xValues = (figure.data || [])
    .flatMap((trace) => (Array.isArray(trace.x) ? trace.x : []))
    .map((value) => {
      if (typeof value === "number") return value;
      if (typeof value === "string" && value.trim()) {
        const parsed = Number(value);
        return Number.isFinite(parsed) ? parsed : null;
      }
      return null;
    })
    .filter((value) => value !== null);

  if (xValues.length === 0 || !xValues.every(isYearLikeNumber)) {
    return figure;
  }

  const minYear = Math.min(...xValues);
  const maxYear = Math.max(...xValues);

  return {
    ...figure,
    layout: {
      ...figure.layout,
      xaxis: {
        ...figure.layout?.xaxis,
        type: "linear",
        tickmode: "linear",
        tick0: Math.floor(minYear),
        dtick: 1,
        tickformat: "d",
      },
    },
  };
};

const normalizePlotlyFigures = (figureData) => {
  const parsed = parsePlotlyFigure(figureData);
  if (!parsed) return [];

  if (isPlotlyFigure(parsed)) {
    return [
      normalizeYearAxisFigure({
        ...parsed,
        data: (parsed.data || []).map(normalizePlotlyTrace),
        layout: {
          ...parsed.layout,
          annotations: normalizePlotlyAnnotations(parsed.layout?.annotations),
        },
      }),
    ];
  }

  if (Array.isArray(parsed)) {
    return parsed.filter(isPlotlyFigure).map((figure) =>
      normalizeYearAxisFigure({
        ...figure,
        data: (figure.data || []).map(normalizePlotlyTrace),
        layout: {
          ...figure.layout,
          annotations: normalizePlotlyAnnotations(figure.layout?.annotations),
        },
      }),
    );
  }

  return [];
};

const isRecordArray = (value) =>
  Array.isArray(value) && value.length > 0 && value.every(isPlainObject);

const getRecordTableColumns = (rows = []) =>
  Array.from(
    rows.reduce((columns, row) => {
      Object.keys(row || {}).forEach((key) => columns.add(key));
      return columns;
    }, new Set()),
  );

const BACKTEST_TABLE_HIDDEN_COLUMNS = new Set([
  "Gain_to_Loss_Ratio_Note",
  "profit_factor_note",
]);

const normalizeBacktestTableRows = (rows = []) =>
  rows.map((row) => {
    if (!isPlainObject(row)) {
      return row;
    }

    const normalizedRow = { ...row };
    const winningTrades = Number(row.winning_trades);
    const losingTrades = Number(row.losing_trades);
    const existingProfitFactor = row.profit_factor;

    // Normalize legacy "Infinity" string from old saved JSON files
    // — compute from actual trade data: total gross profit = avgWin * winningTrades
    if (
      existingProfitFactor === "Infinity" ||
      existingProfitFactor === "infinity"
    ) {
      const avgWin = Number(row.avg_win ?? row.Avg_Win ?? row["Avg Win"] ?? 0);
      normalizedRow.profit_factor =
        Number.isFinite(winningTrades) && winningTrades > 0
          ? Math.round(avgWin * winningTrades * 100) / 100
          : 0;
      if (!normalizedRow.profit_factor_note) {
        normalizedRow.profit_factor_note = "no losing trades";
      }
    }

    const isMissingProfitFactor =
      normalizedRow.profit_factor === null ||
      normalizedRow.profit_factor === undefined ||
      normalizedRow.profit_factor === "" ||
      normalizedRow.profit_factor === 0 ||
      normalizedRow.profit_factor === "0";

    if (
      isMissingProfitFactor &&
      Number.isFinite(winningTrades) &&
      Number.isFinite(losingTrades) &&
      winningTrades > 0 &&
      losingTrades === 0
    ) {
      const avgWin = Number(row.avg_win ?? row.Avg_Win ?? row["Avg Win"] ?? 0);
      normalizedRow.profit_factor =
        Math.round(avgWin * winningTrades * 100) / 100;
      normalizedRow.profit_factor_note = "No losing trades";
    }

    Object.keys(normalizedRow).forEach((key) => {
      if (
        key.toLowerCase().includes("year") &&
        typeof normalizedRow[key] === "number"
      ) {
        normalizedRow[key] = String(normalizedRow[key]);
      }
    });

    return normalizedRow;
  });

const getBacktestTableColumns = (rows = []) =>
  getRecordTableColumns(rows).filter(
    (column) => !BACKTEST_TABLE_HIDDEN_COLUMNS.has(column),
  );

const RESULT_COLUMN_LABELS = {
  SYMBOL: "Stock",
  TICKER: "Ticker",
  SECTOR: "Sector",
  INDUSTRY: "Sector",
  FISCALYEAR: "Fiscal Year",
  HOLDYEAR: "Hold Year",
  SCREENWINDOW: "Screen Window",
  SCREENSTARTYEAR: "Screen Start Year",
  SCREENENDYEAR: "Screen End Year",
  QUALIFIEDYEARS: "Qualified Years",
  QUALIFIED: "Qualified",
  WORSTYEARMINIMUM: "Worst-Year Minimum",
  AVERAGEROE: "Average ROE",
  AVERAGEROCE: "Average ROCE",
  RETURNONEQUITY: "Return On Equity",
  RETURNONCAPITALEMPLOYED: "Return On Capital Employed",
  MARKETCAP: "Market Cap",
};

const normalizeColumnName = (column) =>
  String(column ?? "")
    .replace(/[\s_-]+/g, "")
    .toUpperCase();

const humanizeColumnName = (column) =>
  String(column ?? "")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());

const getDisplayColumnLabel = (column) => {
  const normalized = normalizeColumnName(column);
  return RESULT_COLUMN_LABELS[normalized] || humanizeColumnName(column);
};

const getResultDisplayColumns = (resultPreview) => {
  const columns = resultPreview?.columns || [];
  const hasFiscalYear = columns.some(
    (column) => normalizeColumnName(column) === "FISCALYEAR",
  );
  const sectorKey = columns.find(
    (column) => normalizeColumnName(column) === "SECTOR",
  );
  const industryKey = columns.find(
    (column) => normalizeColumnName(column) === "INDUSTRY",
  );
  const displayColumns = [];
  const seenIds = new Set();

  columns.forEach((column) => {
    const normalized = normalizeColumnName(column);

    if (hasFiscalYear && normalized === "PERIOD") {
      return;
    }

    if (normalized === "SECTOR" || normalized === "INDUSTRY") {
      if (seenIds.has("SECTOR")) {
        return;
      }
      seenIds.add("SECTOR");
      displayColumns.push({
        id: "SECTOR",
        label: "Sector",
        dataKeys: [sectorKey, industryKey].filter(Boolean),
      });
      return;
    }

    if (seenIds.has(normalized)) {
      return;
    }

    seenIds.add(normalized);
    displayColumns.push({
      id: normalized || String(column),
      label: getDisplayColumnLabel(column),
      dataKeys: [column],
    });
  });

  return displayColumns;
};

const getDisplayColumnValue = (row, displayColumn) => {
  const dataKeys = displayColumn?.dataKeys || [];
  for (const key of dataKeys) {
    const value = row?.[key];
    if (value !== null && value !== undefined && String(value).trim() !== "") {
      return value;
    }
  }
  return "";
};

const formatTableCellValue = (value) => {
  if (value == null) return "";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) return value.join(", ");
  return String(value);
};

const useElementWidth = () => {
  const ref = useRef(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const element = ref.current;
    if (!element) return undefined;

    const updateWidth = () => {
      const nextWidth = element.getBoundingClientRect().width;
      setWidth((currentWidth) =>
        Math.abs(currentWidth - nextWidth) > 1 ? nextWidth : currentWidth,
      );
    };

    updateWidth();

    const observer = new ResizeObserver((entries) => {
      const nextWidth = entries[0]?.contentRect?.width || 0;
      setWidth((currentWidth) =>
        Math.abs(currentWidth - nextWidth) > 1 ? nextWidth : currentWidth,
      );
    });

    observer.observe(element);
    window.addEventListener("resize", updateWidth);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", updateWidth);
    };
  }, []);

  return [ref, width];
};

const getResponsivePlotColumns = (containerWidth) => {
  if (containerWidth >= 1180) return 2;
  if (containerWidth >= 820) return 2;
  return 1;
};

const getResponsivePlotWidth = (containerWidth, columns) => {
  if (!containerWidth) return 0;
  const gap = 8;
  const effectiveWidth = Math.max(containerWidth - (columns - 1) * gap, 0);
  return columns > 1 ? effectiveWidth / columns : effectiveWidth;
};

const getPlotHeight = (figure, plotWidth = 0, compact = false) => {
  const layout = figure?.layout || {};
  const traceCount = figure?.data?.length || 0;
  const hasSubplots = layout.grid?.rows || layout.yaxis2 || layout.xaxis2;
  const numRows = layout.grid?.rows || (hasSubplots ? 2 : 1);
  const layoutHeight = isFiniteNumber(layout.height)
    ? Number(layout.height)
    : null;
  const hasRangeSlider = isTimeSeriesFigure(figure) && !isHeatmapFigure(figure);
  const sliderPadding = hasRangeSlider ? 40 : 0;
  const primaryType = getPrimaryTraceType(figure);
  const {
    count: categoryCount,
    maxLabelLength,
    avgLabelLength,
  } = getFigureCategoryStats(figure);

  if (primaryType && PIE_LIKE_TRACE_TYPES.has(primaryType)) {
    const pieBase = compact ? 500 : 720;
    const categoryPadding = categoryCount * (compact ? 18 : 26);
    const labelPadding = maxLabelLength * (compact ? 4 : 6);
    const desiredHeight =
      layoutHeight ?? pieBase + categoryPadding + labelPadding;
    return clamp(desiredHeight, compact ? 420 : 640, compact ? 820 : 1100);
  }

  if (isBarLikeFigure(figure) && categoryCount > 0) {
    const barTrace = getPrimaryBarTrace(figure);
    const orientation = String(barTrace?.orientation || "").toLowerCase();
    if (
      orientation === "h" &&
      (categoryCount >= 8 || maxLabelLength > 12 || avgLabelLength > 9)
    ) {
      const desiredHeight =
        layoutHeight ??
        (compact ? 320 + categoryCount * 30 : 360 + categoryCount * 36);
      return clamp(desiredHeight, compact ? 360 : 520, compact ? 920 : 1280);
    }
    if (categoryCount >= 10 || maxLabelLength > 12) {
      const desiredHeight = layoutHeight ?? (compact ? 420 : 580);
      return clamp(desiredHeight, compact ? 360 : 520, compact ? 760 : 900);
    }
  }

  if (isHeatmapFigure(figure)) {
    const desiredHeight = layoutHeight ?? (compact ? 460 : 680);
    return clamp(desiredHeight, compact ? 380 : 560, compact ? 760 : 960);
  }

  if (primaryType === "scatter" && traceCount > 5) {
    const desiredHeight = layoutHeight ?? (compact ? 460 : 620);
    return clamp(desiredHeight, compact ? 380 : 520, compact ? 760 : 920);
  }

  if (compact) {
    const widthDrivenBase =
      plotWidth > 0
        ? Math.round(Math.max(400, plotWidth * (hasSubplots ? 1.15 : 0.95)))
        : hasSubplots
          ? 600
          : 500;
    const tracePadding =
      traceCount > 4 ? Math.min(180, traceCount * 14) : traceCount * 10;
    const rowPadding = (numRows - 1) * 90;
    const desiredHeight =
      layoutHeight ??
      widthDrivenBase + tracePadding + rowPadding + sliderPadding;
    return clamp(desiredHeight, 300, hasSubplots ? 440 : 400);
  }

  const widthDrivenBase =
    plotWidth > 0
      ? Math.round(Math.max(420, plotWidth * (hasSubplots ? 0.86 : 0.74)))
      : hasSubplots
        ? 620
        : 500;
  const tracePadding =
    traceCount > 4 ? Math.min(220, traceCount * 18) : traceCount * 12;
  const rowPadding = (numRows - 1) * 110;
  const desiredHeight =
    layoutHeight ?? widthDrivenBase + tracePadding + rowPadding + sliderPadding;
  return clamp(desiredHeight, 360, hasSubplots ? 560 : 480);
};

const isHeatmapFigure = (figure) =>
  figure?.data?.some(
    (trace) => trace.type === "heatmap" || trace.type === "contour",
  );

const PIE_LIKE_TRACE_TYPES = new Set([
  "pie",
  "sunburst",
  "treemap",
  "funnelarea",
]);

const getPrimaryTraceType = (figure) =>
  String(figure?.data?.[0]?.type || "").toLowerCase();

const isPieLikeFigure = (figure) =>
  figure?.data?.some((trace) =>
    PIE_LIKE_TRACE_TYPES.has(String(trace?.type || "").toLowerCase()),
  );

const isBarLikeFigure = (figure) =>
  (figure?.data || []).length > 0 &&
  (figure?.data || []).every(
    (trace) => String(trace?.type || "").toLowerCase() === "bar",
  );

const getPrimaryBarTrace = (figure) =>
  (figure?.data || []).find(
    (trace) => String(trace?.type || "").toLowerCase() === "bar",
  ) || null;

const getFigureCategoryLabels = (figure) => {
  if (isPieLikeFigure(figure)) {
    return Array.isArray(figure?.data?.[0]?.labels)
      ? figure.data[0].labels
      : [];
  }

  if (isBarLikeFigure(figure)) {
    const barTrace = getPrimaryBarTrace(figure);
    if (!barTrace) return [];
    const orientation = String(barTrace.orientation || "").toLowerCase();
    const source = orientation === "h" ? barTrace.y : barTrace.x;
    return Array.isArray(source) ? source : [];
  }

  return [];
};

const getFigureCategoryStats = (figure) => {
  const labels = getFigureCategoryLabels(figure)
    .map((value) => String(value ?? "").trim())
    .filter(Boolean);

  if (labels.length === 0) {
    return { count: 0, maxLabelLength: 0, avgLabelLength: 0 };
  }

  const lengths = labels.map((label) => label.length);
  const maxLabelLength = Math.max(...lengths);
  const avgLabelLength =
    lengths.reduce((sum, len) => sum + len, 0) / lengths.length;
  return { count: labels.length, maxLabelLength, avgLabelLength };
};

const isTimeSeriesFigure = (figure) => {
  const layout = figure?.layout || {};
  if (layout.xaxis?.type === "date") return true;
  const xTitle =
    typeof layout.xaxis?.title === "string"
      ? layout.xaxis.title
      : layout.xaxis?.title?.text || "";
  if (/date/i.test(xTitle)) return true;
  const firstTrace = (figure?.data || [])[0];
  const sample = firstTrace?.x?.[0];
  if (typeof sample === "string" && /^\d{4}-\d{2}-\d{2}/.test(sample))
    return true;
  return false;
};

const getRangeSliderXAxis = (figure) => {
  if (!isTimeSeriesFigure(figure) || isHeatmapFigure(figure)) return {};
  return {
    rangeslider: {
      visible: true,
      thickness: 0.06,
      bgcolor: "rgba(30,41,59,0.35)",
      bordercolor: "rgba(100,116,139,0.3)",
      borderwidth: 1,
    },
    type: "date",
  };
};

const getLegendTraceCount = (figure) =>
  (figure?.data || []).filter((trace) => trace?.showlegend !== false).length;

const getMeaningfulLegendNames = (figure) =>
  (figure?.data || [])
    .filter((trace) => trace?.showlegend !== false)
    .map((trace) => String(trace?.name || "").trim())
    .filter((name) => name && !/^trace\s+\d+$/i.test(name));

const getLegendPresentation = (figure, plotWidth = 0) => {
  const traceCount = getLegendTraceCount(figure);
  const legendNames = getMeaningfulLegendNames(figure);
  const maxLegendNameLength =
    legendNames.length > 0
      ? Math.max(...legendNames.map((name) => name.length))
      : 0;
  const avgLegendNameLength =
    legendNames.length > 0
      ? legendNames.reduce((sum, name) => sum + name.length, 0) /
        legendNames.length
      : 0;

  const useSidebar =
    traceCount >= 7 ||
    maxLegendNameLength >= 18 ||
    avgLegendNameLength >= 12 ||
    (plotWidth > 0 && plotWidth >= 1200 && traceCount >= 6);

  return {
    traceCount,
    legendNames,
    maxLegendNameLength,
    avgLegendNameLength,
    useSidebar,
  };
};

const getLegendRowCount = (traceCount, plotWidth = 0) => {
  if (traceCount <= 1) return 0;
  if (plotWidth > 0 && plotWidth < 640) return Math.ceil(traceCount / 2);
  if (plotWidth > 0 && plotWidth < 900) return Math.ceil(traceCount / 3);
  return Math.ceil(traceCount / 4);
};

const getLegendLayout = (figure, plotWidth = 0) => {
  const { traceCount, maxLegendNameLength, useSidebar } = getLegendPresentation(
    figure,
    plotWidth,
  );
  if (traceCount <= 1) {
    return {};
  }

  if (isPieLikeFigure(figure)) {
    return {};
  }

  if (useSidebar) {
    return {
      orientation: "v",
      yanchor: "top",
      y: 1,
      xanchor: "left",
      x: 1.02,
      font: { size: 10 },
      traceorder: "normal",
      itemsizing: "constant",
      bgcolor: "rgba(255,255,255,0.88)",
      bordercolor: "rgba(148,163,184,0.45)",
      borderwidth: 1,
      title: { text: "Series", font: { size: 11 } },
      itemclick: "toggleothers",
      itemdoubleclick: "toggle",
    };
  }

  const legendRows = getLegendRowCount(traceCount, plotWidth);
  const denseLegend = traceCount >= 6;
  const baseY = plotWidth > 0 && plotWidth < 700 ? -0.4 : -0.35;
  const extraRowOffset = legendRows > 1 ? (legendRows - 1) * 0.12 : 0;

  return {
    orientation: "h",
    yanchor: "top",
    y: baseY - extraRowOffset,
    xanchor: "center",
    x: 0.5,
    font: {
      size: denseLegend ? (plotWidth > 0 && plotWidth < 700 ? 9 : 10) : 11,
    },
    traceorder: "normal",
    itemsizing: "constant",
    bgcolor: "rgba(255,255,255,0.78)",
    bordercolor: "rgba(148,163,184,0.35)",
    borderwidth: 1,
    entrywidthmode: "pixels",
    entrywidth: maxLegendNameLength > 14 ? 125 : traceCount <= 4 ? 110 : 95,
    itemclick: "toggleothers",
    itemdoubleclick: "toggle",
  };
};

const getChartMargin = (figure, plotWidth = 0, compact = false) => {
  const traceCount = getLegendTraceCount(figure);
  const { useSidebar, maxLegendNameLength } = getLegendPresentation(
    figure,
    plotWidth,
  );
  const hasSubplots =
    figure?.layout?.grid?.rows ||
    figure?.layout?.yaxis2 ||
    figure?.layout?.xaxis2;
  const hasAnnotations =
    Array.isArray(figure?.layout?.annotations) &&
    figure.layout.annotations.length > 0;
  const legendRows = getLegendRowCount(traceCount, plotWidth);
  const legendBottomPadding =
    traceCount > 1
      ? (compact ? 45 : 75) + Math.max(0, legendRows - 1) * (compact ? 22 : 26)
      : 0;
  const primaryType = getPrimaryTraceType(figure);
  const {
    count: categoryCount,
    maxLabelLength,
    avgLabelLength,
  } = getFigureCategoryStats(figure);

  if (primaryType && PIE_LIKE_TRACE_TYPES.has(primaryType)) {
    const sideMargin = compact
      ? Math.min(120, 40 + maxLabelLength * 3)
      : Math.min(220, 90 + maxLabelLength * 5);
    return {
      t: compact ? 60 : 110,
      r: sideMargin,
      b: compact ? 50 : 80,
      l: sideMargin,
      pad: compact ? 2 : 8,
    };
  }

  if (isBarLikeFigure(figure) && categoryCount > 0) {
    const barTrace = getPrimaryBarTrace(figure);
    const orientation = String(barTrace?.orientation || "").toLowerCase();
    if (
      orientation === "h" &&
      (categoryCount >= 8 || maxLabelLength > 12 || avgLabelLength > 9)
    ) {
      return {
        t: compact ? 42 : 88,
        r: compact ? 28 : 48,
        b: compact ? 36 : 64,
        l: compact
          ? Math.min(150, 60 + maxLabelLength * 5)
          : Math.min(280, 110 + maxLabelLength * 8),
        pad: compact ? 0 : 8,
      };
    }
  }

  if (useSidebar) {
    const rightMargin = compact
      ? Math.min(180, 90 + maxLegendNameLength * 4)
      : Math.min(320, 150 + maxLegendNameLength * 6);
    return {
      t: hasAnnotations ? (compact ? 52 : 92) : compact ? 32 : 76,
      r: rightMargin,
      b: compact ? 52 : 78,
      l: compact ? 38 : 68,
      pad: compact ? 0 : 8,
    };
  }

  if (compact) {
    return {
      t: hasAnnotations ? 52 : 28,
      r: 10,
      b: hasSubplots || traceCount > 1 ? 55 + legendBottomPadding : 50,
      l: 36,
      pad: 0,
    };
  }

  return {
    t: hasAnnotations
      ? plotWidth < 700
        ? 100
        : 88
      : plotWidth < 700
        ? 84
        : 72,
    r: 28,
    b:
      hasSubplots || traceCount > 1
        ? (plotWidth < 700 ? 95 : 85) + legendBottomPadding
        : 85,
    l: 62,
    pad: 8,
  };
};

const isHtmlDocument = (value) => {
  if (typeof value !== "string") return false;
  return /<\s*!doctype\s+html|<\s*html[\s>]/i.test(value.trim().slice(0, 200));
};

const looksLikeHtml = (value) => {
  if (typeof value !== "string") return false;
  return /<\s*(?:!doctype\s+html|html|table|thead|tbody|tr|td|th|div|section|article|style|svg|body)[\s>]/i.test(
    value.trim().slice(0, 200),
  );
};

const escapeHtml = (value) =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const buildHtmlDownloadContent = (title, payload, report) => {
  const htmlSource =
    (typeof report?.html === "string" &&
      looksLikeHtml(report.html) &&
      report.html.trim()) ||
    (isPlainObject(payload) &&
      typeof payload.html === "string" &&
      payload.html.trim()) ||
    (typeof payload === "string" && looksLikeHtml(payload) && payload.trim()) ||
    (looksLikeHtml(payload) ? payload : null);

  if (htmlSource) {
    if (isHtmlDocument(htmlSource)) {
      return htmlSource;
    }
    return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title || "backtest-report")}</title>
  <style>
    body { font-family: Arial, sans-serif; margin: 24px; background: #f8fafc; color: #0f172a; }
    table { width: 100%; border-collapse: collapse; background: #fff; }
    th, td { border: 1px solid #cbd5e1; padding: 10px 12px; text-align: left; }
    th { background: #e2e8f0; }
  </style>
</head>
<body>
${htmlSource}
</body>
</html>`;
  }

  const prettyJson = JSON.stringify(payload ?? report, null, 2);
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title || "backtest-report")}</title>
  <style>
    body { font-family: Arial, sans-serif; margin: 24px; background: #f8fafc; color: #0f172a; }
    h1 { font-size: 20px; margin: 0 0 16px; }
    pre { white-space: pre-wrap; word-break: break-word; background: #fff; border: 1px solid #cbd5e1; border-radius: 12px; padding: 16px; }
  </style>
</head>
<body>
  <h1>${escapeHtml(title || "Backtest Report")}</h1>
  <pre>${escapeHtml(prettyJson)}</pre>
</body>
</html>`;
};

const downloadHtmlReport = (report, payload, title) => {
  const html = buildHtmlDownloadContent(title, payload, report);
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${
    (title || "backtest-report")
      .replace(/[^a-z0-9._-]+/gi, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "") || "backtest-report"
  }.html`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
};

const humanizeReportName = (name = "") => {
  const baseName = String(name).split(/[\\/]/).pop() || "";
  return baseName
    .replace(/_\d{8}_\d{6}(?=\.(?:html|json)$)/i, "")
    .replace(/\.(html|json)$/i, "")
    .replace(/_/g, " ")
    .trim()
    .replace(/\b[a-z]/g, (char) => char.toUpperCase());
};

const getBacktestReportLabel = (report) => {
  const reportName = String(report?.name || "");
  const meta = parseBacktestReportMeta(report?.name);

  if (/portfolio_summary/i.test(reportName)) {
    return "Portfolio Summary";
  }

  if (/portfolio_equity_curve/i.test(reportName)) {
    return "Portfolio Equity Curve";
  }

  if (/trading_results/i.test(reportName)) {
    return "Trading Results";
  }

  if (/trade_analysis/i.test(reportName)) {
    return "Trade Analysis";
  }

  if (meta.kind === "strategy_plot") {
    return "Strategy Plot";
  }

  if (meta.kind === "portfolio_value") {
    return "Stock Valuation";
  }

  return humanizeReportName(report?.name);
};

const formatMetricValue = (value) => {
  if (value === null || value === undefined) return "N/A";
  // Legacy: some saved JSON files may still contain the "Infinity" string
  if (value === "Infinity" || value === "-Infinity") return "N/A";
  if (typeof value === "number" && Number.isFinite(value)) {
    return value.toLocaleString(undefined, { maximumFractionDigits: 2 });
  }
  return String(value);
};

const PORTFOLIO_SUMMARY_METRIC_ORDER = [
  "Start_Date",
  "End_Date",
  "Initial_Portfolio",
  "Final_Portfolio",
  "Cumulative_Return",
  "Annualized_Return",
  "Volatility",
  "Max_Drawdown",
  "Sharpe_Ratio",
  "Gain_to_Loss_Ratio",
  "Trading_Days",
  "Active_Return_Days",
];

const PORTFOLIO_SUMMARY_METRIC_LABELS = {
  Start_Date: "Start Date",
  End_Date: "End Date",
  Initial_Portfolio: "Initial Capital",
  Final_Portfolio: "Final Value",
  Cumulative_Return: "Total Return",
  Annualized_Return: "Annualized Return",
  Volatility: "Volatility",
  Max_Drawdown: "Max Drawdown",
  Sharpe_Ratio: "Sharpe Ratio",
  Gain_to_Loss_Ratio: "Gain/Loss Ratio",
  Trading_Days: "Trading Days",
  Active_Return_Days: "Active Return Days",
};

const PORTFOLIO_SUMMARY_HIDDEN_KEYS = new Set(["Ticker"]);

const PORTFOLIO_SUMMARY_CURRENCY_KEYS = new Set([
  "Initial_Portfolio",
  "Final_Portfolio",
]);
const PORTFOLIO_SUMMARY_PERCENT_KEYS = new Set([
  "Cumulative_Return",
  "Annualized_Return",
  "Volatility",
  "Max_Drawdown",
]);

const formatPortfolioSummaryMetricValue = (key, value) => {
  if (value === null || value === undefined || value === "") return "N/A";

  const numericValue =
    typeof value === "number"
      ? value
      : typeof value === "string" && value.trim() !== ""
        ? Number(value)
        : NaN;

  if (!Number.isFinite(numericValue)) {
    return String(value);
  }

  if (PORTFOLIO_SUMMARY_CURRENCY_KEYS.has(key)) {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 2,
    }).format(numericValue);
  }

  if (PORTFOLIO_SUMMARY_PERCENT_KEYS.has(key)) {
    return `${numericValue.toLocaleString(undefined, { maximumFractionDigits: 2 })}%`;
  }

  return numericValue.toLocaleString(undefined, { maximumFractionDigits: 2 });
};

const getOrderedPortfolioSummaryMetrics = (metrics = {}) => {
  const entries = Object.entries(metrics || {}).filter(
    ([key]) => !PORTFOLIO_SUMMARY_HIDDEN_KEYS.has(key) && !/_note$/i.test(key),
  );
  const used = new Set();
  const ordered = [];

  PORTFOLIO_SUMMARY_METRIC_ORDER.forEach((key) => {
    if (Object.prototype.hasOwnProperty.call(metrics || {}, key)) {
      ordered.push([key, metrics[key]]);
      used.add(key);
    }
  });

  entries.forEach(([key, value]) => {
    if (!used.has(key)) {
      ordered.push([key, value]);
    }
  });

  return ordered;
};

const isPortfolioSummaryPayload = (report, payload) => {
  const reportName = String(report?.name || "");
  return (
    /portfolio_summary/i.test(reportName) ||
    (isPlainObject(payload) &&
      isPlainObject(payload.metrics) &&
      Object.keys(payload.metrics).some(
        (key) => PORTFOLIO_SUMMARY_METRIC_LABELS[key],
      ))
  );
};

const getPortfolioSummaryMetricTone = (key, value, metrics = {}) => {
  const numericValue =
    typeof value === "number"
      ? value
      : typeof value === "string" && value.trim() !== ""
        ? Number(value)
        : NaN;

  if (!Number.isFinite(numericValue)) return "";

  if (key === "Final_Portfolio") {
    const initialValue =
      typeof metrics?.Initial_Portfolio === "number"
        ? metrics.Initial_Portfolio
        : Number(metrics?.Initial_Portfolio);
    if (Number.isFinite(initialValue) && initialValue > 0) {
      return numericValue >= initialValue ? "positive" : "negative";
    }
  }

  if (
    [
      "Cumulative_Return",
      "Annualized_Return",
      "Sharpe_Ratio",
      "Gain_to_Loss_Ratio",
    ].includes(key)
  ) {
    return numericValue >= 0 ? "positive" : "negative";
  }

  if (["Volatility", "Max_Drawdown"].includes(key)) {
    return numericValue > 0 ? "negative" : "";
  }

  return "";
};

const parseBacktestReportMeta = (name = "") => {
  const baseName = String(name).split(/[\\/]/).pop() || "";
  const match = baseName.match(
    /^(.*)_(strategy_plot|portfolio_value)_(\d{8}_\d{6})\.(?:json|html)$/i,
  );
  if (!match) {
    return { ticker: null, kind: null };
  }

  return {
    ticker: match[1],
    kind: match[2],
  };
};

const groupBacktestReports = (reports = []) => {
  const grouped = new Map();
  const standalone = [];

  for (const report of reports || []) {
    const meta = parseBacktestReportMeta(report?.name);
    if (
      !meta.ticker ||
      !["strategy_plot", "portfolio_value"].includes(meta.kind)
    ) {
      standalone.push(report);
      continue;
    }

    if (!grouped.has(meta.ticker)) {
      grouped.set(meta.ticker, {
        ticker: meta.ticker,
        strategy: null,
        portfolio: null,
      });
    }

    const entry = grouped.get(meta.ticker);
    if (meta.kind === "strategy_plot") {
      entry.strategy = report;
    } else if (meta.kind === "portfolio_value") {
      entry.portfolio = report;
    }
  }

  return {
    tickerGroups: Array.from(grouped.values()).sort((a, b) =>
      a.ticker.localeCompare(b.ticker),
    ),
    standaloneReports: standalone,
  };
};

const BacktestReportCard = ({
  report,
  compact = false,
  titleOverride = null,
}) => {
  const [cardRef, cardWidth] = useElementWidth();
  // const payload =
  //   report?.json ??
  //   (typeof report?.html === "string" && !looksLikeHtml(report.html)
  //     ? parsePlotlyFigure(report.html)
  //     : null);
  console.log("BACKTEST REPORT", JSON.stringify(report, null, 2));

  const payload =
    report?.json ??
    report?.data ??
    report?.chart ??
    report?.figure ??
    report?.plot ??
    (typeof report?.html === "string" && !looksLikeHtml(report.html)
      ? parsePlotlyFigure(report.html)
      : null);
  console.log("PAYLOAD", payload);
  console.log("NORMALIZED FIGURES", normalizePlotlyFigures(payload));
  const reportTitle = titleOverride || getBacktestReportLabel(report);
  const downloadTitle = humanizeReportName(report?.name);
  const figures = normalizePlotlyFigures(payload);
  const tableRows = isRecordArray(payload)
    ? payload
    : isPlainObject(payload) && isRecordArray(payload.rows)
      ? payload.rows
      : null;
  const normalizedTableRows = tableRows
    ? normalizeBacktestTableRows(tableRows)
    : null;
  const summaryMetrics =
    isPlainObject(payload) && isPlainObject(payload.metrics)
      ? payload.metrics
      : null;
  const isPortfolioSummary = isPortfolioSummaryPayload(report, payload);
  const htmlSource =
    (typeof report?.html === "string" &&
      looksLikeHtml(report.html) &&
      report.html.trim()) ||
    (typeof payload === "string" && looksLikeHtml(payload) && payload.trim()) ||
    (isPlainObject(payload) &&
      typeof payload.html === "string" &&
      payload.html.trim()) ||
    null;

  if (figures.length > 0) {
    const columns = compact ? 1 : getResponsivePlotColumns(cardWidth);
    const plotWidth = getResponsivePlotWidth(cardWidth, columns);
    return (
      <div
        className={
          compact ? "bt-report-card bt-report-card-compact" : "bt-report-card"
        }
        ref={cardRef}
      >
        <div className="bt-report-header">
          <div className="bt-report-title">{reportTitle}</div>
          <button
            className="bt-download-button"
            type="button"
            onClick={() => downloadHtmlReport(report, payload, downloadTitle)}
          >
            Download HTML
          </button>
        </div>
        <div
          className={
            compact
              ? "bt-report-plot-grid bt-report-plot-grid-compact"
              : "bt-report-plot-grid"
          }
        >
          {figures.map((figure, index) => {
            const calculatedHeight = getPlotHeight(figure, plotWidth, compact);
            const isHeatmap = isHeatmapFigure(figure);
            const isPieLike = isPieLikeFigure(figure);
            const chartMargin = getChartMargin(figure, plotWidth, compact);

            // Strip the Plotly title when we already show it in the header
            const figureLayout = { ...figure.layout };
            if (compact && titleOverride) {
              figureLayout.title = { text: "" };
            }

            return (
              <motion.div
                className="bt-report-plot-container"
                key={`${reportTitle}-${index}`}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4 }}
              >
                <Plot
                  data={(figure.data || []).map((trace, i) => {
                    const isLineChart =
                      trace.type === "scatter" ||
                      trace.type === "scattergl" ||
                      !trace.type;
                    const baseColor =
                      trace.line?.color ||
                      trace.marker?.color ||
                      CHART_COLORS[i % CHART_COLORS.length];

                    return {
                      ...trace,
                      marker: {
                        ...trace.marker,
                        color: baseColor,
                      },
                      line: {
                        ...trace.line,
                        width: 3,
                        shape: isLineChart ? "spline" : undefined,
                        smoothing: isLineChart ? 1.1 : undefined,
                        color: baseColor,
                      },
                      fill:
                        isLineChart && (!trace.fill || trace.fill === "none")
                          ? "tozeroy"
                          : trace.fill,
                      fillcolor:
                        isLineChart && !trace.fillcolor
                          ? `rgba(${hexToRgb(baseColor)},0.08)`
                          : trace.fillcolor,
                    };
                  })}
                  layout={{
                    ...CHART_THEME,
                    ...figureLayout,
                    dragmode: "pan",
                    annotations: normalizePlotlyAnnotations(
                      figureLayout.annotations,
                      compact,
                    ),
                    autosize: true,
                    height: Math.max(
                      460,
                      calculatedHeight,
                    ) /* PREMIUM HEIGHT */,
                    showlegend:
                      isHeatmap || isPieLike
                        ? false
                        : (figureLayout.showlegend ??
                          (figure.data?.length || 0) > 1),
                    legend:
                      isHeatmap || isPieLike
                        ? undefined
                        : {
                            orientation: "h" /* TOP LEGENDS */,
                            y: 1.15,
                            x: 0,
                            font: {
                              size: 12,
                              color: "#475569",
                            } /* DARK TEXT FOR LIGHT THEME */,
                            bgcolor: "rgba(0,0,0,0)",
                          },
                    xaxis: {
                      ...figureLayout.xaxis,
                      automargin: true,
                      ...getRangeSliderXAxis(figure),
                    },
                    yaxis: {
                      ...figureLayout.yaxis,
                      automargin: true,
                      fixedrange: false,
                    },
                    margin: {
                      ...figureLayout.margin,
                      ...chartMargin,
                    },
                  }}
                  config={{
                    responsive: true,
                    scrollZoom: true,
                    displayModeBar: "hover",
                    displaylogo: false,
                    toImageButtonOptions: {
                      format: "png",
                      filename: `${reportTitle || "backtest-report"}-${index + 1}`,
                      height: 1000,
                      width: 1500,
                      scale: 2,
                    },
                    modeBarButtonsToRemove: [
                      "lasso2d",
                      "select2d",
                      "autoScale2d",
                      "toggleSpikelines",
                    ],
                  }}
                  useResizeHandler={true}
                  onInitialized={() => {
                    setTimeout(() => {
                      window.dispatchEvent(new Event("resize"));
                    }, 300);
                  }}
                  onUpdate={() => {
                    setTimeout(() => {
                      window.dispatchEvent(new Event("resize"));
                    }, 300);
                  }}
                  style={{ width: "100%", height: `${calculatedHeight}px` }}
                />
              </motion.div>
            );
          })}
        </div>
      </div>
    );
  }

  if (isPortfolioSummary && summaryMetrics) {
    const orderedMetrics = getOrderedPortfolioSummaryMetrics(summaryMetrics);

    return (
      <div className="bt-report-card bt-summary-card" ref={cardRef}>
        <div className="bt-report-header">
          <div className="bt-report-title">{reportTitle}</div>
          <button
            className="bt-download-button"
            type="button"
            onClick={() => downloadHtmlReport(report, payload, downloadTitle)}
          >
            Download HTML
          </button>
        </div>
        <div className="bt-summary-shell">
          <div className="bt-summary-hero">
            <div>
              <div className="bt-summary-eyebrow">Aggregated Backtest</div>
              <h4 className="bt-summary-heading">Portfolio Summary</h4>
              <p className="bt-summary-copy">
                Combined performance across the selected tickers, focused on the
                portfolio-level metrics for this backtest.
              </p>
            </div>
            <div className="bt-summary-badge">
              {tableRows?.length
                ? `${tableRows.length} tickers`
                : "Portfolio metrics"}
            </div>
          </div>

          <div className="bt-summary-metric-grid">
            {orderedMetrics.map(([key, value]) => {
              const tone = getPortfolioSummaryMetricTone(
                key,
                value,
                summaryMetrics,
              );
              return (
                <div
                  key={key}
                  className={`bt-summary-stat${tone ? ` bt-summary-stat-${tone}` : ""}`}
                >
                  <span className="bt-summary-stat-label">
                    {PORTFOLIO_SUMMARY_METRIC_LABELS[key] ||
                      humanizeColumnName(key)}
                  </span>
                  <span className="bt-summary-stat-value">
                    {formatPortfolioSummaryMetricValue(key, value)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  if (normalizedTableRows) {
    const columns = getBacktestTableColumns(normalizedTableRows);
    return (
      <div className="bt-report-card" ref={cardRef}>
        <div className="bt-report-header">
          <div className="bt-report-title">{reportTitle}</div>
          <button
            className="bt-download-button"
            type="button"
            onClick={() => downloadHtmlReport(report, payload, downloadTitle)}
          >
            Download HTML
          </button>
        </div>
        <div className="bt-summary-table-wrap">
          <table className="bt-summary-table">
            <thead>
              <tr>
                {columns.map((column) => (
                  <th key={column}>{humanizeColumnName(column)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {normalizedTableRows.map((row, rowIndex) => (
                <tr key={`${reportTitle}-${rowIndex}`}>
                  {columns.map((column) => (
                    <td key={`${column}-${rowIndex}`}>
                      {formatMetricValue(row?.[column])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (htmlSource) {
    if (!isHtmlDocument(htmlSource)) {
      return (
        <div className="bt-report-card" ref={cardRef}>
          <div className="bt-report-header">
            <div className="bt-report-title">{reportTitle}</div>
            <button
              className="bt-download-button"
              type="button"
              onClick={() => downloadHtmlReport(report, payload, downloadTitle)}
            >
              Download HTML
            </button>
          </div>
          <div
            className="bt-html-fragment"
            dangerouslySetInnerHTML={{ __html: htmlSource }}
          />
        </div>
      );
    }

    return (
      <div className="bt-report-card" ref={cardRef}>
        <div className="bt-report-header">
          <div className="bt-report-title">{reportTitle}</div>
          <button
            className="bt-download-button"
            type="button"
            onClick={() => downloadHtmlReport(report, payload, downloadTitle)}
          >
            Download HTML
          </button>
        </div>
        <iframe
          title={reportTitle}
          srcDoc={htmlSource}
          sandbox="allow-scripts allow-same-origin"
          style={{
            width: "100%",
            minHeight: compact ? "300px" : "360px",
            border: "1px solid #dbe4f0",
            borderRadius: "12px",
            background: "#fff",
          }}
        />
      </div>
    );
  }

  return (
    <div className="bt-report-card" ref={cardRef}>
      <div className="bt-report-header">
        <div className="bt-report-title">{reportTitle}</div>
        <button
          className="bt-download-button"
          type="button"
          onClick={() => downloadHtmlReport(report, payload, downloadTitle)}
        >
          Download HTML
        </button>
      </div>
      <pre className="bt-json-preview">
        {JSON.stringify(payload ?? report, null, 2)}
      </pre>
    </div>
  );
};

// Modern Send Icon
const SendIcon = () => (
  <svg
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.5"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M22 2L11 13"></path>
    <path d="M22 2L15 22L11 13L2 9L22 2Z"></path>
  </svg>
);

// Modern Menu Icon
const MenuIcon = () => (
  <svg
    width="22"
    height="22"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <line x1="3" y1="12" x2="21" y2="12"></line>
    <line x1="3" y1="6" x2="21" y2="6"></line>
    <line x1="3" y1="18" x2="21" y2="18"></line>
  </svg>
);

// Copy Icon
const CopyIcon = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
  >
    <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
  </svg>
);

// Check Icon
const CheckIcon = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.5"
  >
    <polyline points="20 6 9 17 4 12"></polyline>
  </svg>
);

const ChevronIcon = ({ expanded }) => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.5"
    className={`chevron-icon ${expanded ? "expanded" : ""}`}
  >
    <polyline points="6 9 12 15 18 9"></polyline>
  </svg>
);

// Code Block Component
const CodeBlock = ({ title, code, icon }) => {
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="code-block-container">
      <div className="code-block-header">
        <button
          className="code-block-toggle"
          onClick={() => setExpanded((prev) => !prev)}
          type="button"
        >
          <div className="code-block-title">
            <span className="code-icon">{icon}</span>
            <span>{title}</span>
          </div>
          <div className="code-block-toggle-meta" aria-hidden="true">
            <ChevronIcon expanded={expanded} />
          </div>
        </button>
        {expanded && (
          <button
            className={`copy-button ${copied ? "copied" : ""}`}
            onClick={handleCopy}
            type="button"
          >
            {copied ? (
              <>
                <CheckIcon />
                <span>Copied!</span>
              </>
            ) : (
              <>
                <CopyIcon />
                <span>Copy</span>
              </>
            )}
          </button>
        )}
      </div>
      {expanded && (
        <pre className="code-block-content">
          <code>{code}</code>
        </pre>
      )}
    </div>
  );
};

// Typing Indicator
const TypingIndicator = () => (
  <div className="typing-indicator">
    <span></span>
    <span></span>
    <span></span>
  </div>
);

export default function App() {
  const currentPath = window.location.pathname;
  if (currentPath === "/chatbot/user-guide") {
    return <Guide />;
  }
  const [isLoggedIn, setIsLoggedIn] = useState(
    !!localStorage.getItem("user_id"),
  );
  const [query, setQuery] = useState("");
  const [refinedQuery, setRefinedQuery] = useState("");
  const [missingClarifications, setMissingClarifications] = useState([]);
  const [suggestedQueries, setSuggestedQueries] = useState([]);
  const [showRefinePanel, setShowRefinePanel] = useState(false);
  const [finalRefinedQuery, setFinalRefinedQuery] = useState("");
  const [userMessages, setUserMessages] = useState([]);
  const [refined, setRefined] = useState(null);
  const [editedRefinedQuery, setEditedRefinedQuery] = useState("");

  const [activeRefineTab, setActiveRefineTab] = useState("nlq");
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  // const [loading, setLoading] = useState(false);
  const [sessions, setSessions] = useState([]);
  const [error, setError] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [currentChatId, setCurrentChatId] = useState(null);
  const [sortColumn, setSortColumn] = useState(null);
  const [sortDirection, setSortDirection] = useState("asc");
  const [country, setCountry] = useState("India"); // Default country

  // Hybrid-only adaptive workflow modes
  // landing -> analytics -> backtest-loading -> backtest-results
  const [workspaceMode, setWorkspaceMode] = useState("landing");

  // Backtesting state
  const [btTaskId, setBtTaskId] = useState(null);
  const [btStatus, setBtStatus] = useState(null); // null | "PENDING" | "CLARIFY" | "SUCCESS" | "FAILURE" | "ERROR"
  const [btFiles, setBtFiles] = useState([]);
  const [btReports, setBtReports] = useState([]);
  const [btThoughts, setBtThoughts] = useState([]);
  const [btError, setBtError] = useState(null);
  const [btQuery, setBtQuery] = useState(null);
  const [btStructuredQuery, setBtStructuredQuery] = useState(null);
  const [btCot, setBtCot] = useState("");
  const [btFlagNlq, setBtFlagNlq] = useState(null);
  const [btFlagBt, setBtFlagBt] = useState(null);
  const [btBacktestQuery, setBtBacktestQuery] = useState(null);
  const [btMetadata, setBtMetadata] = useState(null);

  // const streamingSections = parseStreamingContent(streamingText);
  // const isPureBacktestFlow = btFlagBt && btFlagNlq === false;
  const isPureBacktestFlow = result?.status === "bt_only";
  // const isHybridQuery = btFlagBt === true && btFlagNlq === true;
  const isHybridQuery = result?.status === "hybrid";
  const screenStatus = result?.status;
  // const showBtRefineTab = btFlagBt && btBacktestQuery;
  const showBtRefineTab =
    result?.status === "bt_only" || result?.status === "hybrid";
  const showNlqRefineTab = !isPureBacktestFlow;

  const fetchSessions = async () => {
    try {
      const userId = localStorage.getItem("user_id");

      if (!userId) return;

      const response = await listSessions(userId);

      console.log("SESSIONS API RESPONSE:", response);

      setSessions(Array.isArray(response) ? response : []);
    } catch (err) {
      console.error("Failed to fetch sessions", err);
    }
  };

  useEffect(() => {
    fetchSessions();
  }, []);

  const btSummaryReport =
    btReports.find((report) => {
      const reportName = String(report?.name || "");
      const payload = report?.json;
      const isPortfolioSummaryByName =
        /(^|[\\/])portfolio_summary_\d{8}_\d{6}\.(json|html)$/i.test(
          reportName,
        );
      const isPortfolioSummaryByPayload =
        payload &&
        typeof payload === "object" &&
        !Array.isArray(payload) &&
        payload.metrics &&
        String(payload.metrics?.Ticker || "").toLowerCase() === "portfolio";
      return isPortfolioSummaryByName || isPortfolioSummaryByPayload;
    }) || null;
  const btRenderableReports = btReports.filter(
    (report) => report !== btSummaryReport,
  );
  const {
    tickerGroups: btTickerGroups,
    standaloneReports: btStandaloneReports,
  } = groupBacktestReports(btRenderableReports);
  const btHasRenderableResults =
    btReports.length > 0 ||
    btFiles.length > 0 ||
    btTickerGroups.length > 0 ||
    btStandaloneReports.length > 0;

  const hasResultTable = React.useMemo(() => {
    return result?.result_preview?.data?.length > 0;
  }, [result]);
  // const visualizationFigures =
  // Array.isArray(result?.visualization?.figures)
  //   ? result.visualization.figures
  //   : Array.isArray(result?.visualization?.data)
  //   ? result.visualization.figures
  //   : Array.isArray(result?.visualization)
  //   ? result.visualization
  //   : [];

  const visualizationFigures = React.useMemo(() => {
    console.log("RESULT INSIDE MEMO", result);

    if (Array.isArray(result?.visualization?.figures)) {
      return result.visualization.figures;
    }

    if (Array.isArray(result?.visualization?.data)) {
      return result.visualization.data;
    }

    if (Array.isArray(result?.visualization)) {
      return result.visualization;
    }

    return [];
  }, [result]);
  console.log("visualizationFigures", visualizationFigures);

  const testBtInterpret = async () => {
    try {
      const res = await btInterpret({
        user_id: result.bt_input.user_id,
        session_id: result.bt_input.session.id,
        query_id: result.bt_input.query_id,
        query: result.bt_input.query || result.query,
        tickers: result.bt_input.tickers || [],
        cycle_plan: result.bt_input.cycle_plan || [],
      });

      console.log("INTERPRET RESPONSE:", res);
      console.log("BT STATUS =", res.status);
      if (res.status === "CLARIFY") {
        setBtStatus("CLARIFY");
        setBtStructuredQuery(res.structured_query);
        setBtThoughts(res.thoughts || []);
        setBtQuery(result.query);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const hasVisualizationCharts = React.useMemo(() => {
    return visualizationFigures.length > 0;
  }, [visualizationFigures]);

  const hasNlOutputs = React.useMemo(() => {
    return (
      hasResultTable ||
      hasVisualizationCharts ||
      Boolean(result?.raw_response) ||
      Boolean(result?.content?.parts?.[0]?.text) ||
      Boolean(result?.question)
    );
  }, [hasResultTable, hasVisualizationCharts, result]);
  const hasBacktestCharts = !!result?.bt_result;

  // Show workflow workspace as soon as a run starts (message/refine/reasoning/streaming/loading/error),
  // while keeping output-specific split checks for result cards/charts.
  const hasWorkflowActivity =
    userMessages.length > 0 ||
    Boolean(refined) ||
    Boolean(result) ||
    Boolean(error) ||
    Boolean(btStatus) ||
    btFiles.length > 0 ||
    btReports.length > 0 ||
    loading;

  // For HYBRID queries, ONLY fullscreen vs split is mode-driven.
  // Charts/tables MUST render immediately when data exists (do NOT gate behind workspaceMode).
  // We only force fullscreen during the hybrid backtest loading phase.
  const workspaceSplitEnabled = React.useMemo(() => {
    return (
      !isHybridQuery ||
      workspaceMode !== "backtest-loading" ||
      hasBacktestCharts
    );
  }, [isHybridQuery, workspaceMode, hasBacktestCharts]);

  const isSplitView = React.useMemo(() => {
    return workspaceSplitEnabled && (hasNlOutputs || hasBacktestCharts);
  }, [workspaceSplitEnabled, hasNlOutputs, hasBacktestCharts]);

  console.log("SPLIT VIEW DEBUG", {
    workspaceSplitEnabled,
    hasNlOutputs,
    hasBacktestCharts,
    isSplitView,
    result,
  });

  // Hybrid workflow mode controller (HYBRID ONLY)
  useEffect(() => {
    if (!hasWorkflowActivity) {
      setWorkspaceMode("landing");
      return;
    }

    if (!isHybridQuery) return;

    // After NL outputs are ready, enter analytics split.
    if (workspaceMode === "landing" && hasNlOutputs && !loading) {
      setWorkspaceMode("analytics");
      return;
    }

    // While BT is running (or clarifying), collapse to fullscreen processing.
    if (
      (btStatus === "PENDING" || btStatus === "CLARIFY") &&
      workspaceMode !== "backtest-loading"
    ) {
      setWorkspaceMode("backtest-loading");
      return;
    }

    // When BT results exist, re-open split.
    if (
      btStatus === "SUCCESS" &&
      btHasRenderableResults &&
      workspaceMode !== "backtest-results"
    ) {
      setWorkspaceMode("backtest-results");
      return;
    }

    // If BT errors out, fall back to analytics split (keep NL outputs visible).
    if (
      (btStatus === "ERROR" || btStatus === "FAILURE") &&
      workspaceMode === "backtest-loading"
    ) {
      setWorkspaceMode("analytics");
    }
  }, [
    hasWorkflowActivity,
    isHybridQuery,
    workspaceMode,
    hasNlOutputs,
    loading,
    btStatus,
    btHasRenderableResults,
  ]);

  const messagesEndRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [userMessages, refined, result, btStatus, btFiles, btReports]);

  useEffect(() => {
    if (!btTaskId || btStatus !== "PENDING") return undefined;

    let cancelled = false;

    const pollBtStatus = async () => {
      try {
        const res = await axios.get(`${API_BASE}/bt/task-status/${btTaskId}`);
        if (cancelled) return;

        const data = res.data || {};
        setBtThoughts(data.thoughts || []);
        setBtFiles(data.files || []);
        setBtReports(data.reports || []);

        if (data.status === "SUCCESS") {
          console.log(
            "FIRST REPORT",
            JSON.stringify(data.reports?.[0], null, 2),
          );

          console.log(
            "SECOND REPORT",
            JSON.stringify(data.reports?.[1], null, 2),
          );

          console.log("ALL REPORTS", JSON.stringify(data.reports, null, 2));

          setBtStatus("SUCCESS");
          setBtError(null);
          return;
        }

        if (
          data.status === "ERROR" ||
          data.status === "FAILURE" ||
          data.status === "CLARIFY"
        ) {
          setBtStatus(data.status);
          setBtError(data.error || null);
          if (data.structured_query) {
            setBtStructuredQuery(data.structured_query);
          }
          return;
        }
      } catch (err) {
        if (!cancelled) {
          setBtStatus("ERROR");
          setBtError(err.message || "Backtest status polling failed");
        }
      }
    };

    pollBtStatus();
    const intervalId = setInterval(pollBtStatus, 2000);

    return () => {
      cancelled = true;
      clearInterval(intervalId);
    };
  }, [btTaskId, btStatus]);

  const handleBtResponse = (btResponse, backtest_query) => {
    if (!btResponse) return;
    setBtQuery(backtest_query);
    setBtThoughts(btResponse.thoughts || []);
    setBtFiles(btResponse.files || []);
    setBtReports(btResponse.reports || []);
    setBtError(null);

    if (btResponse.status === "SUCCESS") {
      setBtTaskId(btResponse.task_id || null);
      setBtStatus("SUCCESS");
    } else if (btResponse.status === "CLARIFY") {
      setBtStatus("CLARIFY");
      setBtStructuredQuery(btResponse.structured_query || null);
      setBtCot(btResponse.thoughts?.map((t) => t.content).join("\n") || "");
    } else if (
      btResponse.status === "ERROR" ||
      btResponse.status === "FAILURE"
    ) {
      setBtStatus(btResponse.status);
      setBtError(btResponse.error || "Backtesting failed");
    } else if (btResponse.status === "PENDING") {
      setBtTaskId(btResponse.task_id || null);
      setBtStatus("PENDING");
    } else {
      setBtStatus("ERROR");
      setBtError(
        btResponse.error ||
          `Unexpected backtesting status: ${btResponse.status || "UNKNOWN"}`,
      );
    }
  };

  const confirmBtQuery = async () => {
    if (!btStructuredQuery) return;

    setBtStatus("PENDING");

    try {
      const res = await btExecute({
        user_id: localStorage.getItem("user_id"),
        session_id: localStorage.getItem("session_id"),
        query_id: result?.query_id,

        structured_query: btStructuredQuery,

        cot: btCot,
        original_cot: btCot,
      });

      console.log("EXECUTE RESPONSE:", res);

      if (res.status === "SUCCESS") {
        setBtStatus("SUCCESS");

        setBtThoughts(res.thoughts || []);
        setBtFiles(res.files || []);
        setBtReports(res.reports || []);
      } else if (res.status === "ERROR") {
        setBtStatus("ERROR");
        setBtError(res.error || "Backtest execution failed");
      }
    } catch (err) {
      console.error(err);

      setBtStatus("ERROR");
      setBtError(err.message || "Execution failed");
    }
  };

  const retryBacktest = async () => {
    if (!btQuery) return;
    // Reset only BT-related state, preserve NLQ results
    setBtStatus("PENDING");
    setBtError(null);
    setBtFiles([]);
    setBtReports([]);
    setBtThoughts([]);
    setBtStructuredQuery(null);
    setBtCot("");

    // Extract tickers from the current BT ticker groups or from NLQ result
    const tickers = btTickerGroups.map((g) => g.ticker).filter(Boolean);

    try {
      const res = await btExecute({
        user_id: localStorage.getItem("user_id"),
        session_id: localStorage.getItem("session_id"),
        query_id: result?.query_id,
        structured_query: btStructuredQuery,
        cot: btCot,
        original_cot: btCot,
      });

      console.log("EXECUTE RESPONSE:", res);

      setBtStatus(res.status || "SUCCESS");
      setBtReports(res.reports || []);
      setBtFiles(res.files || []);
    } catch (err) {
      console.error(err);
      setBtStatus("ERROR");
      setBtError(err.message || "Retry failed");
    }
  };

  const extractTickersFromNlResult = () => {
    const preview = result?.result_preview;
    const rows = Array.isArray(preview?.data) ? preview.data : [];
    if (!rows.length) return [];

    const columns =
      Array.isArray(preview?.columns) && preview.columns.length > 0
        ? preview.columns
        : Object.keys(rows[0] || {});

    const tickerColumn =
      columns.find((col) => normalizeColumnName(col) === "TICKER") ||
      columns.find((col) => normalizeColumnName(col) === "SYMBOL") ||
      null;

    if (!tickerColumn) return [];

    return Array.from(
      new Set(
        rows
          .map((row) => String(row?.[tickerColumn] ?? "").trim())
          .filter(Boolean),
      ),
    );
  };

  // HYBRID ONLY: explicit user-confirmed backtest start (no auto-start)
  const startHybridBacktest = async () => {
    if (!isHybridQuery) return;

    const backtestQuery = String(btBacktestQuery || "").trim();
    if (!backtestQuery) {
      setError(
        "Hybrid backtest query is empty — please review the Backtesting Query tab.",
      );
      return;
    }

    const tickers = extractTickersFromNlResult();
    if (!tickers.length) {
      setError("No tickers were found in the NL results to backtest.");
      return;
    }

    // Collapse into fullscreen while the backtest runs.
    setWorkspaceMode("backtest-loading");

    // Reset BT state before submitting
    setBtTaskId(null);
    setBtStatus("PENDING");
    setBtError(null);
    setBtFiles([]);
    setBtReports([]);
    setBtThoughts([]);
    setBtStructuredQuery(null);
    setBtCot("");
    setBtQuery(backtestQuery);

    try {
      const userId = localStorage.getItem("user_id");
      const sessionId = localStorage.getItem("session_id");

      const data = await btInterpret({
        user_id: userId,
        session_id: sessionId,
        query: backtestQuery,
        tickers: tickers,
        cycle_plan: [],
      });

      console.log("BT INTERPRET RESPONSE:", data);

      alert("Check browser console for btInterpret response");
    } catch (err) {
      console.error(err);
      setBtStatus("ERROR");
      setBtError(err.message || "Backtest interpret failed");
    }
  };

  //   const refineQuery = async (queryToRefine = null) => {
  //     resetBelow("refine");
  //     const queryToUse = queryToRefine || query;
  //     if (!queryToUse.trim()) return;

  //     setLoading(true);
  //     try {
  //       const userId = localStorage.getItem("user_id");

  // console.log("REFINE USER ID:", userId);
  // console.log("REFINE QUERY:", queryToUse);

  // const res = await axios.post(`${API_BASE}/api/refine`, {
  //   user_id: userId,
  //   query: queryToUse
  // });
  // console.log("REFINE RESPONSE", res.data);
  //       setRefined(res.data);
  //       setEditedRefinedQuery(res.data.refined_query);

  //       setShowRefinePanel(true);

  //       // Capture BT flags from the first splitter call
  //       setBtFlagNlq(res.data.flag_nlq ?? null);
  //       setBtFlagBt(res.data.flag_bt ?? null);
  //       setBtBacktestQuery(res.data.backtest_query ?? res.data.refined_query ?? null);
  //       setBtMetadata(res.data.bt_metadata ?? null);
  //       setActiveRefineTab(res.data.flag_nlq === false && res.data.flag_bt ? "bt" : "nlq");
  //       setShowRefinePanel(true);
  //     } catch (e) {
  //       const backendMessage =
  //         e?.response?.data?.detail?.message ||
  //         e?.response?.data?.detail ||
  //         e?.response?.data?.message ||
  //         e?.message;
  //       setError(`Refine query failed${backendMessage ? `: ${backendMessage}` : ""}`);
  //     }
  //     setLoading(false);
  //   };
  //   console.log(
  //   "SESSION DEBUG:",
  //   localStorage.getItem("session_id")
  // );

  //   const extractReasoning = async () => {
  //     resetBelow("reasoning");
  //     setLoading(true);
  //     try {
  //       const queryToUse = editedRefinedQuery.trim() || query;
  //       const res = await axios.post(`${API_BASE}/api/screen`, {
  //   user_id: localStorage.getItem("user_id"),
  //   session_id: localStorage.getItem("session_id"),
  //   query: queryToUse,
  //   country: country
  // });

  // console.log("FULL RESPONSE:", res.data);
  // console.log("RELEVANT COLUMNS:", res.data?.relevant_columns);
  // console.log("CONDITIONS:", res.data?.conditions);

  // setReasoning(res.data);

  // setEditedReasoningColumns(
  //   Array.isArray(res.data?.relevant_columns)
  //     ? [...res.data.relevant_columns]
  //     : []
  // );

  // setEditedReasoningConditions(
  //   Array.isArray(res.data?.conditions)
  //     ? [...res.data.conditions]
  //     : []
  // );
  //     } catch (e) {
  //       const backendMessage =
  //         e?.response?.data?.detail ||
  //         e?.response?.data?.message ||
  //         e?.message;
  //       setError(
  //   `Reasoning extraction failed: ${
  //     e?.response?.data?.detail
  //       ? JSON.stringify(e.response.data.detail)
  //       : e.message
  //   }`
  // );
  //     }
  //     setLoading(false);
  //   };
  //   console.log(
  //   "SESSION DEBUG:",
  //   localStorage.getItem("session_id")
  // );
  //   const runAgent = async (directQuery = null) => {
  //     setLoading(true);
  //     setResult(null);

  //     try {
  //       const queryToUse = editedRefinedQuery.trim() || query;

  //       // 🚨 CRITICAL FIX: Sent ONLY the 3 fields expected by your backend Swagger contract.
  //       // Do not add country, flag_nlq, etc., back here or the server will 500 error again.
  //       const payloadToSend = {
  //         user_id: localStorage.getItem("user_id") || "default",
  //         session_id: localStorage.getItem("session_id") || "default",
  //         query: queryToUse
  //       };

  //       // Handle Hybrid backtest UI pending state (Do not attach these to payloadToSend)
  //       // if (btFlagBt && btFlagNlq === false) {
  //       //   setBtStatus("PENDING");
  //       //   setBtError(null);
  //       //   setBtFiles([]);
  //       //   setBtReports([]);
  //       //   setBtQuery(btBacktestQuery || queryToUse);
  //       // }

  //       alert(JSON.stringify(payloadToSend, null, 2));

  //       const response = await axios.post(`${API_BASE}/api/screen`, payloadToSend);
  //       const jsonData = response.data;
  //       alert(JSON.stringify(jsonData));

  //       console.log("SCREEN RESPONSE", jsonData);

  //       const finalResult = {
  //         ...jsonData,
  //         result_preview: null,
  //         visualization: null
  //       };

  //       // 1. BULLETPROOF TABLE PARSING
  //       let tableData =
  //         jsonData.result_preview?.data ||
  //         jsonData.dataframe ||
  //         jsonData.result ||
  //         jsonData.data;

  //       if (typeof tableData === 'string') {
  //           try { tableData = JSON.parse(tableData); } catch(e) {}
  //       }
  //       if (tableData && !Array.isArray(tableData) && Array.isArray(tableData.data)) {
  //           tableData = tableData.data;
  //       }
  //       if (Array.isArray(tableData) && tableData.length > 0) {
  //         finalResult.result_preview = {
  //           columns: Object.keys(tableData[0]),
  //           data: tableData
  //         };
  //       }

  //       // 2. BULLETPROOF CHART PARSING
  //       if (jsonData.visualization) {
  //         let parsedViz = jsonData.visualization;
  //         if (typeof parsedViz === 'string') {
  //             try { parsedViz = JSON.parse(parsedViz); } catch(e) {}
  //         }

  //         let rawFigures = [];
  //         if (Array.isArray(parsedViz)) {
  //             rawFigures = parsedViz;
  //         } else if (parsedViz && Array.isArray(parsedViz.figures)) {
  //             rawFigures = parsedViz.figures;
  //         } else if (parsedViz && Array.isArray(parsedViz.data)) {
  //             rawFigures = parsedViz.data;
  //         }

  //         if (rawFigures.length > 0) {
  //           const normalizedFigures = rawFigures.map((fig) => ({
  //             ...fig,
  //             data: (Array.isArray(fig.data) ? fig.data : []).map(normalizePlotlyTrace),
  //           }));

  //           finalResult.visualization = {
  //             available: true,
  //             type: "plotly",
  //             figures: normalizedFigures
  //           };
  //         }
  //       }

  //       setResult(finalResult);
  //       console.log("SCREEN RESULT:", finalResult);
  // console.log("SCREEN STATUS:", finalResult?.status);

  //       // Trigger BT if pure BT flow
  //       // if (jsonData.flag_bt && jsonData.bt_response && jsonData.flag_nlq === false) {
  //       //   handleBtResponse(jsonData.bt_response, jsonData.backtest_query);
  //       // }
  //       console.log("SCREEN STATUS:", jsonData.status);
  // console.log("BT INPUT:", jsonData.bt_input);

  //     } catch (error) {
  //       console.error("Agent execution failed", error);
  //       const backendMessage = error?.response?.data?.detail || error.message;
  //       setError("Agent execution failed: " + backendMessage);
  //     }
  //     setLoading(false);
  //   };

  const resetBelow = (step) => {
    setError("");
    // Reset BT state
    setBtTaskId(null);
    setBtStatus(null);
    setBtFiles([]);
    setBtReports([]);
    setBtThoughts([]);
    setBtError(null);
    setBtQuery(null);
    setBtStructuredQuery(null);
    setBtCot("");

    if (step === "refine") {
      setResult(null);
      setEditedRefinedQuery("");
      setBtFlagNlq(null);
      setBtFlagBt(null);
      setBtBacktestQuery(null);
    }
  };

  // const handleSend = async () => {
  //   if (!query.trim()) return;

  //   const userQuery = query.trim();

  //   setUserMessages((prev) => [...prev, userQuery]);
  //   setQuery("");
  //   setLoading(true);
  //   setError("");

  //   try {
  //     const userId = localStorage.getItem("user_id");
  //     const sessionId = localStorage.getItem("session_id");

  //     //     if (
  //     //   result?.status === "bt_pending" &&
  //     //   userQuery.trim().toLowerCase() === "yes"
  //     // ) {

  //     //   console.log("EXECUTING BACKTEST");

  //     //   const btResponse = await btExecute({
  //     //     user_id: userId,
  //     //     session_id: sessionId,
  //     //     structured_query: result.structured_query,
  //     //   });

  //     //   console.log(
  //     //     "BT EXECUTE RESPONSE FULL",
  //     //     JSON.stringify(btResponse, null, 2)
  //     //   );

  //     //   setResult(btResponse);
  //     //   setWorkspaceMode("analytics");
  //     //   setLoading(false);

  //     //   return;
  //     // }

  //     // Step 1: Refine
  //     const refineResponse = await refineQuery(userQuery);

  //     console.log("REFINE RESPONSE:", refineResponse);

  //     // Use backend refined query if available
  //     const queryToRun =
  //       refineResponse.refined_query || refineResponse.query || userQuery;

  //     console.log("QUERY TO RUN:", queryToRun);

  //     // Step 2: Run
  //     const response = await runQuery(userId, sessionId, queryToRun);

  //     console.log("RUN RESPONSE:", response);

  //     const finalResult = response.result;
  //     if (finalResult?.bt_manifest_path) {
  //       try {
  //         console.log("Fetching BT Manifest:", finalResult.bt_manifest_path);

  //         const manifest = await getBtManifest(finalResult.bt_manifest_path);

  //         console.log("FULL BT MANIFEST:", manifest);

  //         const reports = manifest?.plot_data || manifest?.reports || [];

  //         console.log("REPORTS:", reports);

  //         setBtReports(reports);
  //       } catch (err) {
  //         console.error("Manifest fetch failed", err);
  //       }
  //     }
  //     console.log("RESULT PREVIEW", finalResult.result);

  //     console.log(
  //       "FINAL RESULT FULL JSON",
  //       JSON.stringify(finalResult, null, 2),
  //     );
  //     console.log("BT MANIFEST PATH:", finalResult?.bt_manifest_path);

  //     console.log("BT RESULT:", finalResult?.bt_result);

  //     const tableData =
  //       finalResult.result ||
  //       finalResult.results ||
  //       finalResult.result_preview?.data ||
  //       [];
  //     console.log("FINAL RESULT OBJECT", JSON.stringify(finalResult, null, 2));
  //     console.log("BT RESULT", finalResult.bt_result);

  //     console.log("STATUS", finalResult.status);

  //     console.log("STRUCTURED QUERY", finalResult.structured_query);

  //     console.log("TABLE DATA", tableData);

  //     setResult({
  //       ...finalResult,

  //       raw_response:
  //         finalResult.raw_response ||
  //         finalResult.content?.parts?.[0]?.text ||
  //         "",

  //       result_preview: finalResult.result_preview || {
  //         data: tableData,
  //         columns: tableData.length > 0 ? Object.keys(tableData[0]) : [],
  //       },

  //       visualization: finalResult.visualization || {
  //         figures: [],
  //       },

  //       status: finalResult.status || "nlq_only",

  //       completeness_warning: finalResult.completeness_warning || null,

  //       completeness_note: finalResult.completeness_note || null,

  //       bt_result: finalResult.bt_result || null,

  //       bt_manifest_path: finalResult.bt_manifest_path || null,

  //       structured_query: finalResult.structured_query || null,

  //       question: finalResult.question || null,
  //     });
  //     setWorkspaceMode("analytics");

  //     console.log("FINAL RESULT:", finalResult);
  //     //     console.log(
  //     //   "TEXT INSIDE RESULT",
  //     //   finalEvent.content?.parts?.[0]?.text
  //     // );
  //     // useEffect(() => {
  //     //   console.log(
  //     //     "CURRENT RESULT TEXT",
  //     //     result?.content?.parts?.[0]?.text
  //     //   );
  //     // }, [result]);
  //   } catch (err) {
  //     console.error(err);
  //     setError(err.message || "Query execution failed");
  //   }

  //   setLoading(false);
  // };

  const handleSend = async () => {
    if (!query.trim()) return;

    const userQuery = query.trim();

    setUserMessages((prev) => [...prev, userQuery]);
    setQuery("");
    setLoading(true);
    setError("");

    try {
      // ======================================
      // BT confirmation flow
      // ======================================
      if (
        result?.status === "bt_pending" &&
        userQuery.trim().toLowerCase() === "yes"
      ) {
        console.log("EXECUTING BACKTEST AFTER CONFIRMATION");

        await runAgent("yes");

        setLoading(false);
        return;
      }
      const refineResponse = await refineQuery(userQuery);

      console.log("REFINE RESPONSE:", refineResponse);

      // Populate old UI state
      setRefined(refineResponse);

      setEditedRefinedQuery(
        refineResponse.refined_query || refineResponse.query || userQuery,
      );

      setShowRefinePanel(true);

      // Use new backend field
      if (refineResponse.query_type === "backtesting") {
        setActiveRefineTab("bt");
      } else {
        setActiveRefineTab("nlq");
      }

      // Optional: preserve these if your backend still sends them
      setBtBacktestQuery(
        refineResponse.backtest_query || refineResponse.refined_query || null,
      );
    } catch (err) {
      console.error(err);
      setError(err.message || "Query refinement failed");
    }

    setLoading(false);
  };

  const runAgent = async (directQuery = null) => {
    setLoading(true);
    setError("");

    try {
      const userId = localStorage.getItem("user_id");
      const sessionId = localStorage.getItem("session_id");

      const queryToRun =
        typeof directQuery === "string"
          ? directQuery
          : editedRefinedQuery.trim();

      console.log("QUERY TO RUN:", queryToRun);

      const response = await runQuery(userId, sessionId, queryToRun);

      console.log("RUN RESPONSE:", response);

      const finalResult = response.result;

      // =========================
      // BT Manifest
      // =========================
      if (finalResult?.bt_manifest_path) {
        try {
          console.log("Fetching BT Manifest:", finalResult.bt_manifest_path);

          const manifest = await getBtManifest(finalResult.bt_manifest_path);

          console.log("FULL BT MANIFEST:", manifest);

          const reports = manifest?.plot_data || manifest?.reports || [];

          console.log("REPORTS:", reports);

          setBtReports(reports);
        } catch (err) {
          console.error("Manifest fetch failed", err);
        }
      }

      console.log("RESULT PREVIEW", finalResult.result);

      console.log(
        "FINAL RESULT FULL JSON",
        JSON.stringify(finalResult, null, 2),
      );

      console.log("BT MANIFEST PATH:", finalResult?.bt_manifest_path);

      console.log("BT RESULT:", finalResult?.bt_result);

      const tableData =
        finalResult.result ||
        finalResult.results ||
        finalResult.result_preview?.data ||
        [];

      console.log("FINAL RESULT OBJECT", JSON.stringify(finalResult, null, 2));

      console.log("STATUS", finalResult.status);

      console.log("STRUCTURED QUERY", finalResult.structured_query);

      console.log("TABLE DATA", tableData);

      setResult({
        ...finalResult,

        raw_response:
          finalResult.raw_response ||
          finalResult.content?.parts?.[0]?.text ||
          "",

        result_preview: finalResult.result_preview || {
          data: tableData,
          columns: tableData.length > 0 ? Object.keys(tableData[0]) : [],
        },

        visualization: finalResult.visualization || {
          figures: [],
        },

        status: finalResult.status || "nlq_only",

        completeness_warning: finalResult.completeness_warning || null,

        completeness_note: finalResult.completeness_note || null,

        bt_result: finalResult.bt_result || null,

        bt_manifest_path: finalResult.bt_manifest_path || null,

        structured_query: finalResult.structured_query || null,

        question: finalResult.question || null,
      });

      setWorkspaceMode("analytics");

      console.log("FINAL RESULT:", finalResult);
    } catch (err) {
      console.error(err);
      setError(err.message || "Query execution failed");
    }

    setLoading(false);
  };

  const handleKeyPress = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleSort = (column) => {
    if (sortColumn === column) {
      setSortDirection(sortDirection === "asc" ? "desc" : "asc");
    } else {
      setSortColumn(column);
      setSortDirection("asc");
    }
  };

  const sortData = (data, column, direction, displayColumns = []) => {
    if (!column || !data || data.length === 0) return data;
    const displayColumn = displayColumns.find((item) => item.id === column);

    return [...data].sort((a, b) => {
      const aVal = displayColumn
        ? getDisplayColumnValue(a, displayColumn)
        : a[column];
      const bVal = displayColumn
        ? getDisplayColumnValue(b, displayColumn)
        : b[column];

      if (aVal == null && bVal == null) return 0;
      if (aVal == null) return 1;
      if (bVal == null) return -1;

      const aNum = parseFloat(aVal);
      const bNum = parseFloat(bVal);
      const isNumeric =
        !isNaN(aNum) && !isNaN(bNum) && isFinite(aNum) && isFinite(bNum);

      if (isNumeric) {
        return direction === "asc" ? aNum - bNum : bNum - aNum;
      }

      const aStr = String(aVal).toLowerCase();
      const bStr = String(bVal).toLowerCase();

      return direction === "asc"
        ? aStr.localeCompare(bStr)
        : bStr.localeCompare(aStr);
    });
  };

  const saveCurrentChat = () => {
    if (query.trim() || refined || result) {
      const chatTitle = generateChatTitle(query || editedRefinedQuery);

      saveChat({
        id: currentChatId,
        title: chatTitle,
        query,
        refined,
        editedRefinedQuery,
        editedBacktestQuery: btBacktestQuery,
        result,
        timestamp: currentChatId ? undefined : Date.now(),
      });
    }
  };

  const handleNewChat = async () => {
    const userId = localStorage.getItem("user_id");

    try {
      const newSession = await createSession(userId);

      console.log("NEW CHAT SESSION:", newSession);
      console.log("NEW SESSION ID:", newSession.id);
      console.log("FULL RESPONSE:", JSON.stringify(newSession, null, 2));

      localStorage.setItem("session_id", newSession.id);

      await fetchSessions();
    } catch (err) {
      console.error("Failed creating new session", err);
    }
    saveCurrentChat();
    setQuery("");
    setUserMessages([]);
    setRefined(null);
    setEditedRefinedQuery("");
    setActiveRefineTab("nlq");
    setResult(null);
    setError("");
    setCurrentChatId(null);
    setSidebarOpen(false);
    // fetchSessions();

    // Reset workspace transition state
    // setShowWorkspace(false);
    // setAnimateWorkspace(false);
    // setMountWorkspaceResults(false);
    setWorkspaceMode("landing");

    // Reset BT state
    setBtTaskId(null);
    setBtStatus(null);
    setBtFiles([]);
    setBtThoughts([]);
    setBtError(null);
    setBtQuery(null);
    setBtStructuredQuery(null);
    setBtCot("");
    setBtReports([]);
    setBtFlagNlq(null);
    setBtFlagBt(null);
    setBtBacktestQuery(null);
  };

  const handleLoadSession = async (session) => {
    try {
      const userId = localStorage.getItem("user_id");

      const response = await getSessionDetails(userId, session.id);
      const events = response.events || [];
      console.log(
        "ALL EVENTS",
        events.map((e, i) => ({
          idx: i,
          author: e.author,
          stateKeys: Object.keys(e.actions?.stateDelta || {}),
        })),
      );
      const userMessages = events
        .filter((e) => e.author === "user" && e.content?.parts?.[0]?.text)
        .map((e) => e.content.parts[0].text);

      setUserMessages(userMessages);

      const finalEvent = [...events].reverse().find((e) => {
        const state = e.actions?.stateDelta || {};

        return (
          state.result ||
          state.results ||
          state.raw_response ||
          state.response ||
          state.visualization ||
          state.bt_result ||
          state.structured_query
        );
      });

      console.log("FINAL STATE EVENT", JSON.stringify(finalEvent, null, 2));

      if (finalEvent?.actions?.stateDelta) {
        const state = finalEvent.actions.stateDelta;

        console.log("STATE KEYS", Object.keys(state));

        console.log("RESTORING STATE", JSON.stringify(state, null, 2));

        const tableData =
          state.result ||
          state.results ||
          response.state?.result ||
          response.state?.results ||
          state.result_preview?.data ||
          [];

        console.log("TABLE DATA RESTORED", tableData);

        const resultPreview = {
          data: tableData,
          columns: tableData.length > 0 ? Object.keys(tableData[0]) : [],
        };

        setResult({
          ...state,

          raw_response:
            state.raw_response || state.content?.parts?.[0]?.text || "",

          result_preview: state.result_preview || {
            data: tableData,
            columns: tableData.length > 0 ? Object.keys(tableData[0]) : [],
          },

          visualization: state.visualization || {
            figures: [],
          },

          status: state.status || "nlq_only",

          completeness_warning: state.completeness_warning || null,

          completeness_note: state.completeness_note || null,

          bt_result: state.bt_result || null,

          bt_manifest_path: state.bt_manifest_path || null,

          structured_query: state.structured_query || null,

          question: state.question || null,
        });

        console.log("RESTORED TEXT", finalEvent.content?.parts?.[0]?.text);
        console.log("RESTORED RESULT", {
          tableRows: resultPreview.data.length,
          columns: resultPreview.columns,
          figures: state.visualization?.figures?.length || 0,
        });

        setWorkspaceMode("analytics");
      }

      console.log(
        "FULL SESSION EVENTS",
        JSON.stringify(response.events, null, 2),
      );
      console.log("SESSION RAW RESPONSE:", response);
      console.log("SESSION STATE", JSON.stringify(response.state, null, 2));
      console.log("RESPONSE KEYS:", Object.keys(response));
      console.log("RESPONSE HISTORY:", response.history);
      console.log("RESPONSE NL_HISTORY:", response.nl_history);

      // const history = response.nl_history || [];

      //     const latestUserMessage = [...history]
      //       .reverse()
      //       .find((item) => item.role === "user");

      //     const latestAgentMessage = [...history]
      //       .reverse()
      //       .find((item) => item.role === "agent");

      //     setQuery(latestUserMessage?.message || "");

      //     setUserMessages(
      //       history
      //         .filter((item) => item.role === "user")
      //         .map((item) => item.message)
      //     );

      //     if (latestAgentMessage?.result) {

      //   const rawFigures =
      //     latestAgentMessage.result?.visualization?.figures ||
      //     latestAgentMessage.result?.visualization?.data ||
      //     [];

      //   // IMPORTANT FIX
      //   const normalizedFigures = rawFigures.map((fig) => ({
      //     ...fig,
      //     data: (fig.data || []).map(normalizePlotlyTrace),
      //   }));

      //   const normalizedResult = {
      //     ...latestAgentMessage.result,
      //     visualization: {
      //       figures: normalizedFigures,
      //     },
      //     result_preview:
      //       latestAgentMessage.result?.result_preview ||
      //       (latestAgentMessage.result?.result ? {
      //         data: latestAgentMessage.result.result, // FIXED: was rows
      //         columns:
      //           latestAgentMessage.result.result.length > 0
      //             ? Object.keys(latestAgentMessage.result.result[0])
      //             : [],
      //       } : null),
      //   };

      //   console.log("NORMALIZED RESULT:", normalizedResult);

      //   setResult(normalizedResult);
      // }

      setWorkspaceMode("analytics");

      console.log("SESSION DETAILS:", response);

      localStorage.setItem("session_id", session.id);

      setCurrentChatId(session.id);

      setSidebarOpen(false);
    } catch (err) {
      console.error("Failed loading session", err);
      // FIX: Catch backend 500/CORS crashes so the user isn't left staring at a blank screen
      setError(
        "Failed to load session history. The backend server encountered an error retrieving this session.",
      );
      setWorkspaceMode("landing");
    }
  };

  const handleLoadChat = (chat) => {
    saveCurrentChat();
    const chatQuery = chat.query || "";
    setQuery(chatQuery);
    setUserMessages(chatQuery ? [chatQuery] : []);
    setRefined(chat.refined || null);
    setEditedRefinedQuery(
      chat.editedRefinedQuery || chat.refined?.refined_query || "",
    );
    setBtFlagNlq(chat.refined?.flag_nlq ?? null);
    setBtFlagBt(chat.refined?.flag_bt ?? null);
    setBtBacktestQuery(
      chat.editedBacktestQuery || chat.refined?.backtest_query || null,
    );
    setActiveRefineTab(
      (chat.editedBacktestQuery || chat.refined?.backtest_query) &&
        !(chat.editedRefinedQuery || chat.refined?.refined_query)
        ? "bt"
        : "nlq",
    );
    setResult(chat.result || null);
    setError("");
    setCurrentChatId(chat.id);
    setSidebarOpen(false);
    setSortColumn(null);
    setSortDirection("asc");
    setWorkspaceMode("landing");
  };

  useEffect(() => {
    if (query.trim() || refined || result) {
      const chatTitle = generateChatTitle(query || editedRefinedQuery);

      const chatId = saveChat({
        id: currentChatId,
        title: chatTitle,
        query,
        refined,
        editedRefinedQuery,
        editedBacktestQuery: btBacktestQuery,
        result,
      });
      if (chatId && !currentChatId) {
        setCurrentChatId(chatId);
      }
    }
  }, [
    query,
    refined,
    result,
    editedRefinedQuery,
    btBacktestQuery,
    currentChatId,
  ]);
  if (!isLoggedIn) {
    return (
      <LoginPage
        onLogin={async () => {
          const userId = localStorage.getItem("user_id");

          try {
            // check existing sessions
            const existingSessions = await listSessions(userId);

            console.log("SESSIONS API RESPONSE:", existingSessions);

            const sessionsList = Array.isArray(existingSessions)
              ? existingSessions
              : existingSessions.sessions || [];

            if (sessionsList.length === 0) {
              const newSession = await createSession(userId);

              console.log("NEW SESSION CREATED:", newSession);

              localStorage.setItem("session_id", newSession.id);

              setSessions([newSession]);
            } else {
              console.log("EXISTING SESSIONS:", sessionsList);

              localStorage.setItem("session_id", sessionsList[0].id);

              console.log(
                "SESSION STORED:",
                localStorage.getItem("session_id"),
              );

              setSessions(sessionsList);
            }
            await fetchSessions();

            setIsLoggedIn(true);
          } catch (err) {
            console.error("Login/session failed", err);
          }
        }}
      />
    );
  }

  return (
    <div className="app-container">
      <Sidebar
        sessions={sessions}
        isOpen={sidebarOpen}
        onToggle={() => setSidebarOpen(!sidebarOpen)}
        onNewChat={handleNewChat}
        onLoadChat={handleLoadSession}
        currentChatId={currentChatId}
      />
      {/* <Guide /> */}

      <div
        className={`main-content ${hasWorkflowActivity ? "main-content-split" : "main-content-landing"}`}
      >
        <div className="chat-header">
          <button
            className="menu-toggle-btn"
            onClick={() => setSidebarOpen(!sidebarOpen)}
            aria-label="Toggle sidebar"
          >
            <MenuIcon />
          </button>
          <div className="header-title">
            <div className="logo-icon"></div>
            <h1>Financial Query Agent</h1>
          </div>
          <div className="header-actions">
            <div className="country-toggle">
              <span className="country-label">Region:</span>
              <select
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="country-select"
              >
                <option value="India">🇮🇳 India</option>
                <option value="USA">🇺🇸 USA</option>
              </select>
            </div>
          </div>
        </div>

        {!hasWorkflowActivity ? (
          <div className="landing-layout">
            <div className="content-scroll-area">
              <div className="messages-container">
                <div className="messages-inner">
                  <div className="welcome-screen">
                    <div className="welcome-icon"></div>
                    <h2>Financial Data Analysis Agent</h2>
                    <p>
                      Ask questions about financial data and get intelligent
                      insights
                    </p>
                    <div className="example-queries">
                      <p className="example-label">Try asking:</p>
                      <div className="example-chips">
                        <button
                          className="example-chip"
                          onClick={() =>
                            setQuery("Show me top performing stocks")
                          }
                        >
                          Top performing stocks
                        </button>
                        <button
                          className="example-chip"
                          onClick={() => setQuery("Analyze revenue trends")}
                        >
                          Revenue trends
                        </button>
                        <button
                          className="example-chip"
                          onClick={() => setQuery("Compare quarterly results")}
                        >
                          Quarterly comparison
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="input-container">
              <div className="input-wrapper">
                <textarea
                  className="chat-input"
                  rows={1}
                  placeholder="Ask a question about your financial data..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onInput={(e) => {
                    e.target.style.height = "auto";
                    e.target.style.height = `${Math.min(e.target.scrollHeight, 200)}px`;
                  }}
                  onKeyPress={handleKeyPress}
                />
                <button
                  className={`send-button ${query.trim() && !loading ? "active" : ""}`}
                  onClick={handleSend}
                  disabled={!query.trim() || loading}
                >
                  <SendIcon />
                </button>
              </div>
              <div className="input-footer">
                <span className="footer-text">
                  Press Enter to send, Shift + Enter for new line
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div
            className={`workspace-layout mode-${workspaceMode} ${isSplitView ? "split-active" : ""}`}
          >
            <div className="left-panel">
              <div className="content-scroll-area">
                <div className="messages-container">
                  <div className="messages-inner">
                    {userMessages.map((userMsg, index) => (
                      <div
                        key={index}
                        className="message-wrapper user-message-wrapper"
                      >
                        <div className="message user-message">
                          <div className="message-avatar user-avatar">You</div>
                          <div className="message-content">{userMsg}</div>
                        </div>
                      </div>
                    ))}

                    {refined && (
                      <div className="message-wrapper assistant-message-wrapper">
                        <div className="message assistant-message">
                          <div className="message-content dashboard-card">
                            <div
                              className={`agent-name-badge ${isPureBacktestFlow ? "agent-orange" : "agent-cyan"}`}
                            >
                              <span>
                                {isPureBacktestFlow
                                  ? "🧮 Backtesting Agent"
                                  : "🔍 Query Agent"}
                              </span>
                            </div>
                            <div className="section-header">
                              <span className="section-icon"></span>
                              <h3>
                                {isPureBacktestFlow
                                  ? "Backtesting Query Editor"
                                  : "Query Editor"}
                              </h3>
                            </div>
                            <div className="query-tabs">
                              {showNlqRefineTab && (
                                <button
                                  type="button"
                                  className={`query-tab ${activeRefineTab === "nlq" ? "active" : ""}`}
                                  onClick={() => setActiveRefineTab("nlq")}
                                >
                                  Query
                                </button>
                              )}
                              {showBtRefineTab && (
                                <button
                                  type="button"
                                  className={`query-tab ${activeRefineTab === "bt" ? "active" : ""}`}
                                  onClick={() => setActiveRefineTab("bt")}
                                >
                                  Backtesting Query
                                </button>
                              )}
                            </div>
                            {activeRefineTab === "bt" && showBtRefineTab ? (
                              <div style={{ marginBottom: "16px" }}>
                                <label className="query-tab-label">
                                  Backtesting Query
                                </label>
                                <textarea
                                  className="editable-field"
                                  value={btBacktestQuery || ""}
                                  onChange={(e) =>
                                    setBtBacktestQuery(e.target.value)
                                  }
                                  rows={3}
                                  disabled={!!result || loading}
                                  placeholder="Edit the backtesting query..."
                                />
                              </div>
                            ) : (
                              <div style={{ marginBottom: "16px" }}>
                                <label className="query-tab-label">Query</label>
                                <textarea
                                  className="editable-field"
                                  value={editedRefinedQuery}
                                  onChange={(e) =>
                                    setEditedRefinedQuery(e.target.value)
                                  }
                                  rows={3}
                                  disabled={!!result || loading}
                                  placeholder="Edit the refined NL query..."
                                />
                              </div>
                            )}

                            {/* FIX: Submit Button is moved outside tabs so it works for both, and hides on success */}
                            {!isSplitView && (
                              <button
                                className="action-button primary"
                                onClick={runAgent}
                                disabled={
                                  loading ||
                                  (isPureBacktestFlow
                                    ? !(btBacktestQuery || "").trim()
                                    : !editedRefinedQuery.trim())
                                }
                                style={{ marginTop: "12px" }}
                              >
                                {isPureBacktestFlow
                                  ? "Run Backtest →"
                                  : "Submit Refined Query →"}
                              </button>
                            )}
                            {isPureBacktestFlow && (
                              <button
                                className="action-button secondary"
                                onClick={testBtInterpret}
                                style={{ marginTop: "10px" }}
                              >
                                Test Interpret
                              </button>
                            )}

                            {activeRefineTab !== "bt" && (
                              <>
                                {showRefinePanel &&
                                  refined?.missing_clarifications?.length >
                                    0 && (
                                    <div style={{ marginTop: "20px" }}>
                                      <h3>Missing Clarifications</h3>
                                      <ul>
                                        {refined.missing_clarifications.map(
                                          (item, index) => (
                                            <li key={index}>
                                              {typeof item === "object"
                                                ? item.question || item.label
                                                : item}
                                            </li>
                                          ),
                                        )}
                                      </ul>
                                    </div>
                                  )}
                                <div className="refine-workflow-card">
                                  <h2 className="refine-section-title">
                                    Refined Query Assistant
                                  </h2>
                                  {showRefinePanel &&
                                    refined?.suggested_queries?.length > 0 && (
                                      <div style={{ marginTop: "20px" }}>
                                        <h3>Suggested Queries</h3>
                                        <div
                                          style={{
                                            display: "flex",
                                            gap: "10px",
                                            flexWrap: "wrap",
                                          }}
                                        >
                                          {refined.suggested_queries.map(
                                            (suggestion, index) => (
                                              <button
                                                key={index}
                                                onClick={() =>
                                                  setEditedRefinedQuery(
                                                    suggestion,
                                                  )
                                                }
                                                style={{
                                                  padding: "8px 12px",
                                                  borderRadius: "8px",
                                                  border: "1px solid #ccc",
                                                  cursor: "pointer",
                                                }}
                                              >
                                                {suggestion}
                                              </button>
                                            ),
                                          )}
                                        </div>
                                      </div>
                                    )}
                                  <div className="helper-message">
                                    Please use these clarifications and
                                    suggested queries to refine your query for
                                    meaningful insights.
                                  </div>
                                </div>
                              </>
                            )}
                            {/* <button
                              className="action-button primary"
                              onClick={btFlagBt && btFlagNlq === false ? runAgent : extractReasoning}
                              disabled={
                                loading ||
                                (btFlagBt && btFlagNlq === false
                                  ? !(btBacktestQuery || "").trim()
                                  : !editedRefinedQuery.trim())
                              }
                            >
                              {btFlagBt && btFlagNlq === false ? "Run Backtest →" : "Proceed to Reasoning →"}
                            </button> */}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* {reasoning && (
                      <div className="message-wrapper assistant-message-wrapper">
                        <div className="message assistant-message">
                          <div className="message-content dashboard-card">
                            <div className="agent-name-badge agent-purple">
                              <span>🧠 Reasoning Agent</span>
                            </div>
                            <div className="section-header">
                              <span className="section-icon"></span>
                              <h3>Extracted Reasoning</h3>
                            </div>
                            <div className="reasoning-grid">
                              <div className="reasoning-section">
                                <label className="reasoning-label">Relevant Columns</label>
                                console.log("REASONING OBJECT", reasoning);
                                <div className="tags-container">
  {(
    editedReasoningColumns.length > 0
      ? editedReasoningColumns
      : (reasoning?.relevant_columns || [])
  ).map((c) => (
    <span key={c} className="tag">{c}</span>
  ))}
</div>
                              </div>
                              <div className="reasoning-section">
                                <label className="reasoning-label">Conditions</label>
                                <textarea
                                  className="editable-field"
                                  value={editedReasoningConditions.join("\n")}
                                  onChange={(e) => {
                                    const conditions = e.target.value.split("\n").filter((c) => c.trim());
                                    setEditedReasoningConditions(conditions);
                                  }}
                                  rows={6}
                                  placeholder="Edit conditions (one per line)..."
                                />
                              </div>
                            </div>
                            <button className="action-button primary" onClick={runAgent} disabled={loading || !reasoning}>
                              Run Analysis →
                            </button>
                          </div>
                        </div>
                      </div>
                    )} */}

                    {/* {streamingText && (
                      <div className="message-wrapper assistant-message-wrapper">
                        <div className="message assistant-message">
                          <div className="message-content dashboard-card">
                            <div className="agent-name-badge agent-cyan">
                              <span>⚡ Processing Agent</span>
                            </div>
                            <div className="section-header streaming">
                              <div className="streaming-indicator">
                                <div className="pulse-dot"></div>
                                <span className="section-icon"></span>
                                <h3>Analyzing</h3>
                              </div>
                            </div>
                            <div className="streaming-content">
                              {streamingSections.progress.length > 0 && (
                                <div className="streaming-steps">
                                  {streamingSections.progress.map((line, index) => (
                                    <div key={`${line}-${index}`} className="streaming-line streaming-step">
                                      <span className="streaming-step-icon" aria-hidden="true"></span>
                                      <span className="streaming-step-text">{line}</span>
                                    </div>
                                  ))}
                                </div>
                              )}

                              {streamingSections.summary.length > 0 && (
                                <div className="streaming-summary">
                                  {streamingSections.summary.map((line, index) => (
                                    <p
                                      key={`${line}-${index}`}
                                      className={
                                        index === 0 && line.startsWith("Analysis complete")
                                          ? "streaming-summary-title"
                                          : "streaming-summary-text"
                                      }
                                    >
                                      {line}
                                    </p>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    )} */}

                    {isHybridQuery && hasNlOutputs && !loading && !btStatus && (
                      <div className="message-wrapper assistant-message-wrapper">
                        <div className="message assistant-message">
                          <div className="message-content dashboard-card">
                            <div className="agent-name-badge agent-orange">
                              <span>⚙️ Hybrid Workflow</span>
                            </div>
                            <div
                              className="section-header"
                              style={{
                                borderBottom: "none",
                                marginBottom: "0.75rem",
                                paddingBottom: 0,
                              }}
                            >
                              <h3>Run Backtest</h3>
                            </div>
                            <p
                              style={{
                                margin: 0,
                                color: "#475569",
                                lineHeight: 1.6,
                              }}
                            >
                              NL analytics results are ready. Click to run the
                              backtest (the UI will temporarily return to
                              fullscreen while the backtest runs).
                            </p>
                            <div
                              style={{
                                marginTop: "16px",
                                display: "flex",
                                gap: "12px",
                                flexWrap: "wrap",
                              }}
                            >
                              <button
                                className="action-button primary"
                                type="button"
                                onClick={startHybridBacktest}
                                disabled={loading}
                              >
                                Run Backtest →
                              </button>
                              <button onClick={testBtInterpret}>
                                Test Interpret
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {result?.code && (
                      <div className="message-wrapper assistant-message-wrapper">
                        <div className="message assistant-message">
                          <div className="message-content">
                            <div className="agent-name-badge nlq-badge">
                              <div className="message-avatar assistant-avatar inline-avatar">
                                NLQ
                              </div>
                              <span>Query Agent</span>
                            </div>
                            {/* <CodeBlock title="Data Processing Code" code={result.code} icon="" /> */}
                          </div>
                        </div>
                      </div>
                    )}

                    {result?.plot_code && (
                      <div className="message-wrapper assistant-message-wrapper">
                        <div className="message assistant-message">
                          <div className="message-content">
                            <div className="agent-name-badge nlq-badge">
                              <div className="message-avatar assistant-avatar inline-avatar">
                                NLQ
                              </div>
                              <span>Query Agent</span>
                            </div>
                            <CodeBlock
                              title="Plot Generation Code"
                              code={result.plot_code}
                              icon=""
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    {loading && !result && (
                      <div className="message-wrapper assistant-message-wrapper">
                        <div className="message assistant-message">
                          <div className="message-content">
                            <div className="agent-name-badge nlq-badge">
                              <div className="message-avatar assistant-avatar inline-avatar">
                                NLQ
                              </div>
                              <span>Query Agent</span>
                            </div>
                            <div
                              className="processing-message-card"
                              style={{
                                display: "flex",
                                flexDirection: "column",
                                alignItems: "center",
                                padding: "32px 16px",
                                gap: "24px",
                                backgroundColor: "rgba(248, 250, 252, 0.5)",
                                borderRadius: "16px",
                                border: "1px solid rgba(226, 232, 240, 0.8)",
                              }}
                            >
                              {/* Morphing AI Core Animation */}
                              {/* <motion.div
                                style={{
                                  width: "64px",
                                  height: "64px",
                                  background: "linear-gradient(135deg, #5a5ce6 0%, #38bdf8 100%)",
                                  display: "flex",
                                  justifyContent: "center",
                                  alignItems: "center",
                                  boxShadow: "0 8px 32px rgba(90, 92, 230, 0.25)"
                                }}
                                animate={{
                                  scale: [1, 1.1, 1],
                                  rotate: [0, 90, 180, 270, 360],
                                  borderRadius: ["20%", "50%", "20%"]
                                }}
                                transition={{
                                  duration: 3.5,
                                  ease: "easeInOut",
                                  repeat: Infinity,
                                }}
                              // > */}
                              {/* <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path>
                                  <path d="M12 8v4l3 3"></path>
                                </svg>
                              </motion.div> */}

                              {loading && !result && (
                                <div className="message-wrapper assistant-message-wrapper">
                                  <div className="message assistant-message">
                                    <div className="message-content">
                                      {/* AGENT BADGE */}
                                      {/* <motion.div
      className={`agent-name-badge ${!refined ? "agent-cyan" : "agent-purple"}`}
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      style={{
        marginBottom: "18px",
        width: "fit-content"
      }}
    >
      <span>
        {!refined
          ? "🔍 Refine Query Agent"
          : "⚡ Processing Agent"}
      </span>
    </motion.div> */}

                                      {/* MAIN AI PROCESSING CARD */}
                                      <motion.div
                                        initial={{ opacity: 0, scale: 0.96 }}
                                        animate={{ opacity: 1, scale: 1 }}
                                        transition={{ duration: 0.45 }}
                                        style={{
                                          width: "100%",
                                          borderRadius: "28px",
                                          padding: "48px 40px",
                                          position: "relative",
                                          overflow: "hidden",
                                          background: !refined
                                            ? "linear-gradient(180deg, rgba(248,250,252,0.96) 0%, rgba(240,249,255,0.96) 100%)"
                                            : "linear-gradient(180deg, rgba(250,245,255,0.96) 0%, rgba(245,243,255,0.96) 100%)",
                                          border: !refined
                                            ? "1px solid rgba(56,189,248,0.18)"
                                            : "1px solid rgba(168,85,247,0.18)",
                                          boxShadow: !refined
                                            ? "0 10px 40px rgba(14,165,233,0.08)"
                                            : "0 10px 40px rgba(168,85,247,0.08)",
                                          display: "flex",
                                          flexDirection: "column",
                                          alignItems: "center",
                                          gap: "32px",
                                        }}
                                      >
                                        {/* BACKGROUND GLOW */}
                                        <div
                                          style={{
                                            position: "absolute",
                                            width: "280px",
                                            height: "280px",
                                            borderRadius: "50%",
                                            background: !refined
                                              ? "rgba(59,130,246,0.12)"
                                              : "rgba(168,85,247,0.12)",
                                            filter: "blur(80px)",
                                            top: "-100px",
                                            zIndex: 0,
                                          }}
                                        />

                                        {/* AI CORE */}
                                        <motion.div
                                          style={{
                                            width: "92px",
                                            height: "92px",
                                            borderRadius: "30px",
                                            background: !refined
                                              ? "linear-gradient(135deg,#06b6d4 0%,#2563eb 100%)"
                                              : "linear-gradient(135deg,#8b5cf6 0%,#ec4899 100%)",
                                            display: "flex",
                                            alignItems: "center",
                                            justifyContent: "center",
                                            position: "relative",
                                            zIndex: 2,
                                            boxShadow: !refined
                                              ? `
                0 0 60px rgba(59,130,246,0.30),
                0 12px 40px rgba(59,130,246,0.25)
              `
                                              : `
                0 0 60px rgba(168,85,247,0.30),
                0 12px 40px rgba(168,85,247,0.25)
              `,
                                          }}
                                          animate={{
                                            scale: [1, 1.08, 1],
                                            rotate: [0, 90, 180, 270, 360],
                                            borderRadius: ["28%", "40%", "28%"],
                                          }}
                                          transition={{
                                            duration: 4,
                                            repeat: Infinity,
                                            ease: "easeInOut",
                                          }}
                                        >
                                          {!refined ? (
                                            <svg
                                              width="36"
                                              height="36"
                                              viewBox="0 0 24 24"
                                              fill="none"
                                              stroke="#fff"
                                              strokeWidth="2.4"
                                              strokeLinecap="round"
                                              strokeLinejoin="round"
                                            >
                                              <circle
                                                cx="11"
                                                cy="11"
                                                r="8"
                                              ></circle>
                                              <line
                                                x1="21"
                                                y1="21"
                                                x2="16.65"
                                                y2="16.65"
                                              ></line>
                                            </svg>
                                          ) : (
                                            <svg
                                              width="36"
                                              height="36"
                                              viewBox="0 0 24 24"
                                              fill="none"
                                              stroke="#fff"
                                              strokeWidth="2.4"
                                              strokeLinecap="round"
                                              strokeLinejoin="round"
                                            >
                                              <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"></polyline>
                                            </svg>
                                          )}
                                        </motion.div>

                                        {/* TITLE + DESCRIPTION */}
                                        <div
                                          style={{
                                            textAlign: "center",
                                            position: "relative",
                                            zIndex: 2,
                                          }}
                                        >
                                          <motion.h2
                                            style={{
                                              fontSize: "24px",
                                              fontWeight: "700",
                                              color: "#0f172a",
                                              marginBottom: "14px",
                                              letterSpacing: "-0.02em",
                                            }}
                                            animate={{
                                              opacity: [0.65, 1, 0.65],
                                            }}
                                            transition={{
                                              duration: 2,
                                              repeat: Infinity,
                                              ease: "easeInOut",
                                            }}
                                          >
                                            "Analyzing Your Request..."
                                          </motion.h2>

                                          <p
                                            style={{
                                              fontSize: "15px",
                                              color: "#64748b",
                                              maxWidth: "520px",
                                              lineHeight: "1.8",
                                              margin: "0 auto",
                                            }}
                                          >
                                            "Please wait while we analyze your
                                            financial data and prepare
                                            insights."
                                          </p>
                                        </div>

                                        {/* LIVE WORKFLOW STEPS */}
                                        <div
                                          style={{
                                            width: "100%",
                                            maxWidth: "520px",
                                            display: "flex",
                                            flexDirection: "column",
                                            gap: "14px",
                                            position: "relative",
                                            zIndex: 2,
                                          }}
                                        >
                                          {[
                                            "Understanding your query",
                                            "Processing financial data",
                                            "Generating insights",
                                            "Preparing visualizations",
                                          ].map((step, idx) => (
                                            <motion.div
                                              key={idx}
                                              initial={{ opacity: 0.4 }}
                                              animate={{
                                                opacity: [0.4, 1, 0.4],
                                              }}
                                              transition={{
                                                duration: 2,
                                                repeat: Infinity,
                                                delay: idx * 0.35,
                                              }}
                                              style={{
                                                display: "flex",
                                                alignItems: "center",
                                                gap: "12px",
                                                padding: "10px 14px",
                                                borderRadius: "14px",
                                                background:
                                                  "rgba(255,255,255,0.65)",
                                                border:
                                                  "1px solid rgba(226,232,240,0.7)",
                                              }}
                                            >
                                              <div
                                                style={{
                                                  width: "10px",
                                                  height: "10px",
                                                  borderRadius: "50%",
                                                  background: !refined
                                                    ? "#2563eb"
                                                    : "#a855f7",
                                                  flexShrink: 0,
                                                }}
                                              />

                                              <span
                                                style={{
                                                  fontSize: "14px",
                                                  color: "#334155",
                                                  fontWeight: "500",
                                                }}
                                              >
                                                {step}
                                              </span>
                                            </motion.div>
                                          ))}
                                        </div>

                                        {/* PREMIUM EQUALIZER */}
                                        <div
                                          style={{
                                            display: "flex",
                                            alignItems: "flex-end",
                                            gap: "8px",
                                            height: "42px",
                                            position: "relative",
                                            zIndex: 2,
                                          }}
                                        >
                                          {/* {[0,1,2,3,4].map((i) => (
          <motion.div
            key={i}
            style={{
              width: "6px",
              borderRadius: "999px",
              background:
                !refined
                  ? "linear-gradient(to top,#2563eb,#06b6d4)"
                  : "linear-gradient(to top,#8b5cf6,#ec4899)"
            }}
            animate={{
              height: ["20%", "100%", "20%"]
            }}
            transition={{
              duration: 1.1,
              repeat: Infinity,
              delay: i * 0.14,
              ease: "easeInOut"
            }}
          />
        ))} */}
                                        </div>
                                      </motion.div>
                                    </div>
                                  </div>
                                </div>
                              )}

                              {/* Data Scanning Equalizer */}
                              <div
                                style={{
                                  display: "flex",
                                  gap: "6px",
                                  height: "24px",
                                  alignItems: "flex-end",
                                }}
                              >
                                {[0, 1, 2, 3, 4].map((i) => (
                                  <motion.div
                                    key={i}
                                    style={{
                                      width: "4px",
                                      backgroundColor: "#5a5ce6",
                                      borderRadius: "2px",
                                    }}
                                    animate={{
                                      height: ["20%", "100%", "20%"],
                                    }}
                                    transition={{
                                      duration: 1,
                                      repeat: Infinity,
                                      delay: i * 0.15,
                                      ease: "easeInOut",
                                    }}
                                  />
                                ))}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {error && (
                      <div className="message-wrapper assistant-message-wrapper">
                        <div className="message assistant-message error-message">
                          <div className="message-avatar assistant-avatar"></div>
                          <div className="message-content">
                            <p className="error-text">{error}</p>
                          </div>
                        </div>
                      </div>
                    )}

                    {btStatus && (
                      <div className="message-wrapper assistant-message-wrapper">
                        <div className="message assistant-message bt-message-wide">
                          <div className="message-content dashboard-card">
                            <div className="agent-name-badge agent-orange">
                              <span>⚙️ Strategy Agent</span>
                            </div>
                            <div className="section-header bt-header">
                              <span className="section-icon"></span>
                              <h3>Backtesting</h3>
                              {btQuery && (
                                <span className="bt-query-badge">
                                  {btQuery}
                                </span>
                              )}
                            </div>

                            {btStatus === "CLARIFY" && btStructuredQuery && (
                              <div className="bt-clarify-section">
                                <p className="bt-clarify-text">
                                  The backtesting agent interpreted your query.
                                  Please review and confirm:
                                </p>
                                <div className="bt-cot-container">
                                  <label className="reasoning-label">
                                    Chain of Thought
                                  </label>
                                  <textarea
                                    className="editable-field"
                                    value={btCot}
                                    onChange={(e) => setBtCot(e.target.value)}
                                    rows={4}
                                  />
                                </div>
                                <pre className="bt-structured-preview">
                                  {JSON.stringify(btStructuredQuery, null, 2)}
                                </pre>
                                <button
                                  className="action-button primary"
                                  onClick={confirmBtQuery}
                                >
                                  Confirm & Run Backtest →
                                </button>
                              </div>
                            )}

                            {btStatus === "PENDING" && (
                              <div className="bt-pending-card">
                                <div className="bt-pending-spinner"></div>
                                <div className="bt-pending-info">
                                  <p className="bt-pending-title">
                                    Backtesting in progress...
                                  </p>
                                  <p className="bt-pending-subtitle">
                                    Generating strategy, running simulations,
                                    creating reports
                                  </p>
                                </div>
                              </div>
                            )}

                            {btStatus === "SUCCESS" &&
                              !btHasRenderableResults && (
                                <div className="bt-pending-card">
                                  <div className="bt-pending-info">
                                    <p className="bt-pending-title">
                                      Backtest completed, but no report payload
                                      was returned.
                                    </p>
                                  </div>
                                </div>
                              )}

                            {(btStatus === "ERROR" ||
                              btStatus === "FAILURE") && (
                              <div className="bt-clarify-section">
                                <p className="bt-clarify-text">
                                  Backtesting did not produce output for this
                                  run.
                                </p>
                                <pre className="bt-structured-preview">
                                  {btError || "Unknown backtesting error"}
                                </pre>
                              </div>
                            )}

                            {btStatus === "SUCCESS" &&
                              btHasRenderableResults && (
                                <div className="bt-pending-card">
                                  <div className="bt-pending-info">
                                    <p
                                      className="bt-pending-title"
                                      style={{ color: "#10B981" }}
                                    >
                                      Backtest Complete ✅
                                    </p>
                                    <p className="bt-pending-subtitle">
                                      Results and visualizations are displayed
                                      in the right panel.
                                    </p>
                                  </div>
                                </div>
                              )}
                          </div>
                        </div>
                      </div>
                    )}

                    <div ref={messagesEndRef} />
                  </div>
                </div>
              </div>

              <div className="input-container">
                <div className="input-wrapper">
                  <textarea
                    className="chat-input"
                    rows={1}
                    placeholder="Ask a question about your financial data..."
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onInput={(e) => {
                      e.target.style.height = "auto";
                      e.target.style.height = `${Math.min(e.target.scrollHeight, 200)}px`;
                    }}
                    onKeyPress={handleKeyPress}
                  />
                  <button
                    className={`send-button ${query.trim() && !loading ? "active" : ""}`}
                    onClick={handleSend}
                    disabled={!query.trim() || loading}
                  >
                    <SendIcon />
                  </button>
                </div>
                <div className="input-footer">
                  <span className="footer-text">
                    Press Enter to send, Shift + Enter for new line
                  </span>
                </div>
              </div>
            </div>

            {isSplitView && (
              <div className="right-panel">
                <div className="right-panel-scroll">
                  {/* 1. MOVED WARNING BLOCK OUTSIDE hasResultTable */}
                  {(result?.result_count === 0 ||
                    result?.completeness_warning) && (
                    <div
                      style={{
                        background: "#FFF8E6",
                        border: "1px solid #F4C542",
                        color: "#7A5A00",
                        padding: "16px",
                        borderRadius: "10px",
                        marginBottom: "20px",
                        fontSize: "15px",
                        lineHeight: "1.6",
                      }}
                    >
                      <div
                        style={{
                          fontWeight: 700,
                          marginBottom: "8px",
                        }}
                      >
                        ⚠ No matching results found
                      </div>

                      <div>
                        {result?.completeness_warning ||
                          "No records matched the selected criteria."}
                      </div>

                      <div style={{ marginTop: "12px" }}>
                        <strong>Suggestions:</strong>

                        {refined?.suggested_queries?.length > 0 ? (
                          <ul style={{ marginTop: "8px" }}>
                            {refined.suggested_queries.map((item, index) => (
                              <li key={index}>{item}</li>
                            ))}
                          </ul>
                        ) : (
                          <ul style={{ marginTop: "8px" }}>
                            <li>Try reducing one of the thresholds.</li>
                            <li>Reduce the timeframe.</li>
                            <li>Use fewer screening conditions.</li>
                            <li>Modify the refined query and submit again.</li>
                          </ul>
                        )}
                      </div>
                    </div>
                  )}

                  {/* 2. hasResultTable NOW ONLY WRAPS THE DATA RESULTS */}
                  {hasResultTable &&
                    (() => {
                      const displayColumns = getResultDisplayColumns(
                        result.result_preview,
                      );
                      const sortedData = sortData(
                        result.result_preview.data,
                        sortColumn,
                        sortDirection,
                        displayColumns,
                      );
                      return (
                        <>
                          <div className="visual-card">
                            <div
                              className="section-header"
                              style={{
                                borderBottom: "none",
                                marginBottom: "0.5rem",
                                paddingBottom: 0,
                              }}
                            >
                              <h3>Data Results</h3>
                              <span className="result-count">
                                {result.result_preview.data.length} rows
                              </span>
                            </div>
                            <div className="table-container">
                              <table className="data-table">
                                <thead>
                                  <tr>
                                    {displayColumns.map((column) => (
                                      <th
                                        key={column.id}
                                        onClick={() => handleSort(column.id)}
                                        className="sortable-header"
                                      >
                                        <div className="th-content">
                                          <span>{column.label}</span>
                                          {sortColumn === column.id && (
                                            <span className="sort-icon">
                                              {sortDirection === "asc"
                                                ? "↑"
                                                : "↓"}
                                            </span>
                                          )}
                                        </div>
                                      </th>
                                    ))}
                                  </tr>
                                </thead>
                                <tbody>
                                  {sortedData.map((row, i) => (
                                    <tr key={i}>
                                      {displayColumns.map((column) => (
                                        <td key={column.id}>
                                          {formatTableCellValue(
                                            getDisplayColumnValue(row, column),
                                          )}
                                        </td>
                                      ))}
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        </>
                      );
                    })()}
                  {result?.status === "bt_pending" && (
                    <div className="visual-card">
                      <div
                        className="section-header"
                        style={{
                          borderBottom: "none",
                          marginBottom: "0.5rem",
                          paddingBottom: 0,
                        }}
                      >
                        <h3>Backtest Interpretation</h3>
                      </div>

                      <div
                        style={{
                          padding: "20px",
                          background: "#fff",
                          borderRadius: "12px",
                          whiteSpace: "pre-wrap",
                          lineHeight: "1.8",
                        }}
                      >
                        <pre
                          style={{
                            background: "#f8fafc",
                            padding: "16px",
                            borderRadius: "10px",
                            overflowX: "auto",
                          }}
                        >
                          {JSON.stringify(result?.structured_query, null, 2)}
                        </pre>

                        <p style={{ marginTop: "20px" }}>{result?.question}</p>
                      </div>
                    </div>
                  )}

                  {result?.status !== "bt_pending" &&
                    (result?.raw_response ||
                      result?.content?.parts?.[0]?.text ||
                      result?.question) &&
                    !(
                      result?.raw_response ||
                      result?.content?.parts?.[0]?.text ||
                      ""
                    )
                      .trim()
                      ?.startsWith("{") && (
                      <div className="visual-card">
                        <div
                          className="section-header"
                          style={{
                            borderBottom: "none",
                            marginBottom: "0.5rem",
                            paddingBottom: 0,
                          }}
                        >
                          <h3>AI Response</h3>
                        </div>

                        <div
                          style={{
                            padding: "20px",
                            background: "#fff",
                            borderRadius: "12px",
                            whiteSpace: "pre-wrap",
                            lineHeight: "1.8",
                            fontSize: "15px",
                            color: "#1e293b",
                          }}
                        >
                          {result?.raw_response ||
                            result?.content?.parts?.[0]?.text ||
                            result?.question}
                        </div>
                      </div>
                    )}

                  {hasVisualizationCharts && (
                    <div className="visual-card">
                      <div
                        className="section-header"
                        style={{
                          borderBottom: "none",
                          marginBottom: "0.5rem",
                          paddingBottom: 0,
                        }}
                      >
                        <h3>Visualizations</h3>
                      </div>
                      <div className="charts-grid">
                        {visualizationFigures
                          .filter(Boolean)
                          .map((figure, index) => {
                            console.log("CHART FIGURE", figure);

                            if (!figure) {
                              return null;
                            }
                            const calculatedHeight = getPlotHeight(figure);
                            const isHeatmap = isHeatmapFigure(figure);
                            const isPieLike = isPieLikeFigure(figure);
                            const chartMargin = getChartMargin(figure);
                            return (
                              <div className="chart-card" key={`plot-${index}`}>
                                <Plot
                                  data={(figure.data || []).map((trace, i) => {
                                    const isLineChart =
                                      trace.type === "scatter" ||
                                      trace.type === "scattergl" ||
                                      !trace.type;
                                    const baseColor =
                                      trace.line?.color ||
                                      trace.marker?.color ||
                                      CHART_COLORS[i % CHART_COLORS.length];
                                    return {
                                      ...trace,
                                      marker: {
                                        ...trace.marker,
                                        color: baseColor,
                                      },
                                      line: {
                                        ...trace.line,
                                        width: 3,
                                        shape: isLineChart
                                          ? "spline"
                                          : undefined,
                                        smoothing: isLineChart
                                          ? 1.1
                                          : undefined,
                                        color: baseColor,
                                      },
                                      fill:
                                        isLineChart &&
                                        (!trace.fill || trace.fill === "none")
                                          ? "tozeroy"
                                          : trace.fill,
                                      fillcolor:
                                        isLineChart && !trace.fillcolor
                                          ? `rgba(${hexToRgb(baseColor)},0.08)`
                                          : trace.fillcolor,
                                    };
                                  })}
                                  layout={{
                                    ...CHART_THEME,
                                    ...figure.layout,
                                    dragmode: "pan",
                                    annotations: normalizePlotlyAnnotations(
                                      figure.layout?.annotations,
                                    ),
                                    autosize: true,
                                    height: Math.max(460, calculatedHeight),
                                    showlegend:
                                      isHeatmap || isPieLike
                                        ? false
                                        : (figure.layout?.showlegend ??
                                          (figure.data?.length || 0) > 1),
                                    legend:
                                      isHeatmap || isPieLike
                                        ? undefined
                                        : {
                                            orientation: "h",
                                            y: 1.15,
                                            x: 0,
                                            font: {
                                              size: 12,
                                              color: "#475569",
                                            },
                                            bgcolor: "rgba(0,0,0,0)",
                                          },
                                    xaxis: {
                                      ...CHART_THEME.xaxis,
                                      ...figure.layout?.xaxis,
                                      automargin: true,
                                      ...getRangeSliderXAxis(figure),
                                    },
                                    yaxis: {
                                      ...CHART_THEME.yaxis,
                                      ...figure.layout?.yaxis,
                                      automargin: true,
                                      fixedrange: false,
                                    },
                                    margin: {
                                      ...CHART_THEME.margin,
                                      ...figure.layout?.margin,
                                      ...chartMargin,
                                    },
                                  }}
                                  config={{
                                    responsive: true,
                                    scrollZoom: true,
                                    displayModeBar: "hover",
                                    displaylogo: false,
                                    toImageButtonOptions: {
                                      format: "png",
                                      filename: `financial-chart-${index + 1}`,
                                      scale: 2,
                                    },
                                    modeBarButtonsToRemove: [
                                      "lasso2d",
                                      "select2d",
                                      "autoScale2d",
                                      "toggleSpikelines",
                                    ],
                                  }}
                                  useResizeHandler={true}
                                  onInitialized={() => {
                                    setTimeout(() => {
                                      window.dispatchEvent(new Event("resize"));
                                    }, 300);
                                  }}
                                  onUpdate={() => {
                                    setTimeout(() => {
                                      window.dispatchEvent(new Event("resize"));
                                    }, 300);
                                  }}
                                  style={{
                                    width: "100%",
                                    height: `${Math.max(460, calculatedHeight)}px`,
                                  }}
                                />
                              </div>
                            );
                          })}
                      </div>
                    </div>
                  )}

                  {hasBacktestCharts && (
                    <div className="visual-card">
                      <div
                        className="bt-results-header"
                        style={{ marginBottom: "16px" }}
                      >
                        <span className="bt-success-badge">
                          Backtest Reports
                        </span>
                        <span className="bt-files-count">
                          {btReports.length} report(s)
                        </span>
                      </div>

                      {btSummaryReport && (
                        <BacktestReportCard report={btSummaryReport} />
                      )}

                      {btTickerGroups.length > 0 && (
                        <div className="bt-ticker-section">
                          {btTickerGroups.map((group) => (
                            <div className="bt-ticker-card" key={group.ticker}>
                              <div className="bt-ticker-header">
                                <div className="bt-ticker-title">
                                  {group.ticker}
                                </div>
                              </div>
                              <div className="charts-grid">
                                {group.strategy && (
                                  <div className="chart-card">
                                    <BacktestReportCard
                                      report={group.strategy}
                                      compact={true}
                                      titleOverride="Strategy Plot"
                                    />
                                  </div>
                                )}
                                {group.portfolio && (
                                  <div className="chart-card">
                                    <BacktestReportCard
                                      report={group.portfolio}
                                      compact={true}
                                      titleOverride="Stock Valuation"
                                    />
                                  </div>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {btStandaloneReports.length > 0 && (
                        <div className="bt-standalone-section">
                          {btStandaloneReports.map((report, idx) => (
                            <div
                              className="chart-card"
                              key={report?.name || idx}
                            >
                              <BacktestReportCard report={report} />
                            </div>
                          ))}
                        </div>
                      )}

                      <div
                        className="bt-rerun-section"
                        style={{ marginTop: "24px" }}
                      >
                        <button
                          className="bt-rerun-button"
                          type="button"
                          onClick={retryBacktest}
                          disabled={loading}
                        >
                          <svg
                            width="16"
                            height="16"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <polyline points="23 4 23 10 17 10"></polyline>
                            <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path>
                          </svg>
                          Rerun Backtest
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
