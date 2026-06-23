import React from 'react';

export default function Guide() {
  const styles = {
    wrapper: {
      padding: "60px 24px",
      minHeight: "100vh",
      backgroundColor: "#ffffff",
      fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
      color: "#374151",
    },
    container: {
      maxWidth: "800px",
      margin: "0 auto",
    },
    header: {
      textAlign: "center",
      marginBottom: "56px",
    },
    title: {
      margin: "0 0 12px 0",
      fontSize: "36px",
      fontWeight: "500",
      color: "#5a5ce6", // Matches the purple/blue from your main app
      letterSpacing: "-0.5px",
    },
    subtitle: {
      margin: 0,
      color: "#6b7280",
      fontSize: "16px",
      fontWeight: "400",
    },
    grid: {
      display: "flex",
      flexWrap: "wrap",
      gap: "48px",
      marginBottom: "56px",
    },
    column: {
      flex: "1 1 300px",
    },
    h2: {
      fontSize: "14px",
      color: "#6b7280",
      textTransform: "uppercase",
      letterSpacing: "1px",
      fontWeight: "600",
      marginBottom: "24px",
      paddingBottom: "12px",
      borderBottom: "1px solid #f3f4f6",
    },
    list: {
      listStyle: "none",
      padding: 0,
      margin: 0,
    },
    listItem: {
      marginBottom: "16px",
      display: "flex",
      alignItems: "flex-start",
      gap: "12px",
      fontSize: "15px",
      color: "#4b5563",
      lineHeight: "1.5",
    },
    bulletSuccess: {
      color: "#10b981", // Subtle green check
      fontSize: "14px",
      marginTop: "2px",
    },
    bulletWarning: {
      color: "#ef4444", // Subtle red alert
      fontSize: "12px",
      marginTop: "3px",
    },
    exampleSection: {
      textAlign: "center",
      marginBottom: "64px",
    },
    exampleGrid: {
      display: "flex",
      flexWrap: "wrap",
      justifyContent: "center",
      gap: "12px",
      listStyle: "none",
      padding: 0,
      margin: 0,
    },
    exampleItem: {
      backgroundColor: "#ffffff",
      padding: "10px 20px",
      borderRadius: "30px", // Pill shape matching your "Try Asking" buttons
      border: "1px solid #e5e7eb",
      color: "#4b5563",
      fontSize: "14px",
      boxShadow: "0 1px 2px rgba(0, 0, 0, 0.02)",
    },
    disclaimer: {
      borderTop: "1px solid #f3f4f6",
      paddingTop: "32px",
      textAlign: "center",
    },
    disclaimerText: {
      margin: 0,
      color: "#9ca3af",
      fontSize: "13px",
      lineHeight: "1.6",
      maxWidth: "600px",
      marginLeft: "auto",
      marginRight: "auto",
    },
  };

  return (
    <div style={styles.wrapper}>
      <div style={styles.container}>
        
        {/* Header */}
        <div style={styles.header}>
          <h1 style={styles.title}>NL Query Agent</h1>
          <p style={styles.subtitle}>User Guide & Documentation</p>
        </div>

        {/* Capabilities & Limitations */}
        <div style={styles.grid}>
          <div style={styles.column}>
            <h2 style={styles.h2}>Capabilities</h2>
            <ul style={styles.list}>
              <li style={styles.listItem}>
                <span style={styles.bulletSuccess}>✓</span> Natural language financial queries
              </li>
              <li style={styles.listItem}>
                <span style={styles.bulletSuccess}>✓</span> Stock screening and filtering
              </li>
              <li style={styles.listItem}>
                <span style={styles.bulletSuccess}>✓</span> Backtesting workflows
              </li>
              <li style={styles.listItem}>
                <span style={styles.bulletSuccess}>✓</span> Interactive chart visualizations
              </li>
              <li style={styles.listItem}>
                <span style={styles.bulletSuccess}>✓</span> Query refinement suggestions
              </li>
              <li style={styles.listItem}>
                <span style={styles.bulletSuccess}>✓</span> Session-based conversations
              </li>
            </ul>
          </div>

          <div style={styles.column}>
            <h2 style={styles.h2}>Limitations</h2>
            <ul style={styles.list}>
              <li style={styles.listItem}>
                <span style={styles.bulletWarning}>▲</span> Results depend on LLM interpretation
              </li>
              <li style={styles.listItem}>
                <span style={styles.bulletWarning}>▲</span> Complex financial queries may require clarification
              </li>
              <li style={styles.listItem}>
                <span style={styles.bulletWarning}>▲</span> Generated outputs should be manually verified
              </li>
              <li style={styles.listItem}>
                <span style={styles.bulletWarning}>▲</span> Backtesting accuracy depends on available data
              </li>
              <li style={styles.listItem}>
                <span style={styles.bulletWarning}>▲</span> V1 supports limited workflow customization
              </li>
            </ul>
          </div>
        </div>

        {/* Example Queries */}
        <div style={styles.exampleSection}>
          <h2 style={{...styles.h2, borderBottom: "none", paddingBottom: 0, marginBottom: "20px"}}>
            Try Asking
          </h2>
          <ul style={styles.exampleGrid}>
            <li style={styles.exampleItem}>Show IT stocks with growing revenue</li>
            <li style={styles.exampleItem}>Compare TCS and Infosys performance</li>
            <li style={styles.exampleItem}>Backtest HCLTECH momentum strategy</li>
            <li style={styles.exampleItem}>Find stocks with PE ratio below 20</li>
          </ul>
        </div>

        {/* Disclaimer */}
        <div style={styles.disclaimer}>
          <p style={styles.disclaimerText}>
            <strong>Disclaimer:</strong> This application provides AI-assisted financial analysis. 
            Outputs may contain inaccuracies and should not be treated as financial advice.
          </p>
        </div>

      </div>
    </div>
  );
}