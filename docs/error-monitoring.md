# Client-side error monitoring

The browser error boundary protects the interface even when remote monitoring is not configured. Production errors are sent to Sentry only when the deployment receives the `SENTRY_DSN` GitHub Actions secret.

## Configure Sentry

1. Create or open a Sentry project configured for a React application.
2. Copy the project's DSN from its project settings.
3. In GitHub, open **FernandeLuan/BuddyClass → Settings → Secrets and variables → Actions**.
4. Create a repository secret named `SENTRY_DSN` and paste the DSN as its value.
5. Merge the monitoring change into `main); the production deployment will inject the DSN at build time.

The deployment workflow reports a warning when the secret is absent. It never prints the DSN value.

## Data handling

The client configuration disables default personally identifiable information and scrubs user identity, event messages, exception messages, request bodies, headers, cookies, query strings and breadcrumbs before sending events. Do not place service-role keys, database credentials or other privileged secrets in the DSN setting.

The DSN identifies the Sentry project and is necessarily included in the browser bundle. It is not an authentication credential for the Buddy Class backend.
