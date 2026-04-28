/** Shared level-progression constants and helpers. */

const TIERS = [
  { level: 1, minTasks: 0, maxTasks: 10, label: "Newcomer", color: "bg-muted text-muted-foreground", bonus: "+0%" },
  { level: 2, minTasks: 11, maxTasks: 20, label: "Starter", color: "bg-info/10 text-info", bonus: "+2%" },
  { level: 3, minTasks: 21, maxTasks: 35, label: "Earner", color: "bg-secondary/10 text-secondary", bonus: "+5%" },
  { level: 4, minTasks: 36, maxTasks: 60, label: "Pro Earner", color: "bg-primary/10 text-primary", bonus: "+8%" },
  { level: 5, minTasks: 61, maxTasks: 100, label: "Elite", color: "bg-warning/10 text-warning", bonus: "+12%" },
  { level: 6, minTasks: 101, maxTasks: 999, label: "Champion", color: "bg-accent/10 text-accent-foreground", bonus: "+15%" },
];

const TIERS_REVERSED = [...TIERS].reverse();

/** All level tiers in ascending order. */
export function getLevelTiers() {
  return TIERS;
}

export function getLevelData(completedTasks: number) {
  const current = TIERS_REVERSED.find((t) => completedTasks >= t.minTasks) ?? TIERS[0];
  const currentIdx = TIERS.indexOf(current);
  const next = currentIdx < TIERS.length - 1 ? TIERS[currentIdx + 1] : null;
  const progress = next
    ? Math.min(100, Math.round(((completedTasks - current.minTasks) / (current.maxTasks - current.minTasks + 1)) * 100))
    : 100;
  const tasksNeeded = next ? Math.max(0, next.minTasks - completedTasks) : 0;
  return { current, next, progress, tasksNeeded };
}
