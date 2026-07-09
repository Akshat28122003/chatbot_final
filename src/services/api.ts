const DEFAULT_REMOTE_API_BASE_URL = "http://3.111.51.189:8000";

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || DEFAULT_REMOTE_API_BASE_URL
).replace(/\/+$/, "");

const APP_NAME = "app_2";

console.log("FINAL API URL:", API_BASE_URL);

export function buildApiUrl(path: string) {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;

  return `${API_BASE_URL}${normalizedPath}`;
}

/* =========================
   CREATE SESSION
========================= */

export async function createSession(userId: string) {
  const res = await fetch(
    buildApiUrl(`/apps/${APP_NAME}/users/${userId}/sessions`),
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({}),
    },
  );

  if (!res.ok) {
    throw new Error("Failed to create session");
  }

  return res.json();
}

/* =========================
   LIST ALL SESSIONS
========================= */

export async function listSessions(userId: string) {
  const res = await fetch(
    buildApiUrl(`/apps/${APP_NAME}/users/${userId}/sessions`),
  );

  if (!res.ok) {
    throw new Error("Failed to fetch sessions");
  }

  return res.json();
}

/* =========================
   GET SINGLE SESSION
========================= */

export async function getSession(userId: string, sessionId: string) {
  const res = await fetch(
    buildApiUrl(`/apps/${APP_NAME}/users/${userId}/sessions/${sessionId}`),
  );

  if (!res.ok) {
    throw new Error("Failed to fetch session");
  }

  return res.json();
}

export async function getSessionDetails(userId: string, sessionId: string) {
  return getSession(userId, sessionId);
}

/* =========================
   DELETE SESSION
========================= */

export async function deleteSession(userId: string, sessionId: string) {
  const res = await fetch(
    buildApiUrl(`/apps/${APP_NAME}/users/${userId}/sessions/${sessionId}`),
    {
      method: "DELETE",
    },
  );

  if (!res.ok) {
    throw new Error("Failed to delete session");
  }

  return res.json();
}

/* =========================
   REFINE QUERY
   (KEEP OLD FOR NOW)
========================= */

export async function refineQuery(query: string) {
  const res = await fetch(buildApiUrl("/api/refine"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      query,
    }),
  });

  if (!res.ok) {
    throw new Error("Failed to refine query");
  }

  return res.json();
}

// export async function refineQuery(
//   userId: string,
//   query: string
// ) {
//   const res = await fetch(
//     buildApiUrl("/api/refine"),
//     {
//       method: "POST",
//       headers: {
//         "Content-Type": "application/json",
//       },
//       body: JSON.stringify({
//         user_id: userId,
//         query,
//       }),
//     }
//   );

//   if (!res.ok) {
//     throw new Error("Failed to refine query");
//   }

//   return res.json();
// }

/* =========================
   FINAL SCREEN QUERY
   (KEEP OLD FOR NOW)
========================= */

export async function screenQuery(
  userId: string,
  sessionId: string,
  query: string,
) {
  const res = await fetch(buildApiUrl("/api/screen"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      user_id: userId,
      session_id: sessionId,
      query,
    }),
  });

  if (!res.ok) {
    throw new Error("Failed to execute screen query");
  }

  return res.json();
}

/* =========================
   BT INTERPRET
   (KEEP OLD FOR NOW)
========================= */

// export async function btInterpret(payload: {
//   user_id: string;
//   session_id: string;
//   query: string;
//   tickers?: string[];
//   cycle_plan?: any[];
//   query_id?: string;
// }) {
//   const res = await fetch(
//     buildApiUrl("/api/bt/interpret"),
//     {
//       method: "POST",
//       headers: {
//         "Content-Type": "application/json",
//       },
//       body: JSON.stringify(payload),
//     }
//   );

//   if (!res.ok) {
//     throw new Error("Failed to interpret backtest query");
//   }

//   return res.json();
// }

// /* =========================
//    BT EXECUTE
//    (KEEP OLD FOR NOW)
// ========================= */

// export async function btExecute(payload: {
//   user_id: string;
//   session_id: string;
//   query_id?: string;
//   structured_query?: any;
//   cot?: string;
//   original_cot?: string;
// }) {
//   const res = await fetch(
//     buildApiUrl("/api/bt/execute"),
//     {
//       method: "POST",
//       headers: {
//         "Content-Type": "application/json",
//       },
//       body: JSON.stringify(payload),
//     }
//   );

//   if (!res.ok) {
//     throw new Error("Failed to execute backtest");
//   }

//   return res.json();
// }

/* =========================
   RUN ORCHESTRATOR QUERY
========================= */

export async function runQuery(
  userId: string,
  sessionId: string,
  query: string,
) {
  const payload = {
    app_name: APP_NAME,
    user_id: userId,
    session_id: sessionId,
    new_message: {
      role: "user",
      parts: [
        {
          text: query,
        },
      ],
    },
  };

  console.log("RUN PAYLOAD:", payload);

  const res = await fetch(buildApiUrl("/api/run"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    throw new Error("Failed to execute query");
  }

  const data = await res.json();

  console.log("RAW RUN RESPONSE:", data);

  // New custom /api/run returns an object
  // {
  //   result: { ... }
  // }
  const parsedResult = data?.result ?? data;

  console.log("PARSED RESULT:", parsedResult);
  console.log("BT MANIFEST:", parsedResult?.bt_manifest_path);

  return {
    raw: data,
    result: parsedResult,
  };
}

/* =========================
   GET BT MANIFEST
========================= */

export async function getBtManifest(manifestFilename: string) {
  const res = await fetch(buildApiUrl(`/api/bt/manifest/${manifestFilename}`));

  if (!res.ok) {
    throw new Error("Failed to fetch BT manifest");
  }

  const data = await res.json();

  console.log("BT MANIFEST RESPONSE:", data);

  return data;
}
