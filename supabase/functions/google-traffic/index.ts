// Google Routes API proxy: returns live, traffic-aware durations for the app's roads.
// The API key stays server-side; the browser only ever talks to this function.

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

interface LatLng {
  lat: number;
  lng: number;
}

interface RoadQuery {
  id: string; // edge_key in the app's graph
  from: LatLng;
  to: LatLng;
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    // The key can come from the caller (self-managed) or a server secret if configured.
    const body = await req.json().catch(() => null);
    const roads: RoadQuery[] = body?.roads;
    const providedKey = typeof body?.googleApiKey === 'string' ? body.googleApiKey : null;
    const apiKey = providedKey || Deno.env.get("GOOGLE_MAPS_API_KEY");

    if (!apiKey) {
      return json(
        { error: "No Google Maps API key. Add one in the app's traffic settings." },
        503,
      );
    }

    if (!Array.isArray(roads) || roads.length === 0) {
      return json({ error: "Provide a `roads` array with id, from and to." }, 400);
    }

    // Google Routes API: computeRoutes matrix, one origin/destination pair per road,
    // with traffic-aware travel time. Batching in chunks of 25 to stay well within limits.
    const results: { id: string; durationWithTrafficMin: number | null; durationBaseMin: number | null }[] = [];

    for (let i = 0; i < Math.min(roads.length, 100); i += 25) {
      const chunk = roads.slice(i, i + 25);
      const origins = chunk.map((r) => ({ waypoint: { location: { latLng: r.from } } }));
      const destinations = chunk.map((r) => ({ waypoint: { location: { latLng: r.to } } }));

      const resp = await fetch("https://routes.googleapis.com/distanceMatrix/v2:computeRouteMatrix", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": apiKey,
          "X-Goog-FieldMask":
            "originIndex,destinationIndex,duration,staticDuration,status",
        },
        body: JSON.stringify({
          origins,
          destinations,
          travelMode: "DRIVE",
          routingPreference: "TRAFFIC_AWARE",
          departureTime: undefined, // now
        }),
      });

      if (!resp.ok) {
        const text = await resp.text();
        return json(
          { error: `Google Routes API error (${resp.status}): ${text.slice(0, 300)}` },
          502,
        );
      }

      const data = (await resp.json()) as Array<{
        originIndex: number;
        destinationIndex: number;
        duration?: string; // e.g. "820s" — includes live traffic
        staticDuration?: string; // e.g. "640s" — no traffic
        status?: { code?: number; message?: string };
      }>;

      for (const row of data) {
        // Matrix endpoints are paired by index. Ignore cross-product rows where
        // originIndex and destinationIndex differ.
        if (row.originIndex !== row.destinationIndex) continue;
        const road = chunk[row.originIndex];
        if (!road) continue;
        const toMin = (v?: string) => (v ? parseFloat(v.replace("s", "")) / 60 : null);
        results.push({
          id: road.id,
          durationWithTrafficMin: row.status?.code ? null : toMin(row.duration),
          durationBaseMin: row.status?.code ? null : toMin(row.staticDuration),
        });
      }
    }

    return json({ results });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : "Unknown error" }, 500);
  }
});
