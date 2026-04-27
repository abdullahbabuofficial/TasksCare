import { TaskStatus, TransactionStatus } from "../components/StatusBadge";
import { TaskType } from "../components/TaskCard";
import { TransactionType } from "../components/TransactionItem";
import { Currency } from "../components/CurrencyToggle";

export interface User {
  id: string;
  name: string;
  email: string;
  role: "user" | "agent" | "admin";
  avatar?: string;
  walletUSD: number;
  walletBDT: number;
  kycStatus: "pending" | "approved" | "rejected";
  status: "active" | "suspended";
  joinedDate: string;
  referredBy?: string;
  totalEarnings?: number;
  totalReferrals?: number;
  completedTasks?: number;
  level?: number;
}

export interface Task {
  id: string;
  title: string;
  type: TaskType;
  description: string;
  rewardUSD: number;
  status: TaskStatus;
  difficulty: "easy" | "medium" | "hard";
  slotsAvailable: number;
  totalSlots: number;
  timeLeft: string;
  createdBy: string;
  createdAt: string;
  expiresAt: string;
  requirements?: string[];
}

export interface Transaction {
  id: string;
  userId: string;
  type: TransactionType;
  amountUSD: number;
  status: TransactionStatus;
  description: string;
  date: string;
}

export interface Submission {
  id: string;
  taskId: string;
  taskTitle: string;
  userId: string;
  userName: string;
  userAvatar: string;
  agentName: string;
  rewardUSD: number;
  submittedAt: string;
  proof: string;
  note: string;
  status: "pending" | "approved" | "rejected" | "flagged";
  fraudRisk: "low" | "medium" | "high";
  rejectionReason?: string;
}

export interface ReferralNode {
  id: string;
  userId: string;
  userName: string;
  referrerId: string;
  level: number;
  joinedDate: string;
  earningsFromUser: number;
  commissionsEarned: number;
}

export interface Announcement {
  id: string;
  title: string;
  message: string;
  type: "info" | "warning" | "success" | "promotion";
  date: string;
  isRead: boolean;
  actionLabel?: string;
  actionTab?: string;
}

// ─── Users ────────────────────────────────────────────────────────────────────

export const mockUsers: User[] = [
  {
    id: "u1",
    name: "Abdullah Mamun",
    email: "abdullah@example.com",
    role: "user",
    walletUSD: 24.5,
    walletBDT: 2940,
    kycStatus: "approved",
    status: "active",
    joinedDate: "2026-03-15",
    totalEarnings: 48.5,
    totalReferrals: 12,
    completedTasks: 34,
    level: 5,
  },
  {
    id: "u2",
    name: "Rakib Hasan",
    email: "rakib@example.com",
    role: "user",
    walletUSD: 18.75,
    walletBDT: 2250,
    kycStatus: "approved",
    status: "active",
    joinedDate: "2026-03-20",
    referredBy: "u1",
    totalEarnings: 36.5,
    totalReferrals: 8,
    completedTasks: 27,
    level: 4,
  },
  {
    id: "u3",
    name: "Yasin Ahmed",
    email: "yasin@example.com",
    role: "user",
    walletUSD: 32.0,
    walletBDT: 3840,
    kycStatus: "pending",
    status: "active",
    joinedDate: "2026-04-01",
    referredBy: "u1",
    totalEarnings: 55.2,
    totalReferrals: 5,
    completedTasks: 41,
    level: 6,
  },
  {
    id: "u4",
    name: "Tanvir Islam",
    email: "tanvir@example.com",
    role: "user",
    walletUSD: 15.25,
    walletBDT: 1830,
    kycStatus: "approved",
    status: "active",
    joinedDate: "2026-04-10",
    referredBy: "u2",
    totalEarnings: 28.9,
    totalReferrals: 3,
    completedTasks: 18,
    level: 3,
  },
  {
    id: "u5",
    name: "Nazmul Hasan",
    email: "nazmul@example.com",
    role: "user",
    walletUSD: 9.8,
    walletBDT: 1176,
    kycStatus: "approved",
    status: "active",
    joinedDate: "2026-04-12",
    referredBy: "u2",
    totalEarnings: 19.4,
    totalReferrals: 2,
    completedTasks: 12,
    level: 2,
  },
  {
    id: "u6",
    name: "Sifat Hossain",
    email: "sifat@example.com",
    role: "user",
    walletUSD: 42.0,
    walletBDT: 5040,
    kycStatus: "approved",
    status: "active",
    joinedDate: "2026-03-10",
    referredBy: "u1",
    totalEarnings: 76.5,
    totalReferrals: 15,
    completedTasks: 58,
    level: 8,
  },
  {
    id: "u7",
    name: "Arafat Hossain",
    email: "arafat@example.com",
    role: "user",
    walletUSD: 7.5,
    walletBDT: 900,
    kycStatus: "rejected",
    status: "suspended",
    joinedDate: "2026-04-18",
    totalEarnings: 7.5,
    totalReferrals: 0,
    completedTasks: 5,
    level: 1,
  },
  {
    id: "u8",
    name: "Karim Uddin",
    email: "karim@example.com",
    role: "user",
    walletUSD: 61.0,
    walletBDT: 7320,
    kycStatus: "approved",
    status: "active",
    joinedDate: "2026-02-20",
    totalEarnings: 95.3,
    totalReferrals: 22,
    completedTasks: 72,
    level: 9,
  },
  {
    id: "u9",
    name: "Jahid Hasan",
    email: "jahid@example.com",
    role: "user",
    walletUSD: 13.4,
    walletBDT: 1608,
    kycStatus: "approved",
    status: "active",
    joinedDate: "2026-04-05",
    referredBy: "u3",
    totalEarnings: 22.1,
    totalReferrals: 4,
    completedTasks: 16,
    level: 3,
  },
  {
    id: "u10",
    name: "Nasim Akhtar",
    email: "nasim@example.com",
    role: "user",
    walletUSD: 28.6,
    walletBDT: 3432,
    kycStatus: "approved",
    status: "active",
    joinedDate: "2026-03-25",
    referredBy: "u6",
    totalEarnings: 48.8,
    totalReferrals: 7,
    completedTasks: 38,
    level: 5,
  },
  {
    id: "a1",
    name: "Agent One BD",
    email: "agent1@example.com",
    role: "agent",
    walletUSD: 1250.0,
    walletBDT: 150000,
    kycStatus: "approved",
    status: "active",
    joinedDate: "2026-02-01",
  },
  {
    id: "a2",
    name: "Digital Task Hub",
    email: "digitaltask@example.com",
    role: "agent",
    walletUSD: 3200.0,
    walletBDT: 384000,
    kycStatus: "approved",
    status: "active",
    joinedDate: "2026-01-15",
  },
  {
    id: "a3",
    name: "PromoWave BD",
    email: "promowave@example.com",
    role: "agent",
    walletUSD: 980.0,
    walletBDT: 117600,
    kycStatus: "approved",
    status: "active",
    joinedDate: "2026-03-05",
  },
  {
    id: "admin1",
    name: "Admin",
    email: "admin@earntaskpro.com",
    role: "admin",
    walletUSD: 18400.0,
    walletBDT: 2208000,
    kycStatus: "approved",
    status: "active",
    joinedDate: "2026-01-01",
  },
];

// ─── Tasks ────────────────────────────────────────────────────────────────────

export const mockTasks: Task[] = [
  {
    id: "t1",
    title: "Install CashFlow App and Sign Up",
    type: "app_install",
    description: "Download the CashFlow app, install it, and complete signup with email verification",
    rewardUSD: 0.5,
    status: "available",
    difficulty: "easy",
    slotsAvailable: 45,
    totalSlots: 100,
    timeLeft: "2d 5h",
    createdBy: "a1",
    createdAt: "2026-04-24",
    expiresAt: "2026-04-28",
    requirements: [
      "Download CashFlow app from Play Store or App Store",
      "Create account with valid email",
      "Verify your email address",
      "Take screenshot of the welcome screen",
    ],
  },
  {
    id: "t2",
    title: "Subscribe to TechReview YouTube Channel",
    type: "youtube_subscribe",
    description: "Subscribe to TechReview channel and watch at least 2 videos completely",
    rewardUSD: 0.3,
    status: "available",
    difficulty: "easy",
    slotsAvailable: 120,
    totalSlots: 200,
    timeLeft: "5d 12h",
    createdBy: "a2",
    createdAt: "2026-04-23",
    expiresAt: "2026-05-01",
    requirements: [
      "Go to TechReview YouTube channel",
      "Click Subscribe button",
      "Watch 2 full videos (at least 2 minutes each)",
      "Screenshot your subscription confirmation",
    ],
  },
  {
    id: "t3",
    title: "Follow Instagram Business Account",
    type: "social_follow",
    description: "Follow @businessgrowth on Instagram and like 3 recent posts",
    rewardUSD: 0.25,
    status: "available",
    difficulty: "easy",
    slotsAvailable: 85,
    totalSlots: 150,
    timeLeft: "1d 8h",
    createdBy: "a1",
    createdAt: "2026-04-25",
    expiresAt: "2026-04-27",
    requirements: [
      "Open Instagram and search @businessgrowth",
      "Follow the account",
      "Like 3 most recent posts",
      "Screenshot your follow confirmation",
    ],
  },
  {
    id: "t4",
    title: "Complete Financial Survey (10 min)",
    type: "survey",
    description: "Answer questions about your spending habits and financial goals",
    rewardUSD: 1.5,
    status: "available",
    difficulty: "medium",
    slotsAvailable: 20,
    totalSlots: 50,
    timeLeft: "3d 2h",
    createdBy: "a2",
    createdAt: "2026-04-24",
    expiresAt: "2026-04-29",
    requirements: [
      "Answer all 20 survey questions honestly",
      "Complete within the 10-minute time limit",
      "Do not skip required questions",
      "Screenshot the completion confirmation page",
    ],
  },
  {
    id: "t5",
    title: "Write Product Review on E-commerce Site",
    type: "review",
    description: "Purchase and write detailed review (min 100 words) of specified product",
    rewardUSD: 2.0,
    status: "available",
    difficulty: "medium",
    slotsAvailable: 8,
    totalSlots: 25,
    timeLeft: "6d 18h",
    createdBy: "a1",
    createdAt: "2026-04-22",
    expiresAt: "2026-05-02",
    requirements: [
      "Visit the product page provided",
      "Write minimum 100-word review",
      "Rate the product 4-5 stars",
      "Screenshot your published review",
    ],
  },
  {
    id: "t6",
    title: "Data Entry: Product Information",
    type: "data_entry",
    description: "Enter 50 product details from PDF to spreadsheet with accuracy",
    rewardUSD: 3.5,
    status: "available",
    difficulty: "hard",
    slotsAvailable: 5,
    totalSlots: 10,
    timeLeft: "4d 6h",
    createdBy: "a2",
    createdAt: "2026-04-23",
    expiresAt: "2026-04-30",
    requirements: [
      "Download the provided PDF file",
      "Enter all 50 product entries in the spreadsheet",
      "Ensure 100% accuracy — errors will be rejected",
      "Submit screenshot of completed spreadsheet",
    ],
  },
  {
    id: "t7",
    title: "Facebook Page Like & Share",
    type: "social_follow",
    description: "Like and share our Facebook business page to your timeline",
    rewardUSD: 0.2,
    status: "available",
    difficulty: "easy",
    slotsAvailable: 180,
    totalSlots: 300,
    timeLeft: "7d 0h",
    createdBy: "a3",
    createdAt: "2026-04-26",
    expiresAt: "2026-05-03",
    requirements: [
      "Go to the Facebook page provided",
      "Like the page",
      "Share the page to your timeline (public)",
      "Screenshot both actions",
    ],
  },
  {
    id: "t8",
    title: "Create Account on CryptoLearn Platform",
    type: "website_signup",
    description: "Sign up on CryptoLearn and complete the beginner's tutorial",
    rewardUSD: 0.75,
    status: "available",
    difficulty: "easy",
    slotsAvailable: 65,
    totalSlots: 150,
    timeLeft: "3d 14h",
    createdBy: "a2",
    createdAt: "2026-04-25",
    expiresAt: "2026-04-29",
    requirements: [
      "Visit CryptoLearn and click Sign Up",
      "Complete full registration with valid details",
      "Finish the beginner tutorial",
      "Screenshot your profile dashboard",
    ],
  },
  {
    id: "t9",
    title: "App Install & First Purchase (CPA)",
    type: "cpa_offer",
    description: "Install ShopBD app and make a minimum $1 purchase using referral code",
    rewardUSD: 5.0,
    status: "available",
    difficulty: "hard",
    slotsAvailable: 12,
    totalSlots: 30,
    timeLeft: "5d 0h",
    createdBy: "a1",
    createdAt: "2026-04-22",
    expiresAt: "2026-05-01",
    requirements: [
      "Install ShopBD app from Play Store",
      "Sign up with referral code: EARNTASK",
      "Make a minimum $1 purchase",
      "Screenshot order confirmation with referral code visible",
    ],
  },
  {
    id: "t10",
    title: "WhatsApp Group Join & Screenshot",
    type: "screenshot",
    description: "Join our community WhatsApp group and send an introduction message",
    rewardUSD: 0.35,
    status: "available",
    difficulty: "easy",
    slotsAvailable: 95,
    totalSlots: 200,
    timeLeft: "2d 8h",
    createdBy: "a3",
    createdAt: "2026-04-25",
    expiresAt: "2026-04-28",
    requirements: [
      "Click the WhatsApp group invite link",
      "Join the group",
      "Send a brief introduction message",
      "Screenshot your message in the group",
    ],
  },
  {
    id: "t11",
    title: "LinkedIn Company Page Follow",
    type: "social_follow",
    description: "Follow our company page on LinkedIn and engage with a recent post",
    rewardUSD: 0.4,
    status: "available",
    difficulty: "easy",
    slotsAvailable: 72,
    totalSlots: 150,
    timeLeft: "4d 3h",
    createdBy: "a2",
    createdAt: "2026-04-24",
    expiresAt: "2026-04-30",
    requirements: [
      "Search for the LinkedIn company page provided",
      "Click Follow",
      "Like and comment on any recent post",
      "Screenshot your engagement",
    ],
  },
  {
    id: "t12",
    title: "Google Play Store App Review",
    type: "review",
    description: "Install and leave a 5-star review on the specified Play Store app",
    rewardUSD: 1.0,
    status: "available",
    difficulty: "medium",
    slotsAvailable: 35,
    totalSlots: 80,
    timeLeft: "6d 12h",
    createdBy: "a1",
    createdAt: "2026-04-23",
    expiresAt: "2026-05-02",
    requirements: [
      "Install the specified app from Play Store",
      "Use the app for at least 5 minutes",
      "Leave a 5-star review with minimum 30 words",
      "Screenshot your published review",
    ],
  },
  {
    id: "t13",
    title: "Telegram Channel Subscribe",
    type: "social_follow",
    description: "Subscribe to our Telegram channel and share the invite link with 3 friends",
    rewardUSD: 0.45,
    status: "available",
    difficulty: "easy",
    slotsAvailable: 140,
    totalSlots: 250,
    timeLeft: "8d 0h",
    createdBy: "a3",
    createdAt: "2026-04-26",
    expiresAt: "2026-05-04",
    requirements: [
      "Subscribe to the Telegram channel",
      "Share the invite link with 3 contacts",
      "Screenshot your subscription",
      "Screenshot sharing the link",
    ],
  },
  {
    id: "t14",
    title: "Market Research Survey (20 min)",
    type: "survey",
    description: "Complete detailed market research survey about mobile banking preferences",
    rewardUSD: 2.5,
    status: "available",
    difficulty: "medium",
    slotsAvailable: 18,
    totalSlots: 40,
    timeLeft: "2d 16h",
    createdBy: "a2",
    createdAt: "2026-04-25",
    expiresAt: "2026-04-28",
    requirements: [
      "Complete all 35 survey questions",
      "Provide honest, detailed answers",
      "Do not rush — quality responses required",
      "Screenshot the survey completion page",
    ],
  },
  {
    id: "t15",
    title: "Video Content Watch & Verify",
    type: "screenshot",
    description: "Watch a 15-minute educational video and take quiz to prove completion",
    rewardUSD: 0.6,
    status: "available",
    difficulty: "easy",
    slotsAvailable: 88,
    totalSlots: 200,
    timeLeft: "3d 6h",
    createdBy: "a1",
    createdAt: "2026-04-25",
    expiresAt: "2026-04-29",
    requirements: [
      "Watch the provided video completely (15 min)",
      "Complete the 5-question quiz at the end",
      "Score minimum 4/5 to qualify",
      "Screenshot your quiz result",
    ],
  },
];

// ─── Transactions ─────────────────────────────────────────────────────────────

export const mockTransactions: Transaction[] = [
  // u1 - Abdullah Mamun
  { id: "tr1", userId: "u1", type: "earning", amountUSD: 0.5, status: "approved", description: "Task completed: Install CashFlow App", date: "2026-04-26 10:30 AM" },
  { id: "tr2", userId: "u1", type: "commission", amountUSD: 0.1, status: "approved", description: "L1 referral commission from Rakib Hasan", date: "2026-04-26 09:15 AM" },
  { id: "tr3", userId: "u1", type: "earning", amountUSD: 0.3, status: "pending", description: "Task submitted: YouTube Subscribe", date: "2026-04-25 04:20 PM" },
  { id: "tr4", userId: "u1", type: "withdrawal", amountUSD: 10.0, status: "processing", description: "Withdrawal to bKash - 01712345678", date: "2026-04-24 11:00 AM" },
  { id: "tr5", userId: "u1", type: "earning", amountUSD: 2.0, status: "approved", description: "Task completed: Write Product Review", date: "2026-04-23 02:45 PM" },
  { id: "tr6", userId: "u1", type: "commission", amountUSD: 0.06, status: "approved", description: "L2 referral commission from Tanvir Islam", date: "2026-04-22 08:30 AM" },
  { id: "tr7", userId: "u1", type: "earning", amountUSD: 1.5, status: "approved", description: "Task completed: Financial Survey", date: "2026-04-21 03:20 PM" },
  { id: "tr8", userId: "u1", type: "earning", amountUSD: 0.25, status: "approved", description: "Task completed: Instagram Follow", date: "2026-04-20 11:45 AM" },
  { id: "tr9", userId: "u1", type: "commission", amountUSD: 0.05, status: "approved", description: "L1 referral commission from Yasin Ahmed", date: "2026-04-19 07:00 PM" },
  { id: "tr10", userId: "u1", type: "withdrawal", amountUSD: 15.0, status: "approved", description: "Withdrawal to Nagad - 01712345678", date: "2026-04-15 10:00 AM" },

  // u2 - Rakib Hasan
  { id: "tr11", userId: "u2", type: "earning", amountUSD: 0.5, status: "approved", description: "Task completed: Install CashFlow App", date: "2026-04-26 08:00 AM" },
  { id: "tr12", userId: "u2", type: "earning", amountUSD: 0.75, status: "pending", description: "Task submitted: Create Account on CryptoLearn", date: "2026-04-25 05:30 PM" },
  { id: "tr13", userId: "u2", type: "commission", amountUSD: 0.07, status: "approved", description: "L1 referral commission from Nazmul Hasan", date: "2026-04-24 10:15 AM" },
  { id: "tr14", userId: "u2", type: "withdrawal", amountUSD: 8.0, status: "approved", description: "Withdrawal to bKash - 01798765432", date: "2026-04-22 02:00 PM" },
  { id: "tr15", userId: "u2", type: "earning", amountUSD: 1.0, status: "approved", description: "Task completed: Google Play Review", date: "2026-04-20 09:30 AM" },

  // u3 - Yasin Ahmed
  { id: "tr16", userId: "u3", type: "earning", amountUSD: 3.5, status: "approved", description: "Task completed: Data Entry Project", date: "2026-04-25 01:00 PM" },
  { id: "tr17", userId: "u3", type: "earning", amountUSD: 0.6, status: "pending", description: "Task submitted: Video Content Watch", date: "2026-04-26 11:30 AM" },
  { id: "tr18", userId: "u3", type: "commission", amountUSD: 0.044, status: "approved", description: "L1 referral commission from Jahid Hasan", date: "2026-04-23 04:00 PM" },

  // a1 - Agent One BD (deposits)
  { id: "tr19", userId: "a1", type: "deposit", amountUSD: 500.0, status: "approved", description: "Deposit via Bank Transfer", date: "2026-04-23 02:30 PM" },
  { id: "tr20", userId: "a1", type: "deposit", amountUSD: 1000.0, status: "pending", description: "Deposit via bKash - 01712345678", date: "2026-04-26 09:00 AM" },
  { id: "tr21", userId: "a1", type: "deposit", amountUSD: 750.0, status: "approved", description: "Deposit via Nagad - 01712345678", date: "2026-04-10 03:00 PM" },

  // a2 - Digital Task Hub
  { id: "tr22", userId: "a2", type: "deposit", amountUSD: 2000.0, status: "approved", description: "Deposit via Bank Transfer - Dutch Bangla Bank", date: "2026-04-20 10:00 AM" },
  { id: "tr23", userId: "a2", type: "deposit", amountUSD: 500.0, status: "approved", description: "Deposit via bKash - 01856789012", date: "2026-04-05 01:30 PM" },

  // u4 - Tanvir Islam
  { id: "tr24", userId: "u4", type: "earning", amountUSD: 0.5, status: "approved", description: "Task completed: Install CashFlow App", date: "2026-04-24 09:00 AM" },
  { id: "tr25", userId: "u4", type: "withdrawal", amountUSD: 5.0, status: "approved", description: "Withdrawal to bKash - 01987654321", date: "2026-04-21 11:00 AM" },

  // u6 - Sifat Hossain (top earner)
  { id: "tr26", userId: "u6", type: "earning", amountUSD: 5.0, status: "approved", description: "Task completed: App Install CPA Offer", date: "2026-04-26 06:00 AM" },
  { id: "tr27", userId: "u6", type: "commission", amountUSD: 0.9, status: "approved", description: "L1 referral commission earnings (multiple)", date: "2026-04-25 11:00 AM" },
  { id: "tr28", userId: "u6", type: "withdrawal", amountUSD: 20.0, status: "completed", description: "Withdrawal to Bank - DBBL", date: "2026-04-18 02:00 PM" },

  // u8 - Karim Uddin (top earner)
  { id: "tr29", userId: "u8", type: "earning", amountUSD: 3.5, status: "approved", description: "Task completed: Data Entry Project", date: "2026-04-26 07:30 AM" },
  { id: "tr30", userId: "u8", type: "commission", amountUSD: 1.2, status: "approved", description: "Multi-level referral commissions", date: "2026-04-25 09:00 AM" },
  { id: "tr31", userId: "u8", type: "withdrawal", amountUSD: 30.0, status: "completed", description: "Withdrawal to bKash - 01678901234", date: "2026-04-12 12:00 PM" },

  // a3 - PromoWave BD
  { id: "tr32", userId: "a3", type: "deposit", amountUSD: 800.0, status: "approved", description: "Deposit via Bank Transfer", date: "2026-04-15 03:00 PM" },
  { id: "tr33", userId: "a3", type: "deposit", amountUSD: 200.0, status: "pending", description: "Deposit via Nagad - 01923456789", date: "2026-04-26 08:30 AM" },
];

// ─── Submissions ───────────────────────────────────────────────────────────────

export const mockSubmissions: Submission[] = [
  {
    id: "s1",
    taskId: "t1",
    taskTitle: "Install CashFlow App",
    userId: "u1",
    userName: "Abdullah Mamun",
    userAvatar: "A",
    agentName: "Agent One BD",
    rewardUSD: 0.5,
    submittedAt: "2026-04-26 10:30 AM",
    proof: "https://placehold.co/600x400/3d8bff/white?text=Screenshot+Proof",
    note: "Completed all steps as required",
    status: "pending",
    fraudRisk: "low",
  },
  {
    id: "s2",
    taskId: "t2",
    taskTitle: "YouTube Subscribe",
    userId: "u2",
    userName: "Rakib Hasan",
    userAvatar: "R",
    agentName: "Digital Task Hub",
    rewardUSD: 0.3,
    submittedAt: "2026-04-26 09:15 AM",
    proof: "https://placehold.co/600x400/10b981/white?text=Screenshot+Proof",
    note: "",
    status: "pending",
    fraudRisk: "medium",
  },
  {
    id: "s3",
    taskId: "t3",
    taskTitle: "Facebook Page Like",
    userId: "u3",
    userName: "Yasin Ahmed",
    userAvatar: "Y",
    agentName: "Agent One BD",
    rewardUSD: 0.25,
    submittedAt: "2026-04-25 03:20 PM",
    proof: "https://placehold.co/600x400/34d399/white?text=Screenshot+Proof",
    note: "Done successfully",
    status: "approved",
    fraudRisk: "low",
  },
  {
    id: "s4",
    taskId: "t3",
    taskTitle: "Instagram Follow",
    userId: "u4",
    userName: "Tanvir Islam",
    userAvatar: "T",
    agentName: "Digital Task Hub",
    rewardUSD: 0.3,
    submittedAt: "2026-04-25 02:10 PM",
    proof: "https://placehold.co/600x400/f59e0b/white?text=Screenshot+Proof",
    note: "Please check",
    status: "rejected",
    fraudRisk: "low",
    rejectionReason: "Screenshot does not clearly show completion",
  },
  {
    id: "s5",
    taskId: "t4",
    taskTitle: "Survey Completion",
    userId: "u5",
    userName: "Nazmul Hasan",
    userAvatar: "N",
    agentName: "Agent One BD",
    rewardUSD: 1.5,
    submittedAt: "2026-04-24 11:00 AM",
    proof: "https://placehold.co/600x400/ef4444/white?text=Flagged+Submission",
    note: "Completed",
    status: "flagged",
    fraudRisk: "high",
  },
  {
    id: "s6",
    taskId: "t8",
    taskTitle: "Create Account on CryptoLearn",
    userId: "u6",
    userName: "Sifat Hossain",
    userAvatar: "S",
    agentName: "Digital Task Hub",
    rewardUSD: 0.75,
    submittedAt: "2026-04-26 07:30 AM",
    proof: "https://placehold.co/600x400/8b5cf6/white?text=Screenshot+Proof",
    note: "All done!",
    status: "pending",
    fraudRisk: "low",
  },
  {
    id: "s7",
    taskId: "t9",
    taskTitle: "App Install & First Purchase",
    userId: "u8",
    userName: "Karim Uddin",
    userAvatar: "K",
    agentName: "Agent One BD",
    rewardUSD: 5.0,
    submittedAt: "2026-04-25 04:00 PM",
    proof: "https://placehold.co/600x400/0066ff/white?text=Screenshot+Proof",
    note: "Order placed with referral code EARNTASK",
    status: "approved",
    fraudRisk: "low",
  },
];

// ─── Referral Network ──────────────────────────────────────────────────────────

export const mockReferrals: ReferralNode[] = [
  // L1 - Direct referrals from u1 (Abdullah)
  { id: "r1", userId: "u2", userName: "Rakib Hasan", referrerId: "u1", level: 1, joinedDate: "2026-03-20", earningsFromUser: 36.5, commissionsEarned: 0.1 },
  { id: "r2", userId: "u3", userName: "Yasin Ahmed", referrerId: "u1", level: 1, joinedDate: "2026-04-01", earningsFromUser: 55.2, commissionsEarned: 0.12 },
  { id: "r3", userId: "u6", userName: "Sifat Hossain", referrerId: "u1", level: 1, joinedDate: "2026-03-10", earningsFromUser: 76.5, commissionsEarned: 0.15 },

  // L2 - Referrals from u2 (referred by u1)
  { id: "r4", userId: "u4", userName: "Tanvir Islam", referrerId: "u2", level: 2, joinedDate: "2026-04-10", earningsFromUser: 28.9, commissionsEarned: 0.06 },
  { id: "r5", userId: "u5", userName: "Nazmul Hasan", referrerId: "u2", level: 2, joinedDate: "2026-04-12", earningsFromUser: 19.4, commissionsEarned: 0.044 },

  // L3 - Referrals from u3 (referred by u1)
  { id: "r6", userId: "u9", userName: "Jahid Hasan", referrerId: "u3", level: 3, joinedDate: "2026-04-05", earningsFromUser: 22.1, commissionsEarned: 0.02 },
];

// ─── Announcements ────────────────────────────────────────────────────────────

export const mockAnnouncements: Announcement[] = [
  {
    id: "ann1",
    title: "🎉 New Bonus Tasks Available!",
    message: "10 new high-reward tasks have been added for this weekend. Earn up to $5 per task!",
    type: "promotion",
    date: "2026-04-26",
    isRead: false,
    actionLabel: "View Tasks",
    actionTab: "tasks",
  },
  {
    id: "ann2",
    title: "📢 Withdrawal Processing Update",
    message: "All pending withdrawals will be processed by end of day today. Thank you for your patience.",
    type: "info",
    date: "2026-04-25",
    isRead: false,
  },
  {
    id: "ann3",
    title: "⚡ Double Commission Weekend",
    message: "This weekend (Apr 27-28), earn DOUBLE referral commissions — 40% on L1, 10% on L2, 4% on L3!",
    type: "success",
    date: "2026-04-24",
    isRead: true,
    actionLabel: "Share Your Link",
    actionTab: "referral",
  },
  {
    id: "ann4",
    title: "⚠️ Platform Maintenance Notice",
    message: "Scheduled maintenance on May 1, 2026 from 2:00 AM - 4:00 AM BDT. The platform will be unavailable during this time.",
    type: "warning",
    date: "2026-04-23",
    isRead: true,
  },
];

// ─── Leaderboard ──────────────────────────────────────────────────────────────

export const mockLeaderboard = {
  topEarners: mockUsers
    .filter((u) => u.role === "user" && u.totalEarnings !== undefined)
    .sort((a, b) => (b.totalEarnings ?? 0) - (a.totalEarnings ?? 0))
    .slice(0, 10)
    .map((u, i) => ({ rank: i + 1, ...u })),

  topReferrers: mockUsers
    .filter((u) => u.role === "user" && u.totalReferrals !== undefined)
    .sort((a, b) => (b.totalReferrals ?? 0) - (a.totalReferrals ?? 0))
    .slice(0, 10)
    .map((u, i) => ({ rank: i + 1, ...u })),

  topCompleters: mockUsers
    .filter((u) => u.role === "user" && u.completedTasks !== undefined)
    .sort((a, b) => (b.completedTasks ?? 0) - (a.completedTasks ?? 0))
    .slice(0, 10)
    .map((u, i) => ({ rank: i + 1, ...u })),
};

// ─── Current Users ────────────────────────────────────────────────────────────

export const currentUser = mockUsers[0];   // Abdullah Mamun
export const currentAgent = mockUsers[10]; // Agent One BD
export const currentAdmin = mockUsers[13]; // Admin

// ─── Utility ──────────────────────────────────────────────────────────────────

export function convertCurrency(amount: number, from: Currency, to: Currency): number {
  const USD_TO_BDT = 120;
  if (from === to) return amount;
  if (from === "USD") return amount * USD_TO_BDT;
  return amount / USD_TO_BDT;
}
