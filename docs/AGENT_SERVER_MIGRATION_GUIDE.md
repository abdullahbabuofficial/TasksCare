# Agent Server Migration Guide

This guide provides comprehensive instructions for AI agents and developers to safely migrate the TasksCare application to a new server using the automated workflow.

## Overview

The **Agent Server Migration Workflow** (`agent-server-migration.yml`) is a comprehensive, automated pipeline designed to safely migrate the TasksCare application between environments or servers with minimal downtime and maximum safety.

## Workflow Capabilities

### Migration Types

The workflow supports five migration modes:

1. **Full Migration** (`full`)
   - Complete migration of database, Edge functions, and frontend
   - Recommended for initial server setup or complete environment replication
   - Includes all validation, backup, and verification steps

2. **Database Only** (`database-only`)
   - Migrates only the PostgreSQL schema and data
   - Useful for database updates without touching application code
   - Skips frontend and Edge function deployments

3. **Frontend Only** (`frontend-only`)
   - Deploys only the React frontend application
   - Useful for UI updates without database changes
   - Skips database and Edge function steps

4. **Edge Functions Only** (`edge-only`)
   - Deploys only Supabase Edge Functions
   - Useful for serverless function updates
   - Skips database and frontend deployments

5. **Dry Run** (`dry-run`)
   - Validation and planning only, no actual deployment
   - Tests secret configuration and migration file validity
   - Generates migration plan without making changes

## Prerequisites

### Required GitHub Secrets

Before running the migration workflow, configure these secrets in your GitHub repository settings:

#### Target Environment Secrets

```
TARGET_SUPABASE_URL              # New Supabase project URL
TARGET_SUPABASE_ANON_KEY         # New Supabase anon key
TARGET_SUPABASE_PROJECT_REF      # New project reference (e.g., abc123def456)
TARGET_SUPABASE_ACCESS_TOKEN     # Supabase management API token
TARGET_SUPABASE_DB_PASSWORD      # Database password
TARGET_VERCEL_TOKEN              # Vercel deployment token
TARGET_VERCEL_ORG_ID             # Vercel organization ID
TARGET_VERCEL_PROJECT_ID         # Vercel project ID
VITE_PUBLIC_SITE_URL             # New site URL (e.g., https://new.taskscare.com)
RESEND_API_KEY                   # Email service API key
```

#### Optional: Source Environment Secrets (for backup)

```
SOURCE_SUPABASE_URL              # Current Supabase URL
SOURCE_SUPABASE_ANON_KEY         # Current anon key
SOURCE_SUPABASE_PROJECT_REF      # Current project ref
SOURCE_SUPABASE_ACCESS_TOKEN     # Current access token
```

### How to Get Supabase Credentials

1. **Project URL & Anon Key:**
   - Go to Supabase Dashboard → Project Settings → API
   - Copy `URL` and `anon public` key

2. **Project Reference:**
   - Found in the project URL: `https://app.supabase.com/project/[PROJECT_REF]`
   - Or in Project Settings → General

3. **Access Token:**
   - Go to https://app.supabase.com/account/tokens
   - Generate a new access token
   - Store securely (cannot be viewed again)

4. **Database Password:**
   - Set during project creation
   - Can be reset in Settings → Database → Database Password

### How to Get Vercel Credentials

1. **Vercel Token:**
   - Go to https://vercel.com/account/tokens
   - Create a new token with appropriate scope

2. **Organization ID & Project ID:**
   ```bash
   # Install Vercel CLI
   npm i -g vercel

   # Login and link project
   vercel link

   # Get IDs from .vercel/project.json
   cat .vercel/project.json
   ```

## Running the Migration

### Using GitHub Web Interface

1. Go to **Actions** tab in your repository
2. Select **Agent Server Migration** workflow
3. Click **Run workflow**
4. Configure parameters:
   - **Migration type:** Choose from `full`, `database-only`, `frontend-only`, `edge-only`, or `dry-run`
   - **Skip backup:** Set to `false` (recommended) or `true`
   - **Auto rollback:** Set to `true` (recommended) or `false`
   - **Target environment:** Choose `staging` or `production`
   - **Migration notes:** Add context (e.g., "Migrating to new hosting provider")
5. Click **Run workflow**

### Using GitHub CLI

```bash
# Full migration to staging
gh workflow run agent-server-migration.yml \
  --field migration_type=full \
  --field target_environment=staging \
  --field skip_backup=false \
  --field auto_rollback=true \
  --field migration_notes="Initial staging environment setup"

# Database-only migration
gh workflow run agent-server-migration.yml \
  --field migration_type=database-only \
  --field target_environment=production \
  --field migration_notes="Schema update for v2.0"

# Dry run (validation only)
gh workflow run agent-server-migration.yml \
  --field migration_type=dry-run \
  --field target_environment=staging \
  --field migration_notes="Pre-migration validation"

# Frontend deployment only
gh workflow run agent-server-migration.yml \
  --field migration_type=frontend-only \
  --field target_environment=production \
  --field migration_notes="UI hotfix deployment"
```

## Migration Workflow Stages

### Stage 1: Pre-Migration Validation

**Purpose:** Validates environment readiness before proceeding

**Checks:**
- ✅ All required secrets are configured
- ✅ Migration files exist and are valid
- ✅ Application builds successfully
- ✅ Creates migration manifest for tracking

**Outputs:**
- Migration manifest JSON
- Build artifact
- Validation status

### Stage 2: Backup Current State

**Purpose:** Creates safety backup before making changes

**Actions:**
- 💾 Dumps current database schema
- 💾 Archives migration files
- 💾 Saves Edge function code
- 💾 Creates timestamped backup artifact

**Artifact:** `migration-backup-{run_number}.tar.gz` (retained for 90 days)

### Stage 3: Database Preparation

**Purpose:** Validates migration files before execution

**Checks:**
- 📋 Counts migration files
- 📋 Validates SQL syntax
- 📋 Checks for common issues
- 📋 Verifies RLS policies exist

### Stage 4: Build Artifacts

**Purpose:** Builds frontend with target environment configuration

**Actions:**
- 🔨 Installs dependencies
- 🔨 Runs production build with target URLs
- 🔨 Uploads build artifact

**Environment Variables:**
- `VITE_SUPABASE_URL` → Target Supabase URL
- `VITE_SUPABASE_ANON_KEY` → Target anon key
- `VITE_USE_SUPABASE_DATA` → `true`

### Stage 5: Database Migration

**Purpose:** Applies database migrations to target

**Actions:**
- 🔄 Links Supabase CLI to target project
- 🔄 Pushes all migrations
- 🔄 Verifies migration application
- 🔄 Lists applied migrations

**Safety:** Uses `supabase db push --include-all` for comprehensive migration

### Stage 6: Deploy Edge Functions

**Purpose:** Deploys serverless Edge functions

**Actions:**
- ⚡ Deploys all functions in `supabase/functions/`
- ⚡ Sets environment secrets (RESEND_API_KEY, CORS_ALLOWED_ORIGINS)
- ⚡ Verifies function accessibility
- ⚡ Health checks each function

### Stage 7: Deploy Frontend

**Purpose:** Deploys React SPA to Vercel

**Actions:**
- 🌐 Deploys prebuilt artifact
- 🌐 Supports preview and production deployments
- 🌐 Returns deployment URL

**Deployment Mode:**
- Staging → Preview deployment
- Production → Production deployment (requires manual approval)

### Stage 8: Smoke Tests

**Purpose:** Validates deployment with automated tests

**Actions:**
- 🎭 Runs Playwright E2E tests
- 🎭 Tests against deployed URL
- 🎭 Generates test report artifact

### Stage 9: Post-Migration Verification

**Purpose:** Comprehensive health checks

**Checks:**
- ✅ Frontend HTTP 200 status (5 retries)
- ✅ Edge functions are reachable
- ✅ All deployment stages succeeded
- ✅ Generates verification summary

### Stage 10: Migration Report

**Purpose:** Documents migration results

**Generates:**
- 📊 Markdown report with all stage statuses
- 📊 Deployment URLs and configuration
- 📊 Next steps for manual verification
- 📊 Rollback instructions
- 📊 Creates GitHub issue on failure

**Artifact:** `migration-report-{run_number}.md` (retained for 90 days)

## Migration Scenarios

### Scenario 1: New Production Server Setup

**Use Case:** Setting up TasksCare on a brand new production server

```bash
# Step 1: Dry run to validate
gh workflow run agent-server-migration.yml \
  --field migration_type=dry-run \
  --field target_environment=production

# Step 2: Full migration
gh workflow run agent-server-migration.yml \
  --field migration_type=full \
  --field target_environment=production \
  --field skip_backup=false \
  --field auto_rollback=true \
  --field migration_notes="Initial production server setup"
```

### Scenario 2: Database Schema Update

**Use Case:** Applying new migrations to existing server

```bash
gh workflow run agent-server-migration.yml \
  --field migration_type=database-only \
  --field target_environment=production \
  --field migration_notes="Add user_preferences table"
```

### Scenario 3: Hotfix Deployment

**Use Case:** Deploying urgent frontend fix without DB changes

```bash
gh workflow run agent-server-migration.yml \
  --field migration_type=frontend-only \
  --field target_environment=production \
  --field skip_backup=true \
  --field migration_notes="Fix critical UI bug in login form"
```

### Scenario 4: Edge Function Update

**Use Case:** Updating OTP email template

```bash
gh workflow run agent-server-migration.yml \
  --field migration_type=edge-only \
  --field target_environment=production \
  --field migration_notes="Update OTP email branding"
```

## Post-Migration Verification Checklist

After migration completes, manually verify:

### 1. Frontend Application
- [ ] Site loads at deployment URL
- [ ] Static assets load (CSS, images)
- [ ] Console shows no critical errors
- [ ] Login page renders correctly

### 2. Authentication Flow
- [ ] User registration works
- [ ] OTP email is received
- [ ] OTP verification succeeds
- [ ] Login with password works
- [ ] Session persistence works

### 3. Database Operations
- [ ] Can create new tasks
- [ ] Can view task list
- [ ] Can submit task proofs
- [ ] Profile updates persist

### 4. Edge Functions
- [ ] OTP emails are sent
- [ ] Email has correct branding
- [ ] CORS is configured correctly
- [ ] Response times are acceptable

### 5. Admin Operations
- [ ] Admin login works
- [ ] Can approve/reject tasks
- [ ] Can manage users
- [ ] Wallet operations work

## Troubleshooting

### Migration Fails at Database Stage

**Symptom:** Database migration job fails

**Solutions:**
1. Check migration file syntax:
   ```bash
   cat supabase/migrations/*.sql | grep -i "error\|invalid"
   ```

2. Verify Supabase credentials:
   ```bash
   # Test access token
   curl -H "Authorization: Bearer $TARGET_SUPABASE_ACCESS_TOKEN" \
     https://api.supabase.com/v1/projects
   ```

3. Check migration history:
   ```bash
   supabase migration list --project-ref $TARGET_SUPABASE_PROJECT_REF
   ```

### Edge Functions Not Accessible

**Symptom:** Health check shows HTTP 000 or timeout

**Solutions:**
1. Verify function deployed:
   - Check Supabase Dashboard → Edge Functions
   - Look for deployment timestamp

2. Check function logs:
   - Go to Dashboard → Edge Functions → Logs
   - Look for startup errors

3. Verify secrets are set:
   ```bash
   supabase secrets list --project-ref $TARGET_SUPABASE_PROJECT_REF
   ```

4. Test function directly:
   ```bash
   curl -X POST \
     -H "Authorization: Bearer $TARGET_SUPABASE_ANON_KEY" \
     -H "Content-Type: application/json" \
     "$TARGET_SUPABASE_URL/functions/v1/make-server-83992acc/health"
   ```

### Frontend Shows "Supabase Connection Error"

**Symptom:** Frontend loads but shows connection errors

**Solutions:**
1. Verify environment variables in Vercel:
   - Go to Vercel Project → Settings → Environment Variables
   - Ensure `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are set

2. Redeploy with correct env vars:
   ```bash
   gh workflow run agent-server-migration.yml \
     --field migration_type=frontend-only \
     --field target_environment=production
   ```

3. Check CORS configuration:
   - Verify `CORS_ALLOWED_ORIGINS` includes your site URL
   - Should be: `https://www.taskscare.com,https://taskscare.com`

### Build Fails During Artifact Stage

**Symptom:** Build stage fails with TypeScript errors

**Solutions:**
1. Fix TypeScript errors locally first:
   ```bash
   npm run typecheck
   npm run build
   ```

2. Ensure all dependencies are installed:
   ```bash
   rm -rf node_modules package-lock.json
   npm install
   ```

3. Check for missing environment variables:
   - Verify all `VITE_*` secrets are set in GitHub

## Rollback Procedures

### Automatic Rollback

If `auto_rollback` is enabled and a critical failure occurs:
- Workflow automatically restores from backup
- Previous deployment is reactivated
- GitHub issue is created with details

### Manual Rollback

If you need to rollback manually:

1. **Identify backup artifact:**
   - Go to failed workflow run
   - Download `migration-backup-{run_number}.tar.gz`

2. **Restore database:**
   ```bash
   # Extract backup
   tar -xzf migration-backup-*.tar.gz

   # Restore schema
   psql -h db.{project-ref}.supabase.co \
     -U postgres -d postgres < backup/backup_schema.sql
   ```

3. **Redeploy previous version:**
   ```bash
   # Checkout previous commit
   git checkout {previous-commit-sha}

   # Trigger deployment
   gh workflow run agent-server-migration.yml \
     --field migration_type=full \
     --field target_environment=production
   ```

## Best Practices

### Before Migration

1. **Always run dry-run first**
   - Validates secrets and configuration
   - Identifies issues before actual deployment

2. **Review migration files**
   - Ensure SQL syntax is correct
   - Verify RLS policies are included
   - Check for breaking changes

3. **Notify stakeholders**
   - Announce planned migration window
   - Set expectations for downtime (if any)

### During Migration

1. **Monitor workflow progress**
   - Watch GitHub Actions logs in real-time
   - Check for warnings or errors

2. **Don't interrupt**
   - Let migration complete fully
   - Concurrent group prevents parallel runs

3. **Be ready for manual intervention**
   - Have database credentials handy
   - Be prepared to check logs

### After Migration

1. **Complete verification checklist**
   - Test all critical paths
   - Verify data integrity

2. **Monitor for 24 hours**
   - Watch error logs
   - Monitor user reports
   - Check performance metrics

3. **Keep backup artifacts**
   - Don't delete for at least 30 days
   - Store migration reports

## Security Considerations

### Secret Management

- **Never commit secrets to repository**
- **Use GitHub Secrets** for all credentials
- **Rotate secrets** after migration
- **Use different secrets** for staging vs production

### Database Security

- **Enable RLS** on all tables
- **Verify policies** after migration
- **Test with non-admin user** to ensure policies work
- **Use strong passwords** for database

### CORS Configuration

- **Never use `*`** in production
- **Whitelist specific domains** only
- **Include both www and apex** domains
- **Test CORS** after Edge function deployment

## Monitoring & Observability

### Workflow Artifacts

All migration runs generate these artifacts:

| Artifact | Description | Retention |
|----------|-------------|-----------|
| `migration-manifest` | Migration metadata and configuration | 30 days |
| `migration-backup-{run}` | Full backup of current state | 90 days |
| `dist-migration` | Built frontend artifact | 7 days |
| `playwright-smoke-tests` | E2E test results | 7 days |
| `migration-report-{run}` | Comprehensive migration summary | 90 days |

### Key Metrics to Monitor

After migration, track:

- **Deployment URL response time** (should be < 2s)
- **Edge function latency** (OTP delivery < 5s)
- **Database query performance** (most queries < 100ms)
- **Error rate** (should be < 1%)
- **User authentication success rate** (> 95%)

## FAQ

### Q: Can I migrate without downtime?

**A:** Yes, with proper blue-green deployment:
1. Deploy to new environment (staging)
2. Test thoroughly
3. Update DNS to point to new environment
4. Old environment becomes fallback

### Q: What happens if migration fails halfway?

**A:**
- Workflow stops at failed stage
- Backup remains intact
- No partial deployments (atomic stages)
- GitHub issue created with details
- Auto-rollback triggers if enabled

### Q: Can I customize the workflow?

**A:** Yes, fork the workflow and modify:
- Add custom validation steps
- Integrate with monitoring tools
- Add Slack/Discord notifications
- Customize rollback logic

### Q: How long does a full migration take?

**A:** Typical timings:
- Pre-check: 2-3 minutes
- Backup: 1-2 minutes
- Database migration: 1-5 minutes (depends on size)
- Edge functions: 2-3 minutes
- Frontend deployment: 3-5 minutes
- Smoke tests: 2-3 minutes
- **Total: ~15-20 minutes**

### Q: Can I run migrations in parallel?

**A:** No, the concurrency group prevents parallel runs to avoid conflicts. Queue additional runs if needed.

### Q: What if I need to migrate large datasets?

**A:** For large data migrations:
1. Use database-only migration type
2. Consider incremental migrations
3. Run during low-traffic hours
4. Monitor database performance
5. Consider Supabase's migration tools

## Support & Resources

- **GitHub Issues:** Report migration problems
- **Workflow Logs:** Check detailed execution logs
- **Supabase Dashboard:** Monitor database and functions
- **Vercel Dashboard:** Check deployment status

## Related Documentation

- [Complete Project Workflow](../.github/workflows/complete-project-workflow.yml) - Full CI/CD pipeline
- [Backend Checklist](./BACKEND_CHECKLIST.md) - Backend setup guide
- [Edge Architecture](./EDGE_ARCHITECTURE.md) - Edge function design
- [Project Audit](./PROJECT_AUDIT_2026.md) - Current project status
