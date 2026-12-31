export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { scheduleCacheWarmup } = await import('./lib/cacheWarmup');
    scheduleCacheWarmup();
  }
}
