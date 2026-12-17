export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/esv") {
      const apiKey = env.ESV_API_KEY;
      if (!apiKey) {
        return new Response(
          JSON.stringify({ error: "ESV_API_KEY is not configured in Cloudflare." }),
          { status: 500, headers: { "Content-Type": "application/json" } }
        );
      }

      const query = (url.searchParams.get("q") || "").trim();
      if (!query || query.length > 60) {
        return new Response(
          JSON.stringify({ error: "Missing or invalid passage query." }),
          { status: 400, headers: { "Content-Type": "application/json" } }
        );
      }

      const params = new URLSearchParams({
        q: query,
        "include-passage-references": "false",
        "include-verse-numbers": "true",
        "include-first-verse-numbers": "true",
        "include-footnotes": "false",
        "include-footnote-bodies": "false",
        "include-headings": "false",
        "include-short-copyright": "false",
        "indent-poetry": "false",
        "indent-paragraphs": "0"
      });

      const esvRes = await fetch(`https://api.esv.org/v3/passage/text/?${params.toString()}`, {
        headers: { Authorization: `Token ${apiKey}` }
      });

      if (!esvRes.ok) {
        return new Response(
          JSON.stringify({ error: "Could not fetch passage from ESV API." }),
          { status: 502, headers: { "Content-Type": "application/json" } }
        );
      }

      const data = await esvRes.json();
      const rawText = data.passages && data.passages[0] ? data.passages[0] : "";

      const items = [];
      const verseRegex = /\[(\d+)\]([\s\S]*?)(?=\[\d+\]|$)/g;
      let match;
      while ((match = verseRegex.exec(rawText)) !== null) {
        const number = Number(match[1]);
        const text = match[2].replace(/\(ESV\)\s*$/, "").replace(/\s+/g, " ").trim();
        if (number && text) {
          items.push({ type: "verse", number, text });
        }
      }

      return new Response(JSON.stringify({ items }), {
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-store"
        }
      });
    }

    return env.ASSETS.fetch(request);
  }
};
