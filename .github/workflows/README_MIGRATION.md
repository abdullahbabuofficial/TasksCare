# Agent Server Migration Workflow

Quick reference for the TasksCare server migration workflow.

## Quick Start

### Run a Full Migration

```bash
gh workflow run agent-server-migration.yml \
  --field migration_type=full \
  --field target_environment=staging \
  --field skip_backup=false \
  --field auto_rollback=true \
  --field migration_notes="Initial staging environment setup"
```

### Run a Dry Run (Validation Only)

```bash
gh workflow run agent-server-migration.yml \
  --field migration_type=dry-run \
  --field target_environment=staging
```

## Migration Types

| Type | What It Does |
|------|--------------|
| `full` | Complete migration: database + Edge functions + frontend |
| `database-only` | Apply database migrations only |
| `frontend-only` | Deploy frontend application only |
| `edge-only` | Deploy Supabase Edge functions only |
| `dry-run` | Validate configuration without deploying |

## Required Secrets

Configure these in GitHub Settings → Secrets and variables → Actions:

### Target Environment
- `TARGET_SUPABASE_URL`
- `TARGET_SUPABASE_ANON_KEY`
- `TARGET_SUPABASE_PROJECT_REF`
- `TARGET_SUPABASE_ACCESS_TOKEN`
- `TARGET_SUPABASE_DB_PASSWORD`
- `TARGET_VERCEL_TOKEN`
- `TARGET_VERCEL_ORG_ID`
- `TARGET_VERCEL_PROJECT_ID`
- `VITE_PUBLIC_SITE_URL`
- `RESEND_API_KEY`

### Optional (for backup)
- `SOURCE_SUPABASE_URL`
- `SOURCE_SUPABASE_ANON_KEY`
- `SOURCE_SUPABASE_PROJECT_REF`
- `SOURCE_SUPABASE_ACCESS_TOKEN`

## Workflow Stages

1. ✅ Pre-migration validation
2. 💾 Backup current state
3. 🗄️ Database preparation
4. 📦 Build artifacts
5. 🔄 Database migration
6. ⚡ Deploy Edge functions
7. 🌐 Deploy frontend
8. 🎭 Smoke tests
9. ✅ Post-migration verification
10. 📊 Migration report

## Common Commands

### Database Migration Only
```bash
gh workflow run agent-server-migration.yml \
  --field migration_type=database-only \
  --field target_environment=production \
  --field migration_notes="Schema update v2.0"
```

### Frontend Hotfix
```bash
gh workflow run agent-server-migration.yml \
  --field migration_type=frontend-only \
  --field target_environment=production \
  --field skip_backup=true \
  --field migration_notes="Fix critical UI bug"
```

### Edge Function Update
```bash
gh workflow run agent-server-migration.yml \
  --field migration_type=edge-only \
  --field target_environment=production \
  --field migration_notes="Update OTP email template"
```

## Troubleshooting

### Check Workflow Status
```bash
gh run list --workflow=agent-server-migration.yml --limit=5
```

### View Logs
```bash
gh run view <run-id> --log
```

### Download Artifacts
```bash
gh run download <run-id>
```

## Documentation

See [docs/AGENT_SERVER_MIGRATION_GUIDE.md](../docs/AGENT_SERVER_MIGRATION_GUIDE.md) for:
- Detailed setup instructions
- Troubleshooting guide
- Best practices
- Security considerations
- Post-migration verification checklist

## Support

- **GitHub Issues:** Report problems
- **Workflow Logs:** Check execution details
- **Migration Reports:** Download from workflow artifacts
