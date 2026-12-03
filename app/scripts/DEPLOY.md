# Deploy EatSmart

Run from the mobile repository using PowerShell 7.3 or newer:

```powershell
pwsh -File scripts/deploy.ps1
```

The script runs backend tests and frontend typechecking, checks Vercel/Expo login,
verifies the EAS environment's backend URL, links the existing Vercel project,
compares the live Neon migration revision with the repository's Alembic head,
applies pending migrations, deploys production, verifies the public health endpoint,
then builds the Android APK with the `preview` profile. It waits for completion;
EAS prints the installation/download link. Uncommitted local source changes are included.
It does not commit, push, submit to Google Play, or install the APK on a device.

Prerequisites:

- Node/npm on PATH, mobile dependencies installed with `npm ci`.
- Backend dependencies installed with `uv sync --frozen` in the backend folder.
- Backend `.env` contains the production **direct** Neon `DATABASE_URL`.
  It must refer to the same database configured in Vercel. Credentials are never printed.
- Vercel production environment variables are already configured (database URLs,
  Firebase credentials, Groq and USDA keys). The script preserves them.
- The EAS `preview` environment contains the production `EXPO_PUBLIC_API_URL`,
  Firebase settings and the `GOOGLE_SERVICES_JSON` file variable; Android signing
  credentials are already configured. The script checks the API URL before deployment.
- Log in if necessary:

```powershell
npx --yes vercel@66.2.0 login
npx --yes eas-cli@27.5.0 login
```

Useful variants:

```powershell
# Show the plan without connecting to services or changing anything.
pwsh -File scripts/deploy.ps1 -Plan

# Backend and migrations only; no APK build.
pwsh -File scripts/deploy.ps1 -SkipAndroid

# Build only, after checking production health; do not migrate or redeploy.
pwsh -File scripts/deploy.ps1 -SkipBackend

# Submit the APK build and return without waiting for completion.
pwsh -File scripts/deploy.ps1 -NoWait

# Use a different backend checkout.
pwsh -File scripts/deploy.ps1 -BackendPath 'C:\path\to\EatSmartBackend'
```

`-SkipChecks` skips pytest/typechecking only; authentication, database checks and
API health checks still run. `-BuildProfile`, `-ApiUrl`, `-VercelProject` and
`-VercelScope` can override the defaults. A custom build profile needs an explicit
`environment` in `eas.json` with a matching API URL. CLI versions are pinned in the script.

This is a real production deployment when `-Plan` is absent. Review any new
migrations before running: the script applies checked-in migrations without
additional prompts and does not create a backup or automatically roll back.
No migration is run when Neon is already at the current head.

On failure, subsequent steps stop. Earlier successful migrations/deployments
remain in place. Fix the reported problem and rerun; use `-SkipBackend` to resume
only the APK build after a successful backend deployment. If a build submission
was interrupted, check EAS before rerunning to avoid creating a duplicate build:

```powershell
npx --yes eas-cli@27.5.0 build:list --platform android --limit 3 --non-interactive
```
