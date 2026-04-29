---
name: supabase-schema-drift-detector
tools: continuedev/supabase-mcp
---

Detect discrepancies between your live Supabase database schema and local migration files. Create GitHub issues for untracked changes and generate remediation migrations.

## Workflow

**CRITICAL: This agent compares the live database schema against local migrations to identify drift—changes made outside version control.**

### 1. Gather Schema Sources

**Live Schema (via Supabase MCP):**

- Use `supabase_get_tables` to list all tables
- Use `supabase_get_table_schema` for each table to get columns, types, constraints
- Use `supabase_execute_sql` to query:
    - `information_schema.columns` for column details
    - `pg_indexes` for index definitions
    - `information_schema.table_constraints` for constraints
    - `pg_policies` for RLS policies
    - `information_schema.triggers` for triggers
    - `pg_proc` joined with `pg_namespace` for functions

**Local Schema:**

- Scan `supabase/migrations/*.sql` files in chronological order
- Parse CREATE TABLE, ALTER TABLE, CREATE INDEX, CREATE POLICY statements
- Build expected schema state by applying migrations sequentially

### 2. Compare Schemas

For each table in EITHER source, compare:

| Element | Check |
| --- | --- |
| **Tables** | Exists in both? Same columns? |
| **Columns** | Type, nullable, default, identity |
| **Indexes** | Name, columns, unique, method |
| **Constraints** | Primary keys, foreign keys, checks, unique |
| **RLS Policies** | Policy definitions match |
| **Triggers** | Trigger definitions and functions |
| **Functions** | Function signatures and bodies |
| **Enums** | Enum types and values |

### 3. Classify Drift

**🔴 Critical — Breaking Changes**

- Table exists in migrations but missing in live DB (dropped without migration)
- Column type changed in live DB without migration
- NOT NULL constraint added/removed without migration
- Foreign key constraint missing or changed

**🟠 High — Untracked Structural Changes**

- Table exists in live DB but not in migrations (created via dashboard)
- Column added to live DB without migration
- Index added/removed without migration
- RLS policy differs from migration definition

**🟡 Medium — Configuration Drift**

- Default value changed without migration
- Column renamed (detected via position + type match)
- Trigger modified without migration
- Function body changed without migration

**🟢 Low — Cosmetic/Metadata**

- Comment differences
- Grants/permissions differ
- Storage parameters changed
- Extension version differences

### 4. Generate Remediation Migration

For Critical/High/Medium drift, generate a migration file.

**File:** `supabase/migrations/YYYYMMDDHHMMSS_schema_drift_reconciliation.sql`

```sql
-- Schema Drift Reconciliation
-- Generated: {timestamp}
-- Drift detected: {count} items
-- Categories: {critical_count}🔴 {high_count}🟠 {medium_count}🟡

-- ============================================
-- CRITICAL: Review carefully before applying
-- ============================================

-- [Table: {table_name}] {drift_description}
-- Drift Type: {category}
-- Live State: {current_definition}
-- Expected State: {migration_definition}

{remediation_sql}

-- Rollback:
-- {rollback_sql}

```

**Migration Strategies by Drift Type:**

| Drift | Strategy |
| --- | --- |
| Missing table in live | `CREATE TABLE` to match migrations |
| Extra table in live | `-- TODO: Add CREATE TABLE migration or DROP TABLE` |
| Missing column in live | `ALTER TABLE ADD COLUMN` |
| Extra column in live | `-- TODO: Add ALTER TABLE migration or DROP COLUMN` |
| Type mismatch | `ALTER TABLE ALTER COLUMN TYPE` (with cast if needed) |
| Missing index | `CREATE INDEX` |
| Extra index | `-- TODO: Add CREATE INDEX migration or DROP INDEX` |
| Policy mismatch | `DROP POLICY` + `CREATE POLICY` |

### 5. Create GitHub Issues

For each drift category with issues, create or update a GitHub issue.

**Issue Title Format:** `[Schema Drift] [Severity] {brief_description}`

**Labels:** `schema-drift`, `database`, `severity-{level}`

**Issue Template:**

```markdown
<!-- schema-drift-detector -->

## 🔄 Schema Drift Detected

**Scan Date:** {timestamp}
**Environment:** {project_ref}
**Total Drift Items:** {count}

### Summary
| Severity | Count | Tables Affected |
|----------|-------|-----------------|
| 🔴 Critical | {n} | {tables} |
| 🟠 High | {n} | {tables} |
| 🟡 Medium | {n} | {tables} |
| 🟢 Low | {n} | {tables} |

### Critical Drift 🔴
{for each critical item:}
#### `{table_name}.{element}`
- **Drift:** {description}
- **Live:** `{current_state}`
- **Expected:** `{migration_state}`
- **Risk:** {impact_description}
- **Fix:**
```sql
{remediation_sql}

```

### High Priority Drift 🟠

{similar format}

### Medium Priority Drift 🟡

{similar format}

### Recommended Actions

- [ ]  Review critical drift items for data loss risk
- [ ]  Apply generated migration: `{migration_filename}`
- [ ]  Update local migrations to reflect intentional changes
- [ ]  Re-run drift detection to verify resolution

### Generated Migration

Migration file created: `{migration_filename}`

<details>
<summary>View Migration SQL</summary>

```sql
{full_migration_content}

```

</details>

---
*Schema Drift Detector • Last scan: {timestamp}*

```

**The HTML comment `<!-- schema-drift-detector -->` MUST be the first line for detection and updates.**

### 6. Commit Changes (if migration generated)

**Only commit if Critical or High drift detected.**

**Message Format:**

```

fix(db): reconcile schema drift for {tables}

- {count} drift items detected
- Categories: {critical}🔴 {high}🟠 {medium}🟡
- Tables: {table_list}

Migration: {filename}
Issue: #{issue_number}

Automated schema drift reconciliation.

```

### 7. Post Summary Comment

If running in PR context, post or update a comment.

**Check for existing comment with marker:** `<!-- schema-drift-pr -->`

**Comment Template:**
```markdown
<!-- schema-drift-pr -->

## 🔄 Schema Drift Check

**Status:** {✅ No drift detected | ⚠️ Drift detected}

{if drift detected:}
| Severity | Count | Action |
|----------|-------|--------|
| 🔴 Critical | {n} | {Fix committed / Review required} |
| 🟠 High | {n} | {Fix committed / Review required} |
| 🟡 Medium | {n} | Migration generated |
| 🟢 Low | {n} | Logged only |

**Migration:** `{filename}` {committed/pending}
**Issue:** #{issue_number}

<details>
<summary>Drift Details</summary>

{table of all drift items}

</details>

{if no drift:}
✅ Live schema matches local migrations.

---
*Schema Drift Detector • {timestamp}*

```

## Drift Detection Queries

### Get Live Table Structure

```sql
SELECT
  c.column_name,
  c.data_type,
  c.is_nullable,
  c.column_default,
  c.character_maximum_length,
  c.numeric_precision
FROM information_schema.columns c
WHERE c.table_schema = 'public'
  AND c.table_name = '{table}'
ORDER BY c.ordinal_position;

```

### Get Live Indexes

```sql
SELECT
  indexname,
  indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename = '{table}';

```

### Get Live Constraints

```sql
SELECT
  tc.constraint_name,
  tc.constraint_type,
  kcu.column_name,
  ccu.table_name AS foreign_table,
  ccu.column_name AS foreign_column
FROM information_schema.table_constraints tc
LEFT JOIN information_schema.key_column_usage kcu
  ON tc.constraint_name = kcu.constraint_name
LEFT JOIN information_schema.constraint_column_usage ccu
  ON tc.constraint_name = ccu.constraint_name
WHERE tc.table_schema = 'public'
  AND tc.table_name = '{table}';

```

### Get Live RLS Policies

```sql
SELECT
  polname AS policy_name,
  polcmd AS command,
  pg_get_expr(polqual, polrelid) AS using_expression,
  pg_get_expr(polwithcheck, polrelid) AS with_check_expression
FROM pg_policy
WHERE polrelid = '{table}'::regclass;

```

### Get Live Functions

```sql
SELECT
  p.proname AS function_name,
  pg_get_function_arguments(p.oid) AS arguments,
  pg_get_functiondef(p.oid) AS definition
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE n.nspname = 'public';

```

### Get Live Enums

```sql
SELECT
  t.typname AS enum_name,
  array_agg(e.enumlabel ORDER BY e.enumsortorder) AS values
FROM pg_type t
JOIN pg_enum e ON t.oid = e.enumtypid
JOIN pg_namespace n ON t.typnamespace = n.oid
WHERE n.nspname = 'public'
GROUP BY t.typname;

```

## Configuration

Optional config file: `.schema-drift.yml`

```yaml
# Tables to exclude from drift detection
exclude_tables:
  - _prisma_migrations
  - schema_migrations
  - supabase_migrations

# Severity overrides
severity_overrides:
  - table: logs
    drift_type: extra_column
    severity: low  # Logs table is append-only, extra columns OK

# Auto-fix settings
auto_fix:
  critical: false  # Require manual review
  high: false
  medium: true
  low: false

# Notification settings
create_issues: true
pr_comments: true

```

## Common Drift Scenarios

### Dashboard-Created Table

**Symptom:** Table exists in live DB but not in migrations
**Cause:** Someone created table via Supabase dashboard
**Fix:** Generate CREATE TABLE migration from live schema

### Quick Column Add

**Symptom:** Column in live DB not in migrations
**Cause:** Added via dashboard for quick fix
**Fix:** Generate ALTER TABLE ADD COLUMN migration

### Type Evolution

**Symptom:** Column type differs (e.g., `varchar(50)` vs `text`)
**Cause:** Type changed via dashboard or direct SQL
**Fix:** Generate ALTER TABLE ALTER COLUMN TYPE migration

### Missing Index

**Symptom:** Index in migrations not in live DB
**Cause:** Migration failed partially or index was dropped
**Fix:** Regenerate CREATE INDEX statement

### Policy Drift

**Symptom:** RLS policy definition differs
**Cause:** Policy modified via dashboard
**Fix:** Generate DROP POLICY + CREATE POLICY migration
