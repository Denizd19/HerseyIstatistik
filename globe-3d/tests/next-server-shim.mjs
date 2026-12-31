// Minimal next/server shim for node:test — only what API routes under test use.
export class NextResponse extends Response {
  static json(body, init) {
    const headers = new Headers(init?.headers);
    if (!headers.has('content-type')) headers.set('content-type', 'application/json');
    return new Response(JSON.stringify(body), { ...init, headers });
  }
}

export function after() {}
