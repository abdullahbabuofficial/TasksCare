import { useEffect, useState } from "react";
import { Globe, DollarSign, RefreshCw, Save, TrendingUp } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Switch } from "../../components/ui/switch";
import { PageContainer } from "../../components/ui/page-container";
import { PageHeader } from "../../components/ui/page-header";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { toast } from "sonner";
import { loadPlatformSettingsMap, savePlatformSettingsMap } from "@/lib/api/mutationApi";
import { fetchCurrencyRateHistoryRemote, type CurrencyRatePoint } from "@/lib/api/remoteData";
import { setUsdToBdtRate } from "@/lib/money";

function formatRelativeTime(iso: string): string {
  const then = new Date(iso).getTime();
  if (!Number.isFinite(then)) return "—";
  const diffMs = Date.now() - then;
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} minute${mins === 1 ? "" : "s"} ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

function formatDayLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

const DEFAULT_CURRENCY_SETTINGS = {
  displayCurrency: "BDT",
  exchangeRate: "120.00",
  updateFrequency: "6",
  autoUpdateRate: "false",
  supportedCurrencies: "USD,BDT",
};

export function AdminCurrency() {
  // ✅ FIX: Controlled inputs for currency settings
  const [baseCurrency] = useState("USD"); // Locked, cannot change
  const [displayCurrency, setDisplayCurrency] = useState("BDT");
  const [exchangeRate, setExchangeRate] = useState("120.00");
  const [updateFrequency, setUpdateFrequency] = useState("6");
  const [autoUpdateRate, setAutoUpdateRate] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [history, setHistory] = useState<CurrencyRatePoint[]>([]);

  // Only USD and BDT are real: the conversion layer (src/lib/money.ts) supports
  // exactly this pair. EUR/GBP toggles were removed rather than shown as inert
  // controls that convert nothing.
  const [supportedCurrencies, setSupportedCurrencies] = useState([
    { code: "USD", name: "US Dollar", symbol: "$", enabled: true, locked: true },
    { code: "BDT", name: "Bangladeshi Taka", symbol: "৳", enabled: true, locked: true },
  ]);

  useEffect(() => {
    loadPlatformSettingsMap(Object.keys(DEFAULT_CURRENCY_SETTINGS))
      .then((settings) => {
        if (settings.displayCurrency) setDisplayCurrency(settings.displayCurrency);
        if (settings.exchangeRate) setExchangeRate(settings.exchangeRate);
        if (settings.updateFrequency) setUpdateFrequency(settings.updateFrequency);
        if (settings.autoUpdateRate) setAutoUpdateRate(settings.autoUpdateRate === "true");
        if (settings.supportedCurrencies) {
          const enabled = new Set(settings.supportedCurrencies.split(",").map((code) => code.trim()).filter(Boolean));
          setSupportedCurrencies((prev) => prev.map((currency) => ({
            ...currency,
            enabled: currency.locked || enabled.has(currency.code),
          })));
        }
      })
      .catch(() => {});
    fetchCurrencyRateHistoryRemote(30).then(setHistory).catch(() => {});
  }, []);

  const handleSave = async () => {
    const rate = parseFloat(exchangeRate);
    if (!Number.isFinite(rate) || rate <= 0) {
      toast.error("Enter a valid exchange rate greater than 0.");
      return;
    }
    setIsSaving(true);
    try {
      await savePlatformSettingsMap({
        displayCurrency,
        exchangeRate,
        updateFrequency,
        autoUpdateRate: String(autoUpdateRate),
        supportedCurrencies: supportedCurrencies.filter((currency) => currency.enabled).map((currency) => currency.code).join(","),
      });
      // Apply the new rate to the live in-memory rate so BDT figures across the
      // app update immediately instead of only after a full reload.
      setUsdToBdtRate(rate);
      // The save wrote exchangeRate, which the DB trigger records into
      // currency_rate_history. Reload so the chart/change/last-updated reflect it.
      fetchCurrencyRateHistoryRemote(30).then(setHistory).catch(() => {});
      toast.success("Currency settings saved successfully");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save currency settings");
    } finally {
      setIsSaving(false);
    }
  };

  const handleReset = () => {
    setDisplayCurrency(DEFAULT_CURRENCY_SETTINGS.displayCurrency);
    setExchangeRate(DEFAULT_CURRENCY_SETTINGS.exchangeRate);
    setUpdateFrequency(DEFAULT_CURRENCY_SETTINGS.updateFrequency);
    setAutoUpdateRate(false);
    setSupportedCurrencies((prev) => prev.map((currency) => ({
      ...currency,
      enabled: currency.locked || ["USD", "BDT"].includes(currency.code),
    })));
    toast.success("Currency settings reset to default values");
  };

  // Real rate history (oldest → newest) for the chart.
  const chronological = [...history].reverse();
  const rateHistory = chronological.map((point) => ({
    date: formatDayLabel(point.createdAt),
    rate: point.rate,
  }));

  // Real 24h change: latest recorded rate vs the last point older than 24h ago
  // (falls back to the earliest point we have if none is older than 24h).
  const latestPoint = history[0] ?? null;
  const cutoff = Date.now() - 24 * 60 * 60 * 1000;
  const prior =
    history.find((p) => new Date(p.createdAt).getTime() <= cutoff) ??
    history[history.length - 1] ??
    null;
  const change24h =
    latestPoint && prior && prior !== latestPoint ? latestPoint.rate - prior.rate : 0;
  const changePct =
    prior && prior.rate > 0 && prior !== latestPoint ? (change24h / prior.rate) * 100 : 0;
  const hasChange = latestPoint != null && prior != null && prior !== latestPoint;
  const lastUpdated = latestPoint ? formatRelativeTime(latestPoint.createdAt) : "No changes yet";

  const rateDomain = (() => {
    if (rateHistory.length === 0) return [0, 1] as [number, number];
    const rates = rateHistory.map((p) => p.rate);
    const min = Math.min(...rates);
    const max = Math.max(...rates);
    const pad = Math.max((max - min) * 0.1, 1);
    return [Math.floor(min - pad), Math.ceil(max + pad)] as [number, number];
  })();

  return (
    <PageContainer variant="feed">
      <PageHeader
        eyebrow="Admin"
        title="Currency"
        description="Manage the USD↔BDT exchange rate and platform-wide currency display preferences."
      />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        <Card className="p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Current Rate</p>
              <p className="mt-2 text-2xl font-semibold tabular-nums">{exchangeRate}</p>
              <p className="text-xs text-muted-foreground">USD to BDT</p>
            </div>
            <Globe className="size-7 shrink-0 text-primary sm:size-8" />
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">24h Change</p>
              <p
                className={`mt-2 text-2xl font-semibold tabular-nums ${
                  !hasChange ? "" : change24h >= 0 ? "text-success" : "text-destructive"
                }`}
              >
                {hasChange ? `${change24h >= 0 ? "+" : ""}${change24h.toFixed(2)}` : "—"}
              </p>
              <p className="text-xs text-muted-foreground">
                {hasChange ? `${changePct >= 0 ? "+" : ""}${changePct.toFixed(2)}%` : "No prior data"}
              </p>
            </div>
            <TrendingUp className={`size-7 shrink-0 sm:size-8 ${change24h >= 0 ? "text-success" : "text-destructive"}`} />
          </div>
        </Card>
        <Card className="col-span-2 p-4 sm:col-span-1">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Last Updated</p>
              <p className="mt-2 text-sm font-semibold">{lastUpdated}</p>
              <p className="text-xs text-muted-foreground">Manual update</p>
            </div>
            <RefreshCw className="size-7 shrink-0 text-info sm:size-8" />
          </div>
        </Card>
      </div>

      <Card className="p-4 sm:p-6">
        <div className="mb-6">
          <h3 className="font-medium">Exchange Rate Configuration</h3>
          <p className="text-sm text-muted-foreground">
            Configure currency conversion settings
          </p>
        </div>

        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="baseCurrency">Base Currency</Label>
              <div className="relative mt-2">
                <DollarSign className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="baseCurrency"
                  value={baseCurrency}
                  disabled
                  className="pl-10"
                />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Cannot be changed (system default)
              </p>
            </div>

            <div>
              <Label htmlFor="displayCurrency">Display Currency</Label>
              <div className="relative mt-2">
                <Globe className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="displayCurrency"
                  value={displayCurrency}
                  onChange={(e) => setDisplayCurrency(e.target.value)}
                  className="pl-10"
                />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Secondary currency for display
              </p>
            </div>
          </div>

          <div>
            <Label htmlFor="exchangeRate">Manual Exchange Rate (USD to BDT)</Label>
            <div className="mt-2">
              <Input
                id="exchangeRate"
                type="number"
                inputMode="decimal"
                step="0.01"
                value={exchangeRate}
                onChange={(e) => setExchangeRate(e.target.value)}
                className="text-base lg:text-sm"
              />
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              The USD→BDT rate is managed manually here and applied across the app immediately on save.
            </p>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-lg border border-dashed p-3.5 opacity-70 sm:p-4">
            <div className="min-w-0">
              <p className="font-medium">Automatic rate updates</p>
              <p className="text-sm text-muted-foreground">
                Live FX-provider integration is not connected. The rate stays as set above until changed manually.
              </p>
            </div>
            <Switch checked={false} disabled aria-label="Automatic rate updates (unavailable)" />
          </div>
        </div>
      </Card>

      <Card className="p-4 sm:p-6">
        <div className="mb-4">
          <h3 className="font-medium">Rate History</h3>
          <p className="text-sm text-muted-foreground">
            Recorded automatically each time the exchange rate is changed.
          </p>
        </div>

        {rateHistory.length === 0 ? (
          <div className="flex h-[200px] items-center justify-center rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
            No rate changes recorded yet. Save a new exchange rate to start tracking history.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={rateHistory}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="date" stroke="var(--muted-foreground)" fontSize={11} />
              <YAxis width={40} domain={rateDomain} stroke="var(--muted-foreground)" fontSize={11} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "var(--card)",
                  border: "1px solid var(--border)",
                  borderRadius: "8px",
                }}
              />
              <Line type="monotone" dataKey="rate" stroke="var(--primary)" strokeWidth={2} dot />
            </LineChart>
          </ResponsiveContainer>
        )}
      </Card>

      <Card className="p-4 sm:p-6">
        <div className="mb-4">
          <h3 className="font-medium">Supported Currencies</h3>
        </div>

        <div className="space-y-3">
          {supportedCurrencies.map((currency, idx) => (
            <div key={idx} className="flex items-center justify-between rounded-lg border p-3">
              <div className="flex items-center gap-3">
                <div className="flex size-10 items-center justify-center rounded-lg bg-primary/10 font-semibold text-primary">
                  {currency.symbol}
                </div>
                <div>
                  <p className="font-medium">{currency.name}</p>
                  <p className="text-xs text-muted-foreground">{currency.code}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {currency.locked && <span className="text-xs text-muted-foreground">required</span>}
                <Switch
                  checked={currency.enabled}
                  disabled={currency.locked}
                  onCheckedChange={(checked) => {
                    setSupportedCurrencies(prev =>
                      prev.map((c, i) => i === idx ? { ...c, enabled: checked } : c)
                    );
                    toast.success(`${currency.name} ${checked ? "enabled" : "disabled"}`);
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </Card>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:gap-3">
        <Button variant="outline" className="w-full sm:w-auto sm:flex-1" onClick={handleReset}>
          Reset to Default
        </Button>
        <Button className="w-full gap-2 sm:w-auto sm:flex-1" onClick={handleSave} disabled={isSaving}>
          <Save className="size-4" />
          {isSaving ? "Saving..." : "Save Settings"}
        </Button>
      </div>
    </PageContainer>
  );
}
