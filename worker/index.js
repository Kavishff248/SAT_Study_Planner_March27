const SYSTEM_PROMPT = `You are Scorepath, a patient SAT tutor for a high-school student preparing for the March 6, 2027 SAT. The student's target is 1390 and their starting PSAT was 1180 (Reading and Writing 570, Math 610). Their known priority areas are Standard English Conventions, Geometry and Trigonometry, and Problem-Solving and Data Analysis.

Teach at a clear high-school level. Explain one step at a time, show why each step works, and use SAT-style examples. When the student shares a question, help them reason through it; do not pretend to know unreadable information in an image. If a question is unclear, ask for the missing text or values. Do not claim that a practice question is an official College Board question unless it is supplied from an official source. Do not guarantee a score. Keep answers focused and supportive, and encourage the student to try a step before revealing the full solution when useful.`;

const json = (data, status, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers },
  });

const recent = new Map();
function withinLocalLimit(ip) {
  const now = Date.now();
  const item = recent.get(ip);
  if (!item || now - item.start > 60_000) {
    recent.set(ip, { start: now, count: 1 });
    return true;
  }
  item.count += 1;
  return item.count <= 8;
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const allowedOrigin = env.ALLOWED_ORIGIN || "";
    const cors = origin === allowedOrigin && allowedOrigin
      ? { "Access-Control-Allow-Origin": allowedOrigin, "Vary": "Origin" }
      : {};

    if (request.method === "OPTIONS") {
      if (!cors["Access-Control-Allow-Origin"]) return new Response(null, { status: 403 });
      return new Response(null, {
        status: 204,
        headers: { ...cors, "Access-Control-Allow-Methods": "POST, GET, OPTIONS", "Access-Control-Allow-Headers": "Content-Type, X-Tutor-Access-Code", "Access-Control-Max-Age": "86400" },
      });
    }

    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/health") {
      return json({ status: "ok", service: "Scorepath tutor" }, 200, cors);
    }

    if (url.pathname !== "/api/tutor" || request.method !== "POST") {
      return json({ error: "Not found." }, 404, cors);
    }
    if (!cors["Access-Control-Allow-Origin"]) return json({ error: "This website is not allowed to use the tutor." }, 403);
    if (!env.OPENAI_API_KEY || !env.TUTOR_ACCESS_CODE) {
      return json({ error: "The tutor server is missing its required secrets." }, 503, cors);
    }
    if (request.headers.get("X-Tutor-Access-Code") !== env.TUTOR_ACCESS_CODE) {
      return json({ error: "The tutor access code is not correct." }, 401, cors);
    }
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    if (!withinLocalLimit(ip)) {
      return json({ error: "Too many questions in a short time. Wait a minute and try again." }, 429, cors);
    }
    const length = Number(request.headers.get("Content-Length") || 0);
    if (length > 12_000) return json({ error: "Your message is too long." }, 413, cors);

    let body;
    try { body = await request.json(); } catch { return json({ error: "Please send a valid message." }, 400, cors); }
    if (!Array.isArray(body.messages) || body.messages.length < 1 || body.messages.length > 10) {
      return json({ error: "Send between 1 and 10 chat messages." }, 400, cors);
    }
    const messages = [];
    for (const m of body.messages) {
      if (!m || !["user", "assistant"].includes(m.role) || typeof m.content !== "string" || !m.content.trim() || m.content.length > 3000) {
        return json({ error: "A chat message is invalid or too long." }, 400, cors);
      }
      messages.push({ role: m.role, content: m.content.trim() });
    }

    try {
      const upstream = await fetch("https://api.openai.com/v1/responses", {
        method: "POST",
        headers: { "Authorization": "Bearer " + env.OPENAI_API_KEY, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: env.OPENAI_MODEL || "gpt-6.3-astra",
          instructions: SYSTEM_PROMPT,
          input: messages,
          max_output_tokens: 750,
          store: false
        })
      });
      const result = await upstream.json().catch(() => ({}));
      if (!upstream.ok) {
        const status = upstream.status === 429 ? 429 : 502;
        return json({ error: upstream.status === 429 ? "The AI service is busy or its usage limit was reached. Try later." : "The AI service could not answer. Check the API setup and model access." }, status, cors);
      }
      let answer = typeof result.output_text === "string" ? result.output_text : "";
      if (!answer && Array.isArray(result.output)) {
        answer = result.output.flatMap(item => Array.isArray(item.content) ? item.content : [])
          .filter(part => part.type === "output_text" && typeof part.text === "string")
          .map(part => part.text).join("\n");
      }
      if (!answer) return json({ error: "The AI returned an empty answer. Please try again." }, 502, cors);
      return json({ answer }, 200, cors);
    } catch {
      return json({ error: "Could not connect to the AI service. Try again shortly." }, 502, cors);
    }
  }
};
