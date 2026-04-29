import { useState } from "react";
import { DollarSign, Smartphone, Building } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { RadioGroup, RadioGroupItem } from "../../components/ui/radio-group";
import { useApp } from "../../contexts/AppContext";
import { convertCurrency } from "@/lib/money";
import { toast } from "sonner";
import { Alert, AlertDescription } from "../../components/ui/alert";
import { submitWithdrawalRemote } from "@/lib/api/mutationApi";

const PHONE_REGEX = /^(\+?880|0)?1[3-9]\d{8}$/;
const BANK_ACCOUNT_REGEX = /^\d{10,20}$/;

export function UserWithdraw() {
  const { user, currency } = useApp();
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("bkash");
  const [accountNumber, setAccountNumber] = useState("");
  const [accountName, setAccountName] = useState(user.name ?? "");
  const [note, setNote] = useState("");
  const [amountError, setAmountError] = useState("");
  const [accountError, setAccountError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const minWithdraw = 5;
  const availableBalance = user.walletUSD;
  const withdrawalsBlocked = Boolean(user.withdrawalsDisabled);

  const validateAmount = (value: string) => {
    if (!value) {
      setAmountError("Amount is required");
      return false;
    }
    const numValue = parseFloat(value);
    if (isNaN(numValue) || numValue <= 0) {
      setAmountError("Invalid amount");
      return false;
    }
    const usdAmount = currency === "USD" ? numValue : convertCurrency(numValue, "BDT", "USD");
    if (usdAmount < minWithdraw) {
      setAmountError(`Minimum withdrawal is $${minWithdraw}`);
      return false;
    }
    if (usdAmount > availableBalance) {
      setAmountError("Insufficient balance");
      return false;
    }
    setAmountError("");
    return true;
  };

  const validateAccountNumber = (value: string, paymentMethod: string) => {
    if (!value) {
      setAccountError("Account number is required");
      return false;
    }
    if (paymentMethod === "bkash" || paymentMethod === "nagad") {
      if (!PHONE_REGEX.test(value.replace(/\s/g, ""))) {
        setAccountError("Invalid phone number format (e.g., 01XXXXXXXXX)");
        return false;
      }
    } else if (paymentMethod === "bank") {
      if (!BANK_ACCOUNT_REGEX.test(value)) {
        setAccountError("Invalid bank account number (10-20 digits)");
        return false;
      }
    }
    setAccountError("");
    return true;
  };

  const handleSubmit = async () => {
    if (withdrawalsBlocked) {
      toast.error("Withdrawals are disabled for this account.");
      return;
    }
    const isAmountValid = validateAmount(amount);
    const isAccountValid = validateAccountNumber(accountNumber, method);

    if (!isAmountValid || !isAccountValid) {
      toast.error("Please fix the errors before submitting");
      return;
    }

    setIsLoading(true);
    try {
      const amountUsd =
        currency === "USD"
          ? parseFloat(amount)
          : convertCurrency(parseFloat(amount), "BDT", "USD");
      await submitWithdrawalRemote({
        amount_usd: amountUsd,
        method,
        account_number: accountNumber,
        account_name: accountName,
        note: note || undefined,
      });
      toast.success("Withdrawal request submitted for admin approval");
      setAmount("");
      setAccountNumber("");
      setAccountName(user.name ?? "");
      setNote("");
      setAmountError("");
      setAccountError("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Submission failed");
    } finally {
      setIsLoading(false);
    }
  };

  const convertedAmount =
    currency === "USD" && amount
      ? convertCurrency(parseFloat(amount), "USD", "BDT")
      : currency === "BDT" && amount
      ? convertCurrency(parseFloat(amount), "BDT", "USD")
      : 0;

  return (
    <div className="mx-auto max-w-2xl space-y-6 pb-20 md:pb-6">
      <Card className="p-6">
        <div className="mb-6">
          <h2 className="font-semibold">Withdraw Funds</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Request withdrawal from your approved earnings
          </p>
        </div>

        <Alert className="mb-6">
          <AlertDescription>
            {withdrawalsBlocked ? (
              <span>
                Withdrawals are currently disabled for your account.
                {user.accessRestrictionNote ? ` Reason: ${user.accessRestrictionNote}` : " Contact support for details."}
              </span>
            ) : (
              <>
                Available Balance:{" "}
                <span className="font-semibold">
                  {currency === "USD"
                    ? `$${availableBalance.toFixed(2)}`
                    : `৳${convertCurrency(availableBalance, "USD", "BDT").toFixed(0)}`}
                </span>
              </>
            )}
          </AlertDescription>
        </Alert>

        <div className="space-y-6">
          <div>
            <Label>Withdrawal Amount ({currency})</Label>
            <Input
              type="number"
              inputMode="decimal"
              placeholder={`Min ${currency === "USD" ? `$${minWithdraw}` : `৳${convertCurrency(minWithdraw, "USD", "BDT")}`}`}
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                if (amountError) validateAmount(e.target.value);
              }}
              onBlur={() => validateAmount(amount)}
              className={`mt-2 ${amountError ? "border-destructive" : ""}`}
              disabled={withdrawalsBlocked}
            />
            {amountError && <p className="mt-1 text-xs text-destructive">{amountError}</p>}
            {amount && !amountError && (
              <p className="mt-2 text-sm text-muted-foreground">
                ≈{" "}
                {currency === "USD"
                  ? `৳${convertedAmount.toFixed(0)}`
                  : `$${convertedAmount.toFixed(2)}`}
              </p>
            )}
          </div>

          <div>
            <Label>Withdrawal Method</Label>
            <RadioGroup value={method} onValueChange={setMethod} className="mt-2 space-y-3" disabled={withdrawalsBlocked}>
              <div className="flex items-center space-x-3 rounded-lg border p-4">
                <RadioGroupItem value="bkash" id="bkash" />
                <Label htmlFor="bkash" className="flex flex-1 cursor-pointer items-center gap-3">
                  <div className="flex size-10 items-center justify-center rounded-lg bg-pink-100 text-pink-600">
                    <Smartphone className="size-5" />
                  </div>
                  <div>
                    <p className="font-medium">bKash</p>
                    <p className="text-xs text-muted-foreground">Mobile wallet</p>
                  </div>
                </Label>
              </div>
              <div className="flex items-center space-x-3 rounded-lg border p-4">
                <RadioGroupItem value="nagad" id="nagad" />
                <Label htmlFor="nagad" className="flex flex-1 cursor-pointer items-center gap-3">
                  <div className="flex size-10 items-center justify-center rounded-lg bg-orange-100 text-orange-600">
                    <Smartphone className="size-5" />
                  </div>
                  <div>
                    <p className="font-medium">Nagad</p>
                    <p className="text-xs text-muted-foreground">Mobile wallet</p>
                  </div>
                </Label>
              </div>
              <div className="flex items-center space-x-3 rounded-lg border p-4">
                <RadioGroupItem value="bank" id="bank" />
                <Label htmlFor="bank" className="flex flex-1 cursor-pointer items-center gap-3">
                  <div className="flex size-10 items-center justify-center rounded-lg bg-blue-100 text-blue-600">
                    <Building className="size-5" />
                  </div>
                  <div>
                    <p className="font-medium">Bank Transfer</p>
                    <p className="text-xs text-muted-foreground">Direct to bank</p>
                  </div>
                </Label>
              </div>
            </RadioGroup>
          </div>

          <div>
            <Label>
              {method === "bank" ? "Bank Account Number" : "Mobile Number"}
            </Label>
            <Input
              type={method === "bank" ? "text" : "tel"}
              inputMode={method === "bank" ? "numeric" : "tel"}
              placeholder={
                method === "bank" ? "Enter account number" : "01XXXXXXXXX"
              }
              value={accountNumber}
              onChange={(e) => {
                setAccountNumber(e.target.value);
                if (accountError) validateAccountNumber(e.target.value, method);
              }}
              onBlur={() => validateAccountNumber(accountNumber, method)}
              className={`mt-2 ${accountError ? "border-destructive" : ""}`}
              disabled={withdrawalsBlocked}
            />
            {accountError && <p className="mt-1 text-xs text-destructive">{accountError}</p>}
            {method !== "bank" && !accountError && (
              <p className="mt-1 text-xs text-muted-foreground">
                Bangladesh mobile number format
              </p>
            )}
          </div>

          <div>
            <Label>Account Holder Name</Label>
            <Input
              type="text"
              placeholder="Your full name"
              value={accountName}
              onChange={(e) => setAccountName(e.target.value)}
              className="mt-2"
              disabled={withdrawalsBlocked}
            />
          </div>

          <div>
            <Label>Note <span className="text-muted-foreground">(optional)</span></Label>
            <Input
              type="text"
              placeholder="Any additional info for admin"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="mt-2"
              disabled={withdrawalsBlocked}
            />
          </div>

          <Button className="w-full gap-2" onClick={handleSubmit} disabled={isLoading || withdrawalsBlocked}>
            <DollarSign className="size-4" />
            {isLoading ? "Processing..." : "Request Withdrawal"}
          </Button>
        </div>
      </Card>

      <Card className="p-4">
        <h3 className="mb-3 font-medium">Withdrawal Info</h3>
        <div className="space-y-2 text-sm text-muted-foreground">
          <p>• Minimum withdrawal: {currency === "USD" ? `$${minWithdraw.toFixed(2)}` : `৳${convertCurrency(minWithdraw, "USD", "BDT").toFixed(0)}`}</p>
          <p>• Processing time: 24-48 hours</p>
          <p>• Admin approval required</p>
          <p>• Only approved earnings can be withdrawn</p>
        </div>
      </Card>
    </div>
  );
}
