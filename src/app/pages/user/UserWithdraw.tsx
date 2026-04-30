import { useState } from "react";
import { DollarSign, Smartphone, Building, Wallet, Info, Clock, ShieldCheck, CheckCircle } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { RadioGroup, RadioGroupItem } from "../../components/ui/radio-group";
import { PageContainer } from "../../components/ui/page-container";
import { useApp } from "../../contexts/AppContext";
import { convertCurrency } from "@/lib/money";
import { toast } from "sonner";
import { Alert, AlertDescription } from "../../components/ui/alert";
import { submitWithdrawalRemote } from "@/lib/api/safeFinancialApi";
import { cn } from "@/lib/utils";

// rest of file unchanged
