import { useState } from "react";
// Assuming createSession is used elsewhere or will be used, keeping the import as requested
import { createSession } from "../services/api";

export default function LoginPage({ onLogin }) {
  const [userId, setUserId] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleLogin = async () => {
    if (!userId.trim()) {
      setError("Please enter user id");
      return;
    }

    try {
      setLoading(true);
      setError("");

      // check localStorage first
      const existingUser = localStorage.getItem("user_id");

      if (existingUser === userId) {
        await onLogin(userId);
        return;
      }

      // store user
      localStorage.setItem("user_id", userId);

      // trigger backend session flow
      await onLogin(userId);
    } catch (err) {
      console.error(err);
      setError("Login failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <style>
        {`
          @import url('https://fonts.googleapis.com/css2?family=Poppins:wght@300;400;500;600&family=Source+Serif+4:ital,opsz,wght@1,8..60,400;1,8..60,500&display=swap');

          /* Hide scrollbar for the panels if they ever do need to scroll on tiny screens */
          .no-scrollbar::-webkit-scrollbar {
            display: none;
          }
          .no-scrollbar {
            -ms-overflow-style: none;
            scrollbar-width: none;
          }

          .bloom-bg {
            position: fixed;
            top: 0;
            left: 0;
            width: 100vw;
            height: 100vh;
            object-fit: cover;
            z-index: 0;
          }

          .liquid-glass-strong {
            background: rgba(255, 255, 255, 0.01);
            background-blend-mode: luminosity;
            backdrop-filter: blur(50px);
            -webkit-backdrop-filter: blur(50px);
            box-shadow: 4px 4px 4px rgba(0, 0, 0, 0.05), inset 0 1px 1px rgba(255, 255, 255, 0.15);
            position: relative;
            border-radius: 24px;
          }

          .liquid-glass-strong::before {
            content: "";
            position: absolute;
            inset: 0;
            border-radius: inherit;
            padding: 1.4px;
            background: linear-gradient(180deg, rgba(255,255,255,0.5) 0%, rgba(255,255,255,0.2) 20%, transparent 40%, transparent 60%, rgba(255,255,255,0.2) 80%, rgba(255,255,255,0.5) 100%);
            -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
            -webkit-mask-composite: xor;
            mask-composite: exclude;
            pointer-events: none;
          }

          .glass-input {
            background: rgba(255, 255, 255, 0.05);
            border: 1px solid rgba(255, 255, 255, 0.15);
            color: #ffffff;
            transition: all 0.2s ease;
          }
          
          .glass-input:focus {
            background: rgba(255, 255, 255, 0.1);
            border-color: rgba(255, 255, 255, 0.4);
            box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.1);
          }

          .glass-input::placeholder {
            color: rgba(255, 255, 255, 0.4);
          }

          .glass-btn {
            background: rgba(255, 255, 255, 0.15);
            border: 1px solid rgba(255, 255, 255, 0.2);
            color: #ffffff;
            transition: all 0.2s ease;
          }

          .glass-btn:hover:not(:disabled) {
            background: rgba(255, 255, 255, 0.25);
            transform: scale(1.02);
          }

          .glass-btn:active:not(:disabled) {
            transform: scale(0.98);
          }

          .glass-pill {
            background: rgba(255, 255, 255, 0.05);
            border: 1px solid rgba(255, 255, 255, 0.1);
            backdrop-filter: blur(10px);
            -webkit-backdrop-filter: blur(10px);
            transition: transform 0.2s ease;
          }
          
          .glass-pill:hover {
            transform: scale(1.05);
          }
        `}
      </style>

      {/* Looping Video Background */}
      <video className="bloom-bg" autoPlay loop muted playsInline>
        <source src="https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260315_073750_51473149-4350-4920-ae24-c8214286f323.mp4" type="video/mp4" />
      </video>

      {/* Main Layout Container */}
      <div style={{
        position: "relative",
        zIndex: 10,
        display: "flex",
        height: "100vh", // Strict 100vh to avoid global scroll
        overflow: "hidden", // Prevent full-page scrolling
        padding: "24px",
        boxSizing: "border-box",
        gap: "24px",
        fontFamily: "'Poppins', sans-serif",
      }}>
        
        {/* LEFT PANEL: Marketing & Branding */}
        <div className="liquid-glass-strong no-scrollbar" style={{
          flex: "0 1 45%", // Reduced from 50% to make it nicely proportioned
          maxWidth: "580px", // Capped width so it doesn't stretch too far
          maxHeight: "calc(100vh - 48px)", // Ensure it fits the screen height
          overflowY: "auto", // Scroll internally ONLY if screen is very small
          padding: "40px", // Reduced from 48px
          display: "flex",
          flexDirection: "column",
          color: "#ffffff"
        }}>
          <div>
            {/* Logo area */}
            <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "32px" }}>
              <svg width="28" height="28" viewBox="0 0 32 32" fill="none">
                <path d="M16 2L2 10L16 18L30 10L16 2Z" fill="rgba(255,255,255,0.9)"/>
                <path d="M2 22L16 30L30 22V10L16 18L2 10V22Z" fill="rgba(255,255,255,0.6)"/>
              </svg>
              <span style={{ fontSize: "18px", fontWeight: "600", letterSpacing: "-0.5px" }}>AlgoAnalytics</span>
            </div>

            {/* Typography */}
            <h1 style={{ 
              fontSize: "clamp(36px, 4vw, 52px)", // Slightly scaled down
              fontWeight: "500", 
              lineHeight: "1.1", 
              letterSpacing: "-0.05em",
              marginBottom: "16px" // Reduced from 24px
            }}>
              Innovating the <br/>
              <span style={{ fontFamily: "'Source Serif 4', serif", fontStyle: "italic", color: "rgba(255,255,255,0.8)" }}>
                spirit of business
              </span>
            </h1>
            
            <p style={{ fontSize: "15px", color: "rgba(255,255,255,0.6)", maxWidth: "480px", marginBottom: "32px", lineHeight: "1.5" }}>
              Revolutionize your financial decision-making with cutting-edge Analytics, Natural Language Querying, and intelligent data insights.
            </p>

            {/* Feature Pills */}
            <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
              <div className="glass-pill" style={{ padding: "8px 16px", borderRadius: "9999px", fontSize: "12px", color: "rgba(255,255,255,0.8)", display: "flex", alignItems: "center", gap: "8px" }}>
                <svg width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2"><path strokeLinecap="round" strokeLinejoin="round" d="M3 15a4 4 0 004 4h9a5 5 0 10-.1-9.999 5.002 5.002 0 10-9.78 2.096A4.001 4.001 0 003 15z" /></svg>
                Cloud Deployments
              </div>
              <div className="glass-pill" style={{ padding: "8px 16px", borderRadius: "9999px", fontSize: "12px", color: "rgba(255,255,255,0.8)", display: "flex", alignItems: "center", gap: "8px" }}>
                <svg width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2"><path strokeLinecap="round" strokeLinejoin="round" d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg>
                AI/ML Solutions
              </div>
              {/* <div className="glass-pill" style={{ padding: "8px 16px", borderRadius: "9999px", fontSize: "12px", color: "rgba(255,255,255,0.8)", display: "flex", alignItems: "center", gap: "8px" }}>
                <svg width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2"><path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
                Generative AI
              </div> */}
            </div>
          </div>

          {/* Bottom Quote section - Uses margin-top: auto to push down safely */}
          <div style={{ marginTop: "auto", paddingTop: "32px" }}>
            <p
              style={{
                fontSize: "11px",
                letterSpacing: "0.1em",
                textTransform: "uppercase",
                color: "rgba(255,255,255,0.5)",
                marginBottom: "6px"
              }}
            >
              NL Stock Screener
            </p>
            <p
              style={{
                fontSize: "14px", // Reduced from 18px to save huge vertical space
                lineHeight: "1.6",
                color: "rgba(255,255,255,0.85)"
              }}
            >
              NL Stock Screener is an{" "}
              <span
                style={{
                  fontFamily: "'Source Serif 4', serif",
                  fontStyle: "italic",
                  color: "rgba(255,255,255,1)"
                }}
              >
                AI-powered research tool
              </span>{" "}
              for Indian equity markets. Simply type your investment idea in plain English — screen stocks by any financial metric, backtest your strategy on historical data, or do both at once. The platform understands your query, generates the analysis automatically, and delivers results as tables and interactive charts.
            </p>
          </div>
        </div>

        {/* RIGHT PANEL: Login Form */}
        <div style={{
          flex: "1 1 auto",
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          padding: "20px"
        }}>
          
          <div className="liquid-glass-strong" style={{
            width: "100%",
            maxWidth: "380px", // Slightly tighter box
            padding: "40px",
            boxSizing: "border-box"
          }}>
            
            <div style={{ marginBottom: "32px", textAlign: "center" }}>
              <h2 style={{ fontSize: "26px", fontWeight: "500", color: "#ffffff", margin: "0 0 8px 0", letterSpacing: "-0.5px" }}>
                Welcome
              </h2>
              <p style={{ fontSize: "14px", color: "rgba(255,255,255,0.6)", margin: 0 }}>
                Access your NL Query Agent dashboard
              </p>
            </div>

            <div>
              <label style={{ display: "block", fontSize: "13px", fontWeight: "500", color: "rgba(255,255,255,0.8)", marginBottom: "8px" }}>
                User ID
              </label>
              
              <input
                className="glass-input"
                type="text"
                placeholder="Enter User ID"
                value={userId}
                onChange={(e) => setUserId(e.target.value)}
                style={{
                  width: "100%",
                  padding: "14px 18px",
                  marginBottom: "24px",
                  borderRadius: "12px",
                  fontSize: "14px",
                  outline: "none",
                  boxSizing: "border-box",
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleLogin();
                }}
              />

              {error && (
                <p style={{ color: "#ffffff", fontSize: "13px", marginTop: "-16px", marginBottom: "20px", display: "flex", alignItems: "center", gap: "6px", fontWeight: "500", background: "rgba(255,255,255,0.1)", padding: "8px 12px", borderRadius: "8px" }}>
                  <svg width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  {error}
                </p>
              )}

              <button
                className="glass-btn"
                onClick={handleLogin}
                disabled={loading}
                style={{
                  width: "100%",
                  padding: "14px",
                  borderRadius: "9999px",
                  cursor: loading ? "not-allowed" : "pointer",
                  fontSize: "14px",
                  fontWeight: "500",
                  boxSizing: "border-box",
                  display: "flex",
                  justifyContent: "center",
                  alignItems: "center",
                  gap: "8px"
                }}
              >
                {loading ? "Authenticating..." : "Continue to Dashboard"}
                {!loading && (
                  <svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 12h14M12 5l7 7-7 7" />
                  </svg>
                )}
              </button>
            </div>

          </div>
        </div>

      </div>
    </>
  );
}