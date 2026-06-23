import Plot from "react-plotly.js";

export default function AutoChart({ chartData }) {
  if (!chartData || !chartData.labels || !chartData.values) {
    return null;
  }

  const chartType = chartData.type || "bar";

  return (
    <div className="auto-chart-container">
      <Plot
        data={[
          {
            x: chartType !== "pie" ? chartData.labels : undefined,
            y: chartType !== "pie" ? chartData.values : undefined,

            labels: chartType === "pie" ? chartData.labels : undefined,
            values: chartType === "pie" ? chartData.values : undefined,

            type: chartType,

            marker: {
              color:
                chartType === "bar"
                  ? "#3b82f6"
                  : ["#3b82f6", "#6366f1", "#8b5cf6", "#0ea5e9"],
            },

            line: {
              color: "#3b82f6",
              width: 3,
            },
          },
        ]}
        layout={{
          autosize: true,

          paper_bgcolor: "transparent",
          plot_bgcolor: "transparent",

          font: {
            color: "#d1d5db",
          },

          margin: {
            l: 40,
            r: 20,
            t: 40,
            b: 40,
          },
        }}
        style={{ width: "100%", height: "400px" }}
        config={{ responsive: true }}
      />
    </div>
  );
}