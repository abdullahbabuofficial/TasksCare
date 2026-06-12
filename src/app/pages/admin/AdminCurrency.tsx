import { useEffect, useState } from "react";
import { Globe, DollarSign, RefreshCw, Save, TrendingUp } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Switch } from "../../components/ui/switch";
import { PageHeader } from "../../components/ui/page-header";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { toast } from "sonner";
import { loadPlatformSettingsMap, savePlatformSettingsMap } from "@/lib/api/mutationApi";
import { setUsdToBdtRate } from "@/lib/money";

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

  const [supportedCurrencies, setSupportedCurrencies] = useState([
    { code: "USD", name: "US Dollar", symbol: "$", enabled: true, locked: true },
    { code: "BDT", name: "Bangladeshi Taka", symbol: "৳", enabled: true, locked: true },
    { code: "EUR", name: "Euro", symbol: "€", enabled: false, locked: false },
    { code: "GBP", name: "British Pound", symbol: "£", enabled: false, locked: false },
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

  const rateHistory = [
    { date: "Apr 20", rate: 118 },
    { date: "Apr 21", rate: 119 },
    { date: "Apr 22", rate: 120 },
    { date: "Apr 23", rate: 119.5 },
    { date: "Apr 24", rate: 120 },
    { date: "Apr 25", rate: 121 },
    { date: "Apr 26", rate: 120 },
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-20 md:pb-6">
      <PageHeader
        eyebrow="Admin"
        title="Currency"
        description="Manage the USD↔BDT exchange rate and platform-wide currency display preferences."
      />
      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Current Rate</p>
              <p className="mt-2 text-2xl font-semibold">{exchangeRate}</p>
              <p className="text-xs text-muted-foreground">USD to BDT</p>
            </div>
            <Globe className="size-8 text-primary" />
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">24h Change</p>
              <p className="mt-2 text-2xl font-semibold text-success">+0.50</p>
              <p className="text-xs text-muted-foreground">+0.42%</p>
            </div>
            <TrendingUp className="size-8 text-success" />
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Last Updated</p>
              <p className="mt-2 text-sm font-semibold">2 hours ago</p>
              <p className="text-xs text-muted-foreground">Manual update</p>
            </div>
            <RefreshCw className="size-8 text-info" />
          </div>
        </Card>
      </div>

      <Card className="p-6">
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
                step="0.01"
                value={exchangeRate}
                onChange={(e) => setExchangeRate(e.target.value)}
              />
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Set the rate manually. Real-time FX integration is tracked separately (Stream D/E).
            </p>
          </div>

          <div className="flex items-center justify-between rounded-lg border p-4">
            <div>
              <p className="font-medium">Auto Update Rate</p>
              <p className="text-sm text-muted-foreground">
                Automatically fetch latest rates from API
              </p>
            </div>
            <Switch checked={autoUpdateRate} onCheckedChange={setAutoUpdateRate} />
          </div>

          <div className="flex items-center justify-between rounded-lg border p-4">
            <div>
              <p className="font-medium">Update Frequency</p>
              <p className="text-sm text-muted-foreground">How often to update rates</p>
            </div>
            <Input
              type="number"
              value={updateFrequency}
              onChange={(e) => setUpdateFrequency(e.target.value)}
              className="w-20"
            />
            <span className="text-sm text-muted-foreground">hours</span>
          </div>
        </div>
      </Card>

      <Card className="p-6">
        <div className="mb-4">
          <h3 className="font-medium">Rate History (Last 7 Days)</h3>
        </div>

        <ResponsiveContainer width="100%" height={200}>
          <LineChart data={rateHistory}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
            <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" fontSize={12} />
            <YAxis domain={[115, 125]} stroke="hsl(var(--muted-foreground))" fontSize={12} />
            <Tooltip
              contentStyle={{
                backgroundColor: "hsl(var(--card))",
                border: "1px solid hsl(var(--border))",
                borderRadius: "8px",
              }}
            />
            <Line type="monotone" dataKey="rate" stroke="hsl(var(--primary))" strokeWidth={2} />
          </LineChart>
        </ResponsiveContainer>
      </Card>

      <Card className="p-6">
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

      <div className="flex gap-3">
        <Button variant="outline" className="flex-1" onClick={handleReset}>
          Reset to Default
        </Button>
        <Button className="flex-1 gap-2" onClick={handleSave} disabled={isSaving}>
          <Save className="size-4" />
          {isSaving ? "Saving..." : "Save Settings"}
        </Button>
      </div>
    </div>
  );
}
