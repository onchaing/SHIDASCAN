import { NextResponse } from "next/server";
import { SUBGRAPH_URL } from "@/lib/subgraph";

export async function POST(request: Request) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ errors: [{ message: "Invalid JSON request body" }] }, { status: 400 });
  }

  if (
    typeof payload !== "object" ||
    payload === null ||
    !("query" in payload) ||
    typeof payload.query !== "string" ||
    payload.query.length === 0 ||
    payload.query.length > 50_000
  ) {
    return NextResponse.json({ errors: [{ message: "A GraphQL query is required" }] }, { status: 400 });
  }

  try {
    const upstream = await fetch(SUBGRAPH_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ query: payload.query }),
      cache: "no-store",
    });
    const responseBody = await upstream.text();
    return new Response(responseBody, {
      status: upstream.status,
      headers: {
        "content-type": upstream.headers.get("content-type") ?? "application/json",
        "cache-control": "no-store",
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Subgraph request failed";
    return NextResponse.json({ errors: [{ message }] }, { status: 502 });
  }
}
