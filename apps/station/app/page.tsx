import { Button } from '@es2/ui';

interface HealthResult {
  status: string;
  checks?: {
    postgres?: string;
    redis?: string;
  };
}

async function fetchApiHealth(): Promise<HealthResult> {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/v1';
  try {
    const res = await fetch(`${apiUrl}/health`, { cache: 'no-store' });
    return (await res.json()) as HealthResult;
  } catch {
    return { status: 'unreachable' };
  }
}

export default async function HomePage() {
  const health = await fetchApiHealth();

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col items-start justify-center gap-6 px-6 py-12">
      <h1 className="text-3xl font-semibold tracking-tight">ES2 Transit — Station</h1>
      <p className="text-[var(--neutral-700)]">
        Station portal scaffold. No station operations features built yet.
      </p>
      <div className="w-full rounded-[var(--radius-lg)] border border-[var(--neutral-200)] bg-white p-4">
        <p className="text-sm font-medium text-[var(--neutral-700)]">API Health</p>
        <p className="mt-1 font-mono text-sm">status: {health.status}</p>
        {health.checks ? (
          <p className="mt-1 font-mono text-xs text-[var(--neutral-700)]">
            postgres: {health.checks.postgres ?? 'unknown'} · redis:{' '}
            {health.checks.redis ?? 'unknown'}
          </p>
        ) : null}
      </div>
      <Button variant="primary" size="lg">
        Scaffold Ready
      </Button>
    </main>
  );
}
