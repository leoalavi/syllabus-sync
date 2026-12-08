/**
 * Reports uncaught server errors (called by instrumentation.ts).
 *
 * The Sentry server SDKs don't run reliably under OpenNext on Workers, so this
 * posts one minimal event straight to Sentry's ingest endpoint when a DSN is
 * set. Privacy (docs/monitoring.md): error type, stack location, route and
 * digest only. Never the message (database errors quote values), the query
 * string, headers, cookies, body or user.
 */

export interface ServerErrorReport {
  name: string;
  digest?: string;
  route: string;
  method: string;
  stack: string[];
}

export function describeServerError(
  error: unknown,
  request: { path: string; method: string },
  context: { routePath?: string },
): ServerErrorReport {
  const err = error as { name?: string; digest?: string; stack?: string } | null;
  return {
    name: String(err?.name ?? 'Error'),
    ...(err?.digest ? { digest: String(err.digest) } : {}),
    // The route pattern (/units/[id]) rather than the path, which can hold ids.
    route: context.routePath ?? request.path.split(/[?#]/)[0],
    method: request.method,
    // Frames only: the stack's first lines repeat the message.
    stack: (err?.stack ?? '')
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => /^at .*:\d+:\d+\)?$/.test(line))
      .slice(0, 12),
  };
}

export function sentryEnvelope(
  dsn: string | undefined,
  report: ServerErrorReport,
): { url: string; body: string } | null {
  const match = /^https:\/\/([a-f0-9]{32})@([a-z0-9.-]+\.sentry\.io)\/(\d+)$/i.exec(dsn ?? '');
  if (!match) return null;
  const [, key, host, project] = match;
  const eventId = crypto.randomUUID().replaceAll('-', '');
  const event = {
    event_id: eventId,
    timestamp: Date.now() / 1000,
    platform: 'javascript',
    level: 'error',
    logger: 'server',
    transaction: `${report.method} ${report.route}`,
    tags: { runtime: 'cloudflare-worker', ...(report.digest ? { digest: report.digest } : {}) },
    exception: { values: [{ type: report.name, value: `${report.method} ${report.route}` }] },
    extra: { stack: report.stack },
  };
  return {
    url: `https://${host}/api/${project}/envelope/?sentry_version=7&sentry_key=${key}`,
    body: [
      JSON.stringify({ event_id: eventId }),
      JSON.stringify({ type: 'event' }),
      JSON.stringify(event),
    ].join('\n'),
  };
}

export async function reportServerError(report: ServerErrorReport): Promise<void> {
  // Always in Cloudflare's own logs, whether or not Sentry is on.
  console.error(JSON.stringify({ event: 'server_error', ...report }));
  const envelope = sentryEnvelope(process.env.NEXT_PUBLIC_SENTRY_DSN, report);
  if (!envelope) return;
  try {
    await fetch(envelope.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-sentry-envelope' },
      body: envelope.body,
      signal: AbortSignal.timeout(3000),
    });
  } catch {
    // Reporting must never cause another error.
  }
}
