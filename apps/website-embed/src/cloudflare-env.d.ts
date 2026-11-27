/**
 * The Worker bindings this app reads through `cloudflare:workers`. Keep in
 * step with wrangler.jsonc.
 */
declare module "cloudflare:workers" {
  export const env: {
    /** Hyperdrive in front of Postgres; `connectionString` is per request. */
    HYPERDRIVE: { connectionString: string };
  };
}
