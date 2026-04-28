import { useState } from "react";
import {
  HelpCircle, MessageCircle, Mail, Phone, ChevronDown, ChevronUp,
  BookOpen, Zap, DollarSign, Users, Shield, ArrowRight,
} from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../../components/ui/tabs";
import { Badge } from "../../components/ui/badge";
import { toast } from "sonner";

const faqs = [
  {
    category: "Getting Started",
    icon: Zap,
    color: "text-primary bg-primary/10",
    items: [
      {
        q: "How do I start earning on TasksCare?",
        a: "Simply browse available tasks, click on a task you'd like to complete, read the requirements carefully, complete the task, upload your proof screenshot, and submit. Once approved by the agent, earnings are credited to your wallet.",
      },
      {
        q: "What is KYC verification and why do I need it?",
        a: "KYC (Know Your Customer) is an identity verification process. You need to complete KYC before you can withdraw funds. It typically takes 24-48 hours for approval.",
      },
      {
        q: "How long does it take to get approved after registration?",
        a: "Account registration is instant. KYC verification takes 1-2 business days. Once KYC is approved, you can withdraw your earnings.",
      },
      {
        q: "Is TasksCare free to join?",
        a: "Yes! Creating a user account is completely free. You can start completing tasks and earning immediately after registration and KYC approval.",
      },
    ],
  },
  {
    category: "Earnings & Payments",
    icon: DollarSign,
    color: "text-success bg-success/10",
    items: [
      {
        q: "When will my earnings be credited?",
        a: "Earnings are credited to your pending balance immediately after task submission. They move to your available balance once approved by the agent (usually within 24 hours).",
      },
      {
        q: "What is the minimum withdrawal amount?",
        a: "The minimum withdrawal amount is $5.00 USD (or ৳600 BDT). There is no maximum withdrawal limit.",
      },
      {
        q: "How long does withdrawal processing take?",
        a: "Withdrawal requests are reviewed by admin within 24 hours. After approval, payment is sent to your bKash/Nagad/Bank account within 1-3 business days.",
      },
      {
        q: "What payment methods are supported?",
        a: "We currently support bKash, Nagad, and Bank Transfer (local Bangladesh banks). We do not support international transfers yet.",
      },
      {
        q: "Why was my task submission rejected?",
        a: "Submissions can be rejected if: the proof screenshot is unclear, the required steps weren't completed, the proof doesn't match the task requirements, or the submission appears fraudulent.",
      },
    ],
  },
  {
    category: "Referral Program",
    icon: Users,
    color: "text-accent-foreground bg-accent/10",
    items: [
      {
        q: "How does the referral commission work?",
        a: "You earn commission on all earnings from your referred users: Level 1 (Direct): 20% of their task earnings, Level 2: 5% of earnings from your referrals' referrals, Level 3: 2% from the next level down.",
      },
      {
        q: "How do I get my referral link?",
        a: "Go to the Referral page from the bottom navigation. Your unique referral link is displayed there. You can copy it or share the QR code.",
      },
      {
        q: "Is there a limit to how many people I can refer?",
        a: "There is no limit! The more people you refer, the more you earn. Build your network and maximize your passive income.",
      },
      {
        q: "When are referral commissions paid?",
        a: "Referral commissions are automatically credited to your wallet when your referred users earn approved task rewards.",
      },
    ],
  },
  {
    category: "Account & Security",
    icon: Shield,
    color: "text-secondary bg-secondary/10",
    items: [
      {
        q: "How do I change my password?",
        a: "Go to Profile → Security → Change Password. You'll need to enter your current password before setting a new one.",
      },
      {
        q: "What happens if my account is suspended?",
        a: "Suspended accounts cannot complete tasks or withdraw funds. Contact support at support@taskscare.com with your account details to appeal the suspension.",
      },
      {
        q: "How is fraud detected?",
        a: "Our system monitors for multiple accounts from the same device/IP, abnormally fast task completion, and suspicious submission patterns. Any fraud results in immediate account suspension.",
      },
      {
        q: "Can I have multiple accounts?",
        a: "No. Multiple accounts are strictly prohibited and will result in permanent bans for all associated accounts. One person = one account.",
      },
    ],
  },
];

function FAQItem({ q, a }: { q: string; a: string }) {
  const [open, setOpen] = useState(false);
  return (
    <button
      className="w-full text-left"
      onClick={() => setOpen(!open)}
    >
      <div className="rounded-lg border p-4 transition-colors hover:bg-muted/50">
        <div className="flex items-start justify-between gap-3">
          <p className="text-sm font-medium flex-1">{q}</p>
          {open ? (
            <ChevronUp className="size-4 shrink-0 text-muted-foreground mt-0.5" />
          ) : (
            <ChevronDown className="size-4 shrink-0 text-muted-foreground mt-0.5" />
          )}
        </div>
        {open && (
          <p className="mt-3 text-sm text-muted-foreground leading-relaxed border-t pt-3">
            {a}
          </p>
        )}
      </div>
    </button>
  );
}

export function UserHelp() {
  const [searchQuery, setSearchQuery] = useState("");

  const allFAQs = faqs.flatMap((cat) =>
    cat.items.map((item) => ({ ...item, category: cat.category }))
  );

  const filteredFAQs = searchQuery
    ? allFAQs.filter(
        (faq) =>
          faq.q.toLowerCase().includes(searchQuery.toLowerCase()) ||
          faq.a.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : null;

  const handleContactSupport = () => {
    toast.success("Support request sent! We'll respond within 24 hours.");
  };

  return (
    <div className="space-y-6 pb-20 md:pb-6">
      {/* Header */}
      <Card className="overflow-hidden">
        <div className="bg-gradient-to-br from-primary to-primary-dark p-6 text-primary-foreground">
          <div className="flex items-center gap-3">
            <div className="flex size-14 items-center justify-center rounded-2xl bg-white/20 backdrop-blur">
              <HelpCircle className="size-8" />
            </div>
            <div>
              <h2 className="font-semibold">Help & Support</h2>
              <p className="mt-0.5 text-sm opacity-90">Find answers or contact us</p>
            </div>
          </div>
        </div>
      </Card>

      {/* Search */}
      <div className="relative">
        <HelpCircle className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Search FAQs..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="pl-9"
        />
      </div>

      {/* Search Results */}
      {searchQuery && filteredFAQs && (
        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-medium">Search Results</h3>
            <Badge variant="outline">{filteredFAQs.length} found</Badge>
          </div>
          {filteredFAQs.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No FAQs match your search. Try different keywords or contact support.
            </p>
          ) : (
            <div className="space-y-2">
              {filteredFAQs.map((faq, i) => (
                <FAQItem key={`faq-${i}-${faq.q.substring(0, 30)}`} q={faq.q} a={faq.a} />
              ))}
            </div>
          )}
        </Card>
      )}

      {/* FAQ Tabs */}
      {!searchQuery && (
        <Tabs defaultValue="getting-started">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="getting-started">
              <BookOpen className="mr-1 size-4" />
              Basics
            </TabsTrigger>
            <TabsTrigger value="earnings">
              <DollarSign className="mr-1 size-4" />
              Earnings
            </TabsTrigger>
          </TabsList>

          <TabsContent value="getting-started" className="mt-4 space-y-6">
            {faqs.slice(0, 2).map((cat) => {
              const Icon = cat.icon;
              return (
                <Card key={cat.category} className="p-4">
                  <div className="mb-3 flex items-center gap-2">
                    <div className={`rounded-lg p-1.5 ${cat.color}`}>
                      <Icon className="size-4" />
                    </div>
                    <h3 className="font-medium">{cat.category}</h3>
                  </div>
                  <div className="space-y-2">
                    {cat.items.map((item, i) => (
                      <FAQItem key={`item-${i}-${item.q.substring(0, 30)}`} q={item.q} a={item.a} />
                    ))}
                  </div>
                </Card>
              );
            })}
          </TabsContent>

          <TabsContent value="earnings" className="mt-4 space-y-6">
            {faqs.slice(2).map((cat) => {
              const Icon = cat.icon;
              return (
                <Card key={cat.category} className="p-4">
                  <div className="mb-3 flex items-center gap-2">
                    <div className={`rounded-lg p-1.5 ${cat.color}`}>
                      <Icon className="size-4" />
                    </div>
                    <h3 className="font-medium">{cat.category}</h3>
                  </div>
                  <div className="space-y-2">
                    {cat.items.map((item, i) => (
                      <FAQItem key={`earning-${i}-${item.q.substring(0, 30)}`} q={item.q} a={item.a} />
                    ))}
                  </div>
                </Card>
              );
            })}
          </TabsContent>
        </Tabs>
      )}

      {/* Contact Support */}
      <Card className="p-4">
        <h3 className="mb-3 font-medium">Still need help?</h3>
        <div className="space-y-3">
          <button
            type="button"
            onClick={handleContactSupport}
            className="flex w-full items-center gap-3 rounded-lg border p-3 text-left cursor-pointer hover:bg-muted/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <div className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <MessageCircle className="size-5" />
            </div>
            <div className="flex-1">
              <p className="text-sm font-medium">Live Chat</p>
              <p className="text-xs text-muted-foreground">Avg. response: ~2 hours</p>
            </div>
            <ArrowRight className="size-4 text-muted-foreground" />
          </button>

          <div className="flex items-center gap-3 rounded-lg border p-3">
            <div className="flex size-10 items-center justify-center rounded-lg bg-success/10 text-success">
              <Mail className="size-5" />
            </div>
            <div className="flex-1">
              <p className="text-sm font-medium">Email Support</p>
              <p className="text-xs text-muted-foreground">support@taskscare.com</p>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-lg border p-3">
            <div className="flex size-10 items-center justify-center rounded-lg bg-warning/10 text-warning">
              <Phone className="size-5" />
            </div>
            <div className="flex-1">
              <p className="text-sm font-medium">WhatsApp Support</p>
              <p className="text-xs text-muted-foreground">+880 1700-000000 (9AM-6PM BDT)</p>
            </div>
          </div>
        </div>

        <Button className="mt-4 w-full gap-2" onClick={handleContactSupport}>
          <MessageCircle className="size-4" />
          Contact Support
        </Button>
      </Card>
    </div>
  );
}
