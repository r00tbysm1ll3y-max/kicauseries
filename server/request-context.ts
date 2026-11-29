import { AsyncLocalStorage } from 'node:async_hooks';

/**
 * Data per permintaan yang dibutuhkan jauh di dalam kode (mis. token OIDC Vercel untuk Blob).
 * Vercel mengirim token OIDC di header "x-vercel-oidc-token" pada setiap permintaan.
 */
interface RequestContext {
  oidcToken?: string;
}

const als = new AsyncLocalStorage<RequestContext>();

export const runWithRequestContext = <T>(ctx: RequestContext, fn: () => T): T => als.run(ctx, fn);

/** Token OIDC Vercel untuk permintaan yang sedang berjalan (atau dari env saat development) */
export const currentOidcToken = (): string | undefined =>
  als.getStore()?.oidcToken?.trim() || process.env.VERCEL_OIDC_TOKEN?.trim() || undefined;
