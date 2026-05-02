import { useState } from "react";
import {
  MessageCircle,
  Mail,
  Phone,
  ChevronDown,
  ChevronUp,
  BookOpen,
  Zap,
  DollarSign,
  Users,
  Shield,
  ArrowRight,
  Search,
} from "lucide-react";
import { Card } from "../../components/ui/card";
import { Input } from "../../components/ui/input";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../../components/ui/tabs";
import { PageContainer } from "../../components/ui/page-container";
import { ListSurface } from "../../components/ui/list-row";
import { SupportChatDialog } from "../../components/SupportChatDialog";
import { cn } from "@/lib/utils";

const faqs = [
  {
    category: "Getting Started",
    icon: Zap,
    color: "bg-primary/10 text-primary",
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
        a: "Yes — creating a user account is completely free. You can start completing tasks and earning immediately after registration and KYC approval.",
      },
    ],
  },
  {
    category: "Earnings & Payments",
    icon: DollarSign,
    color: "bg-success/10 text-success",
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
    color: "bg-accent/15 text-accent-foreground",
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
        a: "There is no limit. The more people you refer, the more you earn. Build your network and maximize your passive income.",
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
    color: "bg-secondary/10 text-secondary",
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
      type="button"
      className="group w-full px-4 py-3 text-left transition-colors hover:bg-muted/40"
      onClick={() => setOpen(!open)}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="flex-1 text-sm font-medium">{q}</p>
        {open ? (
          <ChevronUp className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        ) : (
          <ChevronDown className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        )}
      </div>
      {open && (
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{a}</p>
      )}
    </button>
  );
}

export function UserHelp() {
  const [searchQuery, setSearchQuery] = useState("");
  const [chatOpen, setChatOpen] = useState(false);

  const allFAQs = faqs.flatMap((cat) => cat.items.map((item) => ({ ...item, category: cat.category })));

  const filteredFAQs = searchQuery
    ? allFAQs.filter(
        (faq) =>
          faq.q.toLowerCase().includes(searchQuery.toLowerCase()) ||
          faq.a.toLowerCase().includes(searchQuery.toLowerCase()),
      )
    : null;

  return (
    <PageContainer variant="form">
      {/* Search is the visual top */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Search help…"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="h-11 pl-9"
        />
      </div>

      {/* Search Results */}
      {searchQuery && filteredFAQs && (
        <>
          {filteredFAQs.length === 0 ? (
            <Card className="p-8 text-center text-sm text-muted-foreground">
              No matches
            </Card>
          ) : (
            <ListSurface>
              {filteredFAQs.map((faq, i) => (
                <FAQItem key={`faq-${i}-${faq.q.substring(0, 30)}`} q={faq.q} a={faq.a} />
              ))}
            </ListSurface>
          )}
        </>
      )}

      {/* FAQ Tabs */}
      {!searchQuery && (
        <Tabs defaultValue="getting-started">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="getting-started">
              <BookOpen className="mr-1.5 size-4" />
              Basics
            </TabsTrigger>
            <TabsTrigger value="earnings">
              <DollarSign className="mr-1.5 size-4" />
              Earnings
            </TabsTrigger>
          </TabsList>

          <TabsContent value="getting-started" className="mt-5 space-y-5">
            {faqs.slice(0, 2).map((cat) => {
              const Icon = cat.icon;
              return (
                <div key={cat.category} className="space-y-2">
                  <div className="flex items-center gap-2">
                    <span className={cn("flex size-7 items-center justify-center rounded-lg", cat.color)}>
                      <Icon className="size-3.5" strokeWidth={2.25} />
                    </span>
                    <h2 className="text-sm font-semibold">{cat.category}</h2>
                  </div>
                  <ListSurface>
                    {cat.items.map((item, i) => (
                      <FAQItem key={`item-${i}-${item.q.substring(0, 30)}`} q={item.q} a={item.a} />
                    ))}
                  </ListSurface>
                </div>
              );
            })}
          </TabsContent>

          <TabsContent value="earnings" className="mt-5 space-y-5">
            {faqs.slice(2).map((cat) => {
              const Icon = cat.icon;
              return (
                <div key={cat.category} className="space-y-2">
                  <div className="flex items-center gap-2">
                    <span className={cn("flex size-7 items-center justify-center rounded-lg", cat.color)}>
                      <Icon className="size-3.5" strokeWidth={2.25} />
                    </span>
                    <h2 className="text-sm font-semibold">{cat.category}</h2>
                  </div>
                  <ListSurface>
                    {cat.items.map((item, i) => (
                      <FAQItem key={`earning-${i}-${item.q.substring(0, 30)}`} q={item.q} a={item.a} />
                    ))}
                  </ListSurface>
                </div>
              );
            })}
          </TabsContent>
        </Tabs>
      )}

      {/* Contact channels */}
      <ListSurface>
        <button
          type="button"
          onClick={() => setChatOpen(true)}
          className="group flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/40"
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <MessageCircle className="size-4" strokeWidth={2.25} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium">Live Chat</span>
            <span className="block text-[11px] text-muted-foreground">
              Talk to a consultant — replies arrive in real time
            </span>
          </span>
          <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
        </button>

        <a
          href="mailto:support@taskscare.com"
          className="group flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/40"
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-success/10 text-success">
            <Mail className="size-4" strokeWidth={2.25} />
          </span>
          <p className="min-w-0 flex-1 truncate text-sm font-medium">support@taskscare.com</p>
          <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
        </a>

        <a
          href="tel:+8801700000000"
          className="group flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/40"
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-warning/10 text-warning">
            <Phone className="size-4" strokeWidth={2.25} />
          </span>
          <p className="min-w-0 flex-1 truncate text-sm font-medium">+880 1700-000000</p>
          <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
        </a>
      </ListSurface>

      <SupportChatDialog open={chatOpen} onOpenChange={setChatOpen} />
    </PageContainer>
  );
}
