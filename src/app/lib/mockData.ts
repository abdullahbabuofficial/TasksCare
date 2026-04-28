import type {
  Announcement,
  LeaderboardData,
  ReferralNode,
  Submission,
  Task,
  Transaction,
  User,
} from "@/lib/models";

// Mock payloads are intentionally empty in strict real-data mode.
export const mockUsers: User[] = [];
export const mockTasks: Task[] = [];
export const mockTransactions: Transaction[] = [];
export const mockSubmissions: Submission[] = [];
export const mockReferrals: ReferralNode[] = [];
export const mockAnnouncements: Announcement[] = [];

export const mockLeaderboard: LeaderboardData = {
  topEarners: [],
  topReferrers: [],
  topCompleters: [],
};

const fallbackUser = (role: User["role"]): User => ({
  id: "",
  name: "",
  email: "",
  role,
  walletUSD: 0,
  walletBDT: 0,
  kycStatus: "pending",
  status: "active",
  joinedDate: new Date().toISOString().slice(0, 10),
  level: 1,
});

export const currentUser: User = fallbackUser("user");
export const currentAgent: User = fallbackUser("agent");
export const currentAdmin: User = fallbackUser("admin");

export { convertCurrency } from "@/lib/money";
