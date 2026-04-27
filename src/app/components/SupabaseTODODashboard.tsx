import { useState } from "react";
import { CheckCircle2, Circle, AlertCircle, ChevronDown, ChevronRight, Database, Lock, Server, Upload, Zap, Code, TestTube } from "lucide-react";
import type { LucideIcon } from "lucide-react";

interface TodoItem {
  id: string;
  title: string;
  description: string;
  status: "pending" | "in-progress" | "completed" | "blocked";
  priority: "critical" | "high" | "medium" | "low";
  subtasks?: TodoItem[];
}

interface TodoCategory {
  id: string;
  title: string;
  icon: LucideIcon;
  description: string;
  items: TodoItem[];
}

export function SupabaseTODODashboard() {
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(
    new Set(["database", "auth", "edge-functions"])
  );
  const [expandedItems, setExpandedItems] = useState<Set<string>>(new Set());

  const toggleCategory = (categoryId: string) => {
    setExpandedCategories(prev => {
      const next = new Set(prev);
      if (next.has(categoryId)) {
        next.delete(categoryId);
      } else {
        next.add(categoryId);
      }
      return next;
    });
  };

  const toggleItem = (itemId: string) => {
    setExpandedItems(prev => {
      const next = new Set(prev);
      if (next.has(itemId)) {
        next.delete(itemId);
      } else {
        next.add(itemId);
      }
      return next;
    });
  };

  const categories: TodoCategory[] = [
    {
      id: "database",
      title: "Database Schema & Tables",
      icon: Database,
      description: "Define and create all required database tables with proper schema",
      items: [
        {
          id: "db-1",
          title: "Users Table",
          description: "Create users table with profile fields, role, KYC status, currency preference",
          status: "pending",
          priority: "critical",
          subtasks: [
            {
              id: "db-1-1",
              title: "Define schema: id, email, phone, full_name, role, kyc_status, currency, created_at",
              description: "Include referral_code, referred_by, avatar_url, address fields",
              status: "pending",
              priority: "critical"
            },
            {
              id: "db-1-2",
              title: "Add indexes on email, phone, referral_code for fast lookups",
              description: "Optimize query performance for login and referral lookups",
              status: "pending",
              priority: "high"
            }
          ]
        },
        {
          id: "db-2",
          title: "Tasks Table",
          description: "Store all tasks created by agents with details, requirements, and pricing",
          status: "pending",
          priority: "critical",
          subtasks: [
            {
              id: "db-2-1",
              title: "Define schema: id, agent_id, title, description, category, price_usd, price_bdt, slots_total, slots_remaining",
              description: "Include status, difficulty, requirements, proof_type, created_at, expires_at",
              status: "pending",
              priority: "critical"
            },
            {
              id: "db-2-2",
              title: "Add foreign key to users table for agent_id",
              description: "Ensure referential integrity with ON DELETE CASCADE",
              status: "pending",
              priority: "high"
            }
          ]
        },
        {
          id: "db-3",
          title: "Task Submissions Table",
          description: "Track user submissions for tasks with proof and review status",
          status: "pending",
          priority: "critical",
          subtasks: [
            {
              id: "db-3-1",
              title: "Define schema: id, task_id, user_id, proof_url, proof_type, status, submitted_at, reviewed_at, review_note",
              description: "Status: pending, approved, rejected, revision_requested",
              status: "pending",
              priority: "critical"
            },
            {
              id: "db-3-2",
              title: "Add composite index on (task_id, user_id) to prevent duplicate submissions",
              description: "Unique constraint to ensure one submission per user per task",
              status: "pending",
              priority: "high"
            }
          ]
        },
        {
          id: "db-4",
          title: "Wallets Table",
          description: "User wallet balances with dual currency support (USD/BDT)",
          status: "pending",
          priority: "critical",
          subtasks: [
            {
              id: "db-4-1",
              title: "Define schema: id, user_id, balance_usd, balance_bdt, pending_usd, pending_bdt, total_earned_usd, total_withdrawn_usd",
              description: "Track available, pending, and historical balances",
              status: "pending",
              priority: "critical"
            },
            {
              id: "db-4-2",
              title: "Add unique constraint on user_id (one wallet per user)",
              description: "Prevent duplicate wallet creation",
              status: "pending",
              priority: "high"
            }
          ]
        },
        {
          id: "db-5",
          title: "Transactions Table",
          description: "Record all wallet transactions (earnings, withdrawals, deposits, referral commissions)",
          status: "pending",
          priority: "critical",
          subtasks: [
            {
              id: "db-5-1",
              title: "Define schema: id, user_id, type, amount_usd, amount_bdt, currency, status, method, reference_id, created_at",
              description: "Type: task_earning, withdrawal, deposit, referral_commission_l1/l2/l3",
              status: "pending",
              priority: "critical"
            },
            {
              id: "db-5-2",
              title: "Add indexes on user_id, type, status, created_at for transaction history queries",
              description: "Optimize filtering and pagination",
              status: "pending",
              priority: "medium"
            }
          ]
        },
        {
          id: "db-6",
          title: "Referrals Table",
          description: "Track multi-level referral tree (L1, L2, L3) and commission structure",
          status: "pending",
          priority: "high",
          subtasks: [
            {
              id: "db-6-1",
              title: "Define schema: id, referrer_id, referred_id, level (1/2/3), commission_rate, total_earned_usd, created_at",
              description: "Commission rates: L1=20%, L2=5%, L3=2%",
              status: "pending",
              priority: "high"
            },
            {
              id: "db-6-2",
              title: "Add indexes on referrer_id and level for commission calculation queries",
              description: "Optimize referral earnings dashboard",
              status: "pending",
              priority: "medium"
            }
          ]
        },
        {
          id: "db-7",
          title: "Notifications Table",
          description: "Store user notifications for task updates, earnings, and system alerts",
          status: "pending",
          priority: "medium",
          subtasks: [
            {
              id: "db-7-1",
              title: "Define schema: id, user_id, title, message, type, is_read, action_url, created_at",
              description: "Type: task_approved, task_rejected, earning, withdrawal, referral, system",
              status: "pending",
              priority: "medium"
            },
            {
              id: "db-7-2",
              title: "Add index on (user_id, created_at DESC) for recent notifications",
              description: "Optimize notification feed queries",
              status: "pending",
              priority: "low"
            }
          ]
        },
        {
          id: "db-8",
          title: "Agent Deposits Table",
          description: "Track agent deposits for funding task budgets",
          status: "pending",
          priority: "high",
          subtasks: [
            {
              id: "db-8-1",
              title: "Define schema: id, agent_id, amount_usd, amount_bdt, currency, status, payment_method, transaction_id, created_at",
              description: "Status: pending, completed, failed",
              status: "pending",
              priority: "high"
            }
          ]
        },
        {
          id: "db-9",
          title: "Withdrawal Requests Table",
          description: "Process user withdrawal requests with admin approval workflow",
          status: "pending",
          priority: "high",
          subtasks: [
            {
              id: "db-9-1",
              title: "Define schema: id, user_id, amount_usd, amount_bdt, currency, method, account_details, status, processed_by, processed_at",
              description: "Status: pending, processing, completed, rejected",
              status: "pending",
              priority: "high"
            }
          ]
        },
        {
          id: "db-10",
          title: "Activity Logs Table",
          description: "Audit trail for all user actions and system events",
          status: "pending",
          priority: "low",
          subtasks: [
            {
              id: "db-10-1",
              title: "Define schema: id, user_id, action, entity_type, entity_id, ip_address, user_agent, created_at",
              description: "Track logins, task submissions, withdrawals, profile updates",
              status: "pending",
              priority: "low"
            }
          ]
        }
      ]
    },
    {
      id: "auth",
      title: "Authentication & Authorization",
      icon: Lock,
      description: "Set up Supabase Auth with role-based access control",
      items: [
        {
          id: "auth-1",
          title: "Configure Supabase Auth Email/Password",
          description: "Enable email/password authentication with email confirmation",
          status: "pending",
          priority: "critical",
          subtasks: [
            {
              id: "auth-1-1",
              title: "Create /signup endpoint in edge function using admin.createUser",
              description: "Auto-confirm email with email_confirm: true flag",
              status: "pending",
              priority: "critical"
            },
            {
              id: "auth-1-2",
              title: "Implement login flow in frontend with signInWithPassword",
              description: "Store access_token and refresh_token in localStorage",
              status: "pending",
              priority: "critical"
            },
            {
              id: "auth-1-3",
              title: "Implement logout flow with supabase.auth.signOut()",
              description: "Clear tokens and redirect to login",
              status: "pending",
              priority: "critical"
            }
          ]
        },
        {
          id: "auth-2",
          title: "Configure Phone OTP Authentication",
          description: "Enable phone number verification with OTP for registration",
          status: "pending",
          priority: "high",
          subtasks: [
            {
              id: "auth-2-1",
              title: "Enable phone provider in Supabase dashboard",
              description: "Configure Twilio or MessageBird for SMS delivery",
              status: "pending",
              priority: "high"
            },
            {
              id: "auth-2-2",
              title: "Implement OTP send and verify endpoints",
              description: "Use supabase.auth.signInWithOtp({ phone })",
              status: "pending",
              priority: "high"
            }
          ]
        },
        {
          id: "auth-3",
          title: "Implement Role-Based Access Control (RBAC)",
          description: "Enforce user, agent, admin role separation",
          status: "pending",
          priority: "critical",
          subtasks: [
            {
              id: "auth-3-1",
              title: "Add role field to auth.users metadata or custom users table",
              description: "Roles: user, agent, admin",
              status: "pending",
              priority: "critical"
            },
            {
              id: "auth-3-2",
              title: "Create middleware to verify user role on protected routes",
              description: "Check access_token and role before allowing access",
              status: "pending",
              priority: "critical"
            },
            {
              id: "auth-3-3",
              title: "Implement frontend route guards based on role",
              description: "Redirect unauthorized users to appropriate pages",
              status: "pending",
              priority: "high"
            }
          ]
        },
        {
          id: "auth-4",
          title: "Set Up Session Management",
          description: "Handle session refresh and expiration",
          status: "pending",
          priority: "high",
          subtasks: [
            {
              id: "auth-4-1",
              title: "Implement auto-refresh of access tokens using refresh_token",
              description: "Use supabase.auth.getSession() on app load",
              status: "pending",
              priority: "high"
            },
            {
              id: "auth-4-2",
              title: "Handle 401 Unauthorized responses with auto-logout",
              description: "Clear session and redirect to login on auth errors",
              status: "pending",
              priority: "medium"
            }
          ]
        }
      ]
    },
    {
      id: "rls",
      title: "Row Level Security (RLS) Policies",
      icon: Lock,
      description: "Implement fine-grained access control with RLS policies",
      items: [
        {
          id: "rls-1",
          title: "Enable RLS on All Tables",
          description: "Turn on RLS for users, tasks, submissions, wallets, transactions, etc.",
          status: "pending",
          priority: "critical",
          subtasks: [
            {
              id: "rls-1-1",
              title: "Run ALTER TABLE [table_name] ENABLE ROW LEVEL SECURITY for all tables",
              description: "Ensure no data leaks without proper policies",
              status: "pending",
              priority: "critical"
            }
          ]
        },
        {
          id: "rls-2",
          title: "Users Table RLS Policies",
          description: "Users can view their own profile, admins can view all",
          status: "pending",
          priority: "critical",
          subtasks: [
            {
              id: "rls-2-1",
              title: "SELECT: Users can read their own row, admins can read all",
              description: "auth.uid() = id OR role = 'admin'",
              status: "pending",
              priority: "critical"
            },
            {
              id: "rls-2-2",
              title: "UPDATE: Users can update their own profile, admins can update all",
              description: "auth.uid() = id OR role = 'admin'",
              status: "pending",
              priority: "critical"
            }
          ]
        },
        {
          id: "rls-3",
          title: "Tasks Table RLS Policies",
          description: "Users can view active tasks, agents can manage their own tasks",
          status: "pending",
          priority: "critical",
          subtasks: [
            {
              id: "rls-3-1",
              title: "SELECT: All authenticated users can view active tasks",
              description: "status = 'active' OR agent_id = auth.uid()",
              status: "pending",
              priority: "critical"
            },
            {
              id: "rls-3-2",
              title: "INSERT: Only agents and admins can create tasks",
              description: "Check user role = 'agent' OR 'admin'",
              status: "pending",
              priority: "critical"
            },
            {
              id: "rls-3-3",
              title: "UPDATE/DELETE: Only task owner or admin can modify",
              description: "agent_id = auth.uid() OR role = 'admin'",
              status: "pending",
              priority: "high"
            }
          ]
        },
        {
          id: "rls-4",
          title: "Submissions Table RLS Policies",
          description: "Users can view/create their submissions, agents can review, admins can see all",
          status: "pending",
          priority: "critical",
          subtasks: [
            {
              id: "rls-4-1",
              title: "SELECT: Users see own submissions, agents see submissions for their tasks, admins see all",
              description: "user_id = auth.uid() OR task.agent_id = auth.uid() OR role = 'admin'",
              status: "pending",
              priority: "critical"
            },
            {
              id: "rls-4-2",
              title: "INSERT: Users can submit to available tasks",
              description: "user_id = auth.uid() AND task.status = 'active'",
              status: "pending",
              priority: "critical"
            },
            {
              id: "rls-4-3",
              title: "UPDATE: Agents can review submissions, users can resubmit if revision requested",
              description: "Complex policy based on status and role",
              status: "pending",
              priority: "high"
            }
          ]
        },
        {
          id: "rls-5",
          title: "Wallets & Transactions RLS Policies",
          description: "Users can only access their own financial data",
          status: "pending",
          priority: "critical",
          subtasks: [
            {
              id: "rls-5-1",
              title: "SELECT on wallets: user_id = auth.uid() OR role = 'admin'",
              description: "Strict privacy for wallet balances",
              status: "pending",
              priority: "critical"
            },
            {
              id: "rls-5-2",
              title: "SELECT on transactions: user_id = auth.uid() OR role = 'admin'",
              description: "Users see only their transaction history",
              status: "pending",
              priority: "critical"
            },
            {
              id: "rls-5-3",
              title: "UPDATE/INSERT: Only server functions can modify wallets",
              description: "Use service role key for financial operations",
              status: "pending",
              priority: "critical"
            }
          ]
        },
        {
          id: "rls-6",
          title: "Notifications RLS Policies",
          description: "Users can only see their own notifications",
          status: "pending",
          priority: "medium",
          subtasks: [
            {
              id: "rls-6-1",
              title: "SELECT: user_id = auth.uid()",
              description: "Private notification feed per user",
              status: "pending",
              priority: "medium"
            },
            {
              id: "rls-6-2",
              title: "UPDATE: Users can mark own notifications as read",
              description: "user_id = auth.uid() AND column = 'is_read'",
              status: "pending",
              priority: "low"
            }
          ]
        }
      ]
    },
    {
      id: "edge-functions",
      title: "Edge Function API Routes",
      icon: Server,
      description: "Implement server-side business logic and API endpoints",
      items: [
        {
          id: "edge-1",
          title: "User Management Routes",
          description: "Handle user registration, profile updates, and role upgrades",
          status: "pending",
          priority: "critical",
          subtasks: [
            {
              id: "edge-1-1",
              title: "POST /make-server-83992acc/auth/signup - Register new user",
              description: "Create auth user, insert into users table, create wallet, send welcome notification",
              status: "pending",
              priority: "critical"
            },
            {
              id: "edge-1-2",
              title: "POST /make-server-83992acc/auth/verify-otp - Verify phone OTP",
              description: "Complete phone verification during registration",
              status: "pending",
              priority: "high"
            },
            {
              id: "edge-1-3",
              title: "GET /make-server-83992acc/users/profile - Get user profile",
              description: "Return full profile with wallet, referral stats",
              status: "pending",
              priority: "high"
            },
            {
              id: "edge-1-4",
              title: "PUT /make-server-83992acc/users/profile - Update profile",
              description: "Update user details, avatar, address, etc.",
              status: "pending",
              priority: "medium"
            },
            {
              id: "edge-1-5",
              title: "POST /make-server-83992acc/users/upgrade-to-agent - Upgrade user to agent",
              description: "Change role, require KYC approval",
              status: "pending",
              priority: "medium"
            }
          ]
        },
        {
          id: "edge-2",
          title: "Task Management Routes",
          description: "CRUD operations for tasks with validation",
          status: "pending",
          priority: "critical",
          subtasks: [
            {
              id: "edge-2-1",
              title: "GET /make-server-83992acc/tasks - List all active tasks",
              description: "Support filters: category, difficulty, price range, pagination",
              status: "pending",
              priority: "critical"
            },
            {
              id: "edge-2-2",
              title: "GET /make-server-83992acc/tasks/:id - Get task details",
              description: "Include agent info, submission count, user's submission status",
              status: "pending",
              priority: "high"
            },
            {
              id: "edge-2-3",
              title: "POST /make-server-83992acc/tasks - Create new task (agent only)",
              description: "Validate agent has sufficient balance, deduct task budget from wallet",
              status: "pending",
              priority: "critical"
            },
            {
              id: "edge-2-4",
              title: "PUT /make-server-83992acc/tasks/:id - Update task (agent/admin)",
              description: "Allow editing before any submissions",
              status: "pending",
              priority: "medium"
            },
            {
              id: "edge-2-5",
              title: "DELETE /make-server-83992acc/tasks/:id - Cancel task (agent/admin)",
              description: "Refund remaining budget to agent wallet",
              status: "pending",
              priority: "medium"
            }
          ]
        },
        {
          id: "edge-3",
          title: "Task Submission Routes",
          description: "Handle user task submissions and agent reviews",
          status: "pending",
          priority: "critical",
          subtasks: [
            {
              id: "edge-3-1",
              title: "POST /make-server-83992acc/submissions - Submit task proof",
              description: "Validate task has slots, user hasn't submitted before, upload proof to storage",
              status: "pending",
              priority: "critical"
            },
            {
              id: "edge-3-2",
              title: "GET /make-server-83992acc/submissions - List user's submissions",
              description: "Return submission history with task details and status",
              status: "pending",
              priority: "high"
            },
            {
              id: "edge-3-3",
              title: "GET /make-server-83992acc/agent/submissions - List submissions for agent's tasks",
              description: "Filter by status: pending, approved, rejected",
              status: "pending",
              priority: "high"
            },
            {
              id: "edge-3-4",
              title: "PUT /make-server-83992acc/submissions/:id/approve - Approve submission (agent/admin)",
              description: "Add earnings to user wallet, create transaction, trigger referral commissions, send notification",
              status: "pending",
              priority: "critical"
            },
            {
              id: "edge-3-5",
              title: "PUT /make-server-83992acc/submissions/:id/reject - Reject submission (agent/admin)",
              description: "Update status, send notification with reason, allow resubmission",
              status: "pending",
              priority: "high"
            }
          ]
        },
        {
          id: "edge-4",
          title: "Wallet & Transaction Routes",
          description: "Handle balance queries, deposits, withdrawals, and transaction history",
          status: "pending",
          priority: "critical",
          subtasks: [
            {
              id: "edge-4-1",
              title: "GET /make-server-83992acc/wallet - Get wallet balance",
              description: "Return USD/BDT balances, pending amounts, total earned/withdrawn",
              status: "pending",
              priority: "critical"
            },
            {
              id: "edge-4-2",
              title: "GET /make-server-83992acc/transactions - Get transaction history",
              description: "Support pagination, filters by type, date range",
              status: "pending",
              priority: "high"
            },
            {
              id: "edge-4-3",
              title: "POST /make-server-83992acc/agent/deposit - Agent deposit funds",
              description: "Record deposit, update wallet balance, create transaction",
              status: "pending",
              priority: "high"
            },
            {
              id: "edge-4-4",
              title: "POST /make-server-83992acc/withdraw - Request withdrawal",
              description: "Validate balance, create withdrawal request, move to pending, notify admin",
              status: "pending",
              priority: "high"
            },
            {
              id: "edge-4-5",
              title: "PUT /make-server-83992acc/admin/withdrawals/:id/process - Process withdrawal (admin)",
              description: "Mark completed/rejected, update wallet, create transaction, notify user",
              status: "pending",
              priority: "high"
            }
          ]
        },
        {
          id: "edge-5",
          title: "Referral System Routes",
          description: "Handle referral tracking and commission calculations",
          status: "pending",
          priority: "high",
          subtasks: [
            {
              id: "edge-5-1",
              title: "GET /make-server-83992acc/referrals - Get referral tree and stats",
              description: "Return L1, L2, L3 referrals with earnings breakdown",
              status: "pending",
              priority: "high"
            },
            {
              id: "edge-5-2",
              title: "POST /make-server-83992acc/referrals/calculate-commission - Calculate and credit commissions",
              description: "Triggered when task approved: L1=20%, L2=5%, L3=2% of task earnings",
              status: "pending",
              priority: "high"
            },
            {
              id: "edge-5-3",
              title: "GET /make-server-83992acc/users/:code - Validate referral code",
              description: "Check if code exists before signup",
              status: "pending",
              priority: "medium"
            }
          ]
        },
        {
          id: "edge-6",
          title: "Notification Routes",
          description: "Manage user notifications",
          status: "pending",
          priority: "medium",
          subtasks: [
            {
              id: "edge-6-1",
              title: "GET /make-server-83992acc/notifications - List user notifications",
              description: "Return unread count and recent notifications",
              status: "pending",
              priority: "medium"
            },
            {
              id: "edge-6-2",
              title: "PUT /make-server-83992acc/notifications/:id/read - Mark notification as read",
              description: "Update is_read flag",
              status: "pending",
              priority: "low"
            },
            {
              id: "edge-6-3",
              title: "POST /make-server-83992acc/notifications/send - Create notification (internal)",
              description: "Helper function to send notifications from other routes",
              status: "pending",
              priority: "medium"
            }
          ]
        },
        {
          id: "edge-7",
          title: "Admin Dashboard Routes",
          description: "Admin-only endpoints for platform management",
          status: "pending",
          priority: "medium",
          subtasks: [
            {
              id: "edge-7-1",
              title: "GET /make-server-83992acc/admin/stats - Get platform statistics",
              description: "Total users, tasks, earnings, withdrawals, etc.",
              status: "pending",
              priority: "medium"
            },
            {
              id: "edge-7-2",
              title: "GET /make-server-83992acc/admin/users - List all users with filters",
              description: "Support role, KYC status, date range filters",
              status: "pending",
              priority: "medium"
            },
            {
              id: "edge-7-3",
              title: "PUT /make-server-83992acc/admin/users/:id/kyc - Approve/reject KYC",
              description: "Update kyc_status, send notification",
              status: "pending",
              priority: "medium"
            },
            {
              id: "edge-7-4",
              title: "GET /make-server-83992acc/admin/withdrawals - List all withdrawal requests",
              description: "Filter by status: pending, processing, completed",
              status: "pending",
              priority: "medium"
            }
          ]
        }
      ]
    },
    {
      id: "storage",
      title: "Supabase Storage Buckets",
      icon: Upload,
      description: "Configure storage for file uploads (avatars, task proofs, KYC documents)",
      items: [
        {
          id: "storage-1",
          title: "Create Storage Buckets",
          description: "Set up private buckets for different file types",
          status: "pending",
          priority: "high",
          subtasks: [
            {
              id: "storage-1-1",
              title: "Create 'make-83992acc-avatars' bucket (public)",
              description: "Store user and agent profile pictures",
              status: "pending",
              priority: "high"
            },
            {
              id: "storage-1-2",
              title: "Create 'make-83992acc-task-proofs' bucket (private)",
              description: "Store task submission screenshots and files",
              status: "pending",
              priority: "high"
            },
            {
              id: "storage-1-3",
              title: "Create 'make-83992acc-kyc-documents' bucket (private)",
              description: "Store KYC verification documents (ID, selfies)",
              status: "pending",
              priority: "medium"
            }
          ]
        },
        {
          id: "storage-2",
          title: "Configure Storage Security Policies",
          description: "Set RLS policies on storage buckets",
          status: "pending",
          priority: "high",
          subtasks: [
            {
              id: "storage-2-1",
              title: "Avatars: Public read, authenticated insert, owner delete",
              description: "Users can upload their own avatar",
              status: "pending",
              priority: "medium"
            },
            {
              id: "storage-2-2",
              title: "Task proofs: Private, users upload own, agents/admins can read submissions for their tasks",
              description: "Strict access control for submission proofs",
              status: "pending",
              priority: "high"
            },
            {
              id: "storage-2-3",
              title: "KYC documents: Private, users upload own, admins can read for verification",
              description: "Highly sensitive data, admin-only access",
              status: "pending",
              priority: "high"
            }
          ]
        },
        {
          id: "storage-3",
          title: "Implement File Upload Endpoints",
          description: "Edge function routes for handling file uploads",
          status: "pending",
          priority: "high",
          subtasks: [
            {
              id: "storage-3-1",
              title: "POST /make-server-83992acc/upload/avatar - Upload profile picture",
              description: "Resize and optimize image, return public URL",
              status: "pending",
              priority: "medium"
            },
            {
              id: "storage-3-2",
              title: "POST /make-server-83992acc/upload/task-proof - Upload submission proof",
              description: "Validate file type, size, return signed URL",
              status: "pending",
              priority: "high"
            },
            {
              id: "storage-3-3",
              title: "POST /make-server-83992acc/upload/kyc - Upload KYC document",
              description: "Validate document type, store securely",
              status: "pending",
              priority: "medium"
            }
          ]
        }
      ]
    },
    {
      id: "realtime",
      title: "Real-time Subscriptions",
      icon: Zap,
      description: "Implement live updates for notifications, wallet changes, and task status",
      items: [
        {
          id: "realtime-1",
          title: "Enable Real-time on Tables",
          description: "Configure Postgres replication for real-time features",
          status: "pending",
          priority: "low",
          subtasks: [
            {
              id: "realtime-1-1",
              title: "Enable replication on notifications table",
              description: "For live notification updates",
              status: "pending",
              priority: "low"
            },
            {
              id: "realtime-1-2",
              title: "Enable replication on wallets table",
              description: "For live balance updates",
              status: "pending",
              priority: "low"
            },
            {
              id: "realtime-1-3",
              title: "Enable replication on task_submissions table",
              description: "For live submission status updates",
              status: "pending",
              priority: "low"
            }
          ]
        },
        {
          id: "realtime-2",
          title: "Implement Frontend Subscriptions",
          description: "Subscribe to real-time events in React components",
          status: "pending",
          priority: "low",
          subtasks: [
            {
              id: "realtime-2-1",
              title: "Subscribe to user notifications in NotificationsProvider",
              description: "Show toast when new notification arrives",
              status: "pending",
              priority: "low"
            },
            {
              id: "realtime-2-2",
              title: "Subscribe to wallet changes in WalletProvider",
              description: "Update balance without page refresh",
              status: "pending",
              priority: "low"
            },
            {
              id: "realtime-2-3",
              title: "Subscribe to submission status in TaskDetails page",
              description: "Show approval/rejection in real-time",
              status: "pending",
              priority: "low"
            }
          ]
        }
      ]
    },
    {
      id: "frontend",
      title: "Frontend Integration",
      icon: Code,
      description: "Replace mock data with real Supabase API calls",
      items: [
        {
          id: "frontend-1",
          title: "Create Supabase Client Singleton",
          description: "Set up authenticated Supabase client in frontend",
          status: "pending",
          priority: "critical",
          subtasks: [
            {
              id: "frontend-1-1",
              title: "Create utils/supabase/client.tsx with createClient",
              description: "Use projectId and publicAnonKey from info.tsx",
              status: "pending",
              priority: "critical"
            },
            {
              id: "frontend-1-2",
              title: "Create API helper utils/api.tsx with fetch wrapper",
              description: "Include Authorization header with access_token",
              status: "pending",
              priority: "critical"
            }
          ]
        },
        {
          id: "frontend-2",
          title: "Replace Auth Mock Data",
          description: "Wire real authentication flows",
          status: "pending",
          priority: "critical",
          subtasks: [
            {
              id: "frontend-2-1",
              title: "Update Login.tsx to call /auth/login or supabase.auth.signInWithPassword",
              description: "Store tokens, fetch user profile, redirect based on role",
              status: "pending",
              priority: "critical"
            },
            {
              id: "frontend-2-2",
              title: "Update Register.tsx to call /auth/signup with referral code",
              description: "Create user, send OTP, redirect to verification",
              status: "pending",
              priority: "critical"
            },
            {
              id: "frontend-2-3",
              title: "Update OTPVerification.tsx to call /auth/verify-otp",
              description: "Complete phone verification",
              status: "pending",
              priority: "high"
            },
            {
              id: "frontend-2-4",
              title: "Implement session check on App.tsx mount",
              description: "Use getSession() to restore logged-in state",
              status: "pending",
              priority: "critical"
            }
          ]
        },
        {
          id: "frontend-3",
          title: "Replace Task Data with API Calls",
          description: "Fetch real tasks from database",
          status: "pending",
          priority: "critical",
          subtasks: [
            {
              id: "frontend-3-1",
              title: "Update UserTasks.tsx to fetch from GET /tasks",
              description: "Support filtering and pagination",
              status: "pending",
              priority: "critical"
            },
            {
              id: "frontend-3-2",
              title: "Update TaskDetails.tsx to fetch from GET /tasks/:id",
              description: "Show real task details and submission form",
              status: "pending",
              priority: "high"
            },
            {
              id: "frontend-3-3",
              title: "Update CreateTask.tsx to POST /tasks with validation",
              description: "Check agent balance before creating task",
              status: "pending",
              priority: "high"
            },
            {
              id: "frontend-3-4",
              title: "Update AgentTaskList.tsx to fetch agent's tasks",
              description: "Show tasks created by current agent",
              status: "pending",
              priority: "medium"
            }
          ]
        },
        {
          id: "frontend-4",
          title: "Replace Wallet Data with API Calls",
          description: "Fetch real wallet balances and transactions",
          status: "pending",
          priority: "critical",
          subtasks: [
            {
              id: "frontend-4-1",
              title: "Update UserWallet.tsx to fetch from GET /wallet",
              description: "Display real USD/BDT balances",
              status: "pending",
              priority: "critical"
            },
            {
              id: "frontend-4-2",
              title: "Update UserEarnings.tsx to fetch from GET /transactions?type=task_earning",
              description: "Show real earning history",
              status: "pending",
              priority: "high"
            },
            {
              id: "frontend-4-3",
              title: "Update UserWithdraw.tsx to POST /withdraw",
              description: "Create real withdrawal requests",
              status: "pending",
              priority: "high"
            },
            {
              id: "frontend-4-4",
              title: "Update AgentDeposit.tsx to POST /agent/deposit",
              description: "Record agent deposits",
              status: "pending",
              priority: "medium"
            }
          ]
        },
        {
          id: "frontend-5",
          title: "Replace Submission Data with API Calls",
          description: "Fetch real task submissions and reviews",
          status: "pending",
          priority: "critical",
          subtasks: [
            {
              id: "frontend-5-1",
              title: "Update UserActivity.tsx to fetch from GET /submissions",
              description: "Show user's submission history",
              status: "pending",
              priority: "high"
            },
            {
              id: "frontend-5-2",
              title: "Update AgentReviews.tsx to fetch from GET /agent/submissions",
              description: "Show pending submissions for review",
              status: "pending",
              priority: "high"
            },
            {
              id: "frontend-5-3",
              title: "Implement submission approve/reject actions",
              description: "Call PUT /submissions/:id/approve or /reject",
              status: "pending",
              priority: "high"
            }
          ]
        },
        {
          id: "frontend-6",
          title: "Replace Referral Data with API Calls",
          description: "Fetch real referral tree and commissions",
          status: "pending",
          priority: "high",
          subtasks: [
            {
              id: "frontend-6-1",
              title: "Update UserReferral.tsx to fetch from GET /referrals",
              description: "Show L1, L2, L3 referrals with earnings",
              status: "pending",
              priority: "high"
            }
          ]
        },
        {
          id: "frontend-7",
          title: "Replace Notification Data with API Calls",
          description: "Fetch real notifications",
          status: "pending",
          priority: "medium",
          subtasks: [
            {
              id: "frontend-7-1",
              title: "Update UserNotifications.tsx to fetch from GET /notifications",
              description: "Display real notification feed",
              status: "pending",
              priority: "medium"
            },
            {
              id: "frontend-7-2",
              title: "Update TopBar notification badge with real unread count",
              description: "Show actual unread notifications",
              status: "pending",
              priority: "low"
            }
          ]
        },
        {
          id: "frontend-8",
          title: "Replace Admin Dashboard Data",
          description: "Fetch real platform statistics and user management data",
          status: "pending",
          priority: "medium",
          subtasks: [
            {
              id: "frontend-8-1",
              title: "Update AdminHome.tsx to fetch from GET /admin/stats",
              description: "Show real platform metrics",
              status: "pending",
              priority: "medium"
            },
            {
              id: "frontend-8-2",
              title: "Update AdminUsers.tsx to fetch from GET /admin/users",
              description: "List all users with filters",
              status: "pending",
              priority: "medium"
            },
            {
              id: "frontend-8-3",
              title: "Update AdminWithdrawals.tsx to fetch from GET /admin/withdrawals",
              description: "Show pending withdrawal requests",
              status: "pending",
              priority: "medium"
            }
          ]
        },
        {
          id: "frontend-9",
          title: "Implement File Upload UI",
          description: "Add file upload components for avatars, proofs, KYC",
          status: "pending",
          priority: "medium",
          subtasks: [
            {
              id: "frontend-9-1",
              title: "Create FileUpload component with drag-and-drop",
              description: "Reusable component for all file uploads",
              status: "pending",
              priority: "medium"
            },
            {
              id: "frontend-9-2",
              title: "Add avatar upload to UserProfile.tsx",
              description: "Upload and preview profile picture",
              status: "pending",
              priority: "low"
            },
            {
              id: "frontend-9-3",
              title: "Add proof upload to TaskDetails submission form",
              description: "Upload screenshot or file as task proof",
              status: "pending",
              priority: "high"
            },
            {
              id: "frontend-9-4",
              title: "Add document upload to KYCForm.tsx",
              description: "Upload ID and selfie for verification",
              status: "pending",
              priority: "medium"
            }
          ]
        }
      ]
    },
    {
      id: "testing",
      title: "Testing & Validation",
      icon: TestTube,
      description: "Test all integration points and validate data integrity",
      items: [
        {
          id: "testing-1",
          title: "Test Authentication Flows",
          description: "Validate login, registration, OTP, role-based access",
          status: "pending",
          priority: "critical",
          subtasks: [
            {
              id: "testing-1-1",
              title: "Test user registration with referral code",
              description: "Verify user created, wallet initialized, referral linked",
              status: "pending",
              priority: "critical"
            },
            {
              id: "testing-1-2",
              title: "Test login with email/password and phone/OTP",
              description: "Verify tokens stored, user data loaded",
              status: "pending",
              priority: "critical"
            },
            {
              id: "testing-1-3",
              title: "Test role-based route protection",
              description: "Verify users can't access agent/admin pages",
              status: "pending",
              priority: "high"
            },
            {
              id: "testing-1-4",
              title: "Test session persistence and refresh",
              description: "Verify auto-refresh and logout on expiration",
              status: "pending",
              priority: "high"
            }
          ]
        },
        {
          id: "testing-2",
          title: "Test Task Lifecycle",
          description: "Create, submit, review, and complete tasks end-to-end",
          status: "pending",
          priority: "critical",
          subtasks: [
            {
              id: "testing-2-1",
              title: "Test agent creates task with budget deduction",
              description: "Verify wallet balance decreases, task appears in listings",
              status: "pending",
              priority: "critical"
            },
            {
              id: "testing-2-2",
              title: "Test user submits task proof",
              description: "Verify submission recorded, slot decremented, status = pending",
              status: "pending",
              priority: "critical"
            },
            {
              id: "testing-2-3",
              title: "Test agent approves submission",
              description: "Verify user wallet credited, referral commissions calculated, notification sent",
              status: "pending",
              priority: "critical"
            },
            {
              id: "testing-2-4",
              title: "Test agent rejects submission with reason",
              description: "Verify status updated, notification sent, user can resubmit",
              status: "pending",
              priority: "high"
            }
          ]
        },
        {
          id: "testing-3",
          title: "Test Financial Operations",
          description: "Validate wallet balances, transactions, deposits, withdrawals",
          status: "pending",
          priority: "critical",
          subtasks: [
            {
              id: "testing-3-1",
              title: "Test dual currency balance tracking (USD/BDT with 1:120 rate)",
              description: "Verify conversions are accurate",
              status: "pending",
              priority: "high"
            },
            {
              id: "testing-3-2",
              title: "Test withdrawal request and admin approval flow",
              description: "Verify pending balance deducted, admin processes, final balance updated",
              status: "pending",
              priority: "critical"
            },
            {
              id: "testing-3-3",
              title: "Test agent deposit and task funding",
              description: "Verify deposit credited, can fund new tasks",
              status: "pending",
              priority: "high"
            },
            {
              id: "testing-3-4",
              title: "Test transaction history accuracy",
              description: "Verify all operations create correct transaction records",
              status: "pending",
              priority: "medium"
            }
          ]
        },
        {
          id: "testing-4",
          title: "Test Referral Commission System",
          description: "Validate multi-level referral tracking and payouts",
          status: "pending",
          priority: "high",
          subtasks: [
            {
              id: "testing-4-1",
              title: "Test L1 referral commission (20%)",
              description: "Create user A referring B, B earns $10, A gets $2",
              status: "pending",
              priority: "high"
            },
            {
              id: "testing-4-2",
              title: "Test L2 referral commission (5%)",
              description: "A refers B, B refers C, C earns $10, B gets $2, A gets $0.50",
              status: "pending",
              priority: "high"
            },
            {
              id: "testing-4-3",
              title: "Test L3 referral commission (2%)",
              description: "A→B→C→D, D earns $10, C gets $2, B gets $0.50, A gets $0.20",
              status: "pending",
              priority: "high"
            },
            {
              id: "testing-4-4",
              title: "Test referral tree display in UserReferral page",
              description: "Verify accurate counts and earnings per level",
              status: "pending",
              priority: "medium"
            }
          ]
        },
        {
          id: "testing-5",
          title: "Test RLS Policies",
          description: "Validate row-level security prevents unauthorized access",
          status: "pending",
          priority: "critical",
          subtasks: [
            {
              id: "testing-5-1",
              title: "Test users cannot access other users' wallets",
              description: "Try fetching wallet with different user token",
              status: "pending",
              priority: "critical"
            },
            {
              id: "testing-5-2",
              title: "Test agents can only review submissions for their own tasks",
              description: "Verify agent B cannot approve submissions for agent A's tasks",
              status: "pending",
              priority: "critical"
            },
            {
              id: "testing-5-3",
              title: "Test users cannot view other users' notifications",
              description: "Verify notification feed is private",
              status: "pending",
              priority: "high"
            },
            {
              id: "testing-5-4",
              title: "Test admin can access all data",
              description: "Verify admin role bypasses user-level restrictions",
              status: "pending",
              priority: "high"
            }
          ]
        },
        {
          id: "testing-6",
          title: "Test File Upload & Storage",
          description: "Validate file uploads and storage access controls",
          status: "pending",
          priority: "medium",
          subtasks: [
            {
              id: "testing-6-1",
              title: "Test avatar upload and public access",
              description: "Verify uploaded avatar is publicly accessible",
              status: "pending",
              priority: "low"
            },
            {
              id: "testing-6-2",
              title: "Test task proof upload and private access",
              description: "Verify only agent and user can view submission proof",
              status: "pending",
              priority: "medium"
            },
            {
              id: "testing-6-3",
              title: "Test KYC document upload and admin-only access",
              description: "Verify only admins can view KYC documents",
              status: "pending",
              priority: "medium"
            }
          ]
        },
        {
          id: "testing-7",
          title: "Performance & Edge Cases",
          description: "Test system under load and edge conditions",
          status: "pending",
          priority: "low",
          subtasks: [
            {
              id: "testing-7-1",
              title: "Test pagination on large task/user lists",
              description: "Verify performance with 1000+ tasks",
              status: "pending",
              priority: "low"
            },
            {
              id: "testing-7-2",
              title: "Test concurrent task submissions",
              description: "Verify slot decrements are atomic (no race conditions)",
              status: "pending",
              priority: "medium"
            },
            {
              id: "testing-7-3",
              title: "Test negative balance prevention",
              description: "Verify withdrawals fail if balance insufficient",
              status: "pending",
              priority: "medium"
            },
            {
              id: "testing-7-4",
              title: "Test expired task cleanup",
              description: "Verify expired tasks are hidden, refunds processed",
              status: "pending",
              priority: "low"
            }
          ]
        }
      ]
    }
  ];

  const getStatusIcon = (status: TodoItem["status"]) => {
    switch (status) {
      case "completed":
        return <CheckCircle2 className="w-5 h-5 text-emerald-500" />;
      case "in-progress":
        return <Circle className="w-5 h-5 text-blue-500 fill-blue-500/20" />;
      case "blocked":
        return <AlertCircle className="w-5 h-5 text-red-500" />;
      default:
        return <Circle className="w-5 h-5 text-slate-400" />;
    }
  };

  const getStatusColor = (status: TodoItem["status"]) => {
    switch (status) {
      case "completed":
        return "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400";
      case "in-progress":
        return "bg-blue-500/10 text-blue-600 dark:text-blue-400";
      case "blocked":
        return "bg-red-500/10 text-red-600 dark:text-red-400";
      default:
        return "bg-slate-500/10 text-slate-600 dark:text-slate-400";
    }
  };

  const getPriorityColor = (priority: TodoItem["priority"]) => {
    switch (priority) {
      case "critical":
        return "bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/20";
      case "high":
        return "bg-orange-500/10 text-orange-600 dark:text-orange-400 border-orange-500/20";
      case "medium":
        return "bg-yellow-500/10 text-yellow-600 dark:text-yellow-400 border-yellow-500/20";
      default:
        return "bg-slate-500/10 text-slate-600 dark:text-slate-400 border-slate-500/20";
    }
  };

  const getCategoryProgress = (items: TodoItem[]) => {
    let total = 0;
    let completed = 0;

    const countItems = (item: TodoItem) => {
      if (item.subtasks && item.subtasks.length > 0) {
        item.subtasks.forEach(countItems);
      } else {
        total++;
        if (item.status === "completed") completed++;
      }
    };

    items.forEach(countItems);
    return { total, completed, percentage: total > 0 ? Math.round((completed / total) * 100) : 0 };
  };

  const renderTodoItem = (item: TodoItem, depth: number = 0) => {
    const hasSubtasks = item.subtasks && item.subtasks.length > 0;
    const isExpanded = expandedItems.has(item.id);

    return (
      <div key={item.id} className={`${depth > 0 ? "ml-6 mt-2" : "mt-3"}`}>
        <div className="flex items-start gap-3 p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 hover:border-blue-500/30 transition-colors">
          <button
            onClick={() => hasSubtasks && toggleItem(item.id)}
            className="flex-shrink-0 mt-0.5"
          >
            {hasSubtasks ? (
              isExpanded ? (
                <ChevronDown className="w-4 h-4 text-slate-500" />
              ) : (
                <ChevronRight className="w-4 h-4 text-slate-500" />
              )
            ) : (
              <div className="w-4 h-4" />
            )}
          </button>

          {getStatusIcon(item.status)}

          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-3 mb-1">
              <h4 className="font-medium text-slate-900 dark:text-slate-100">{item.title}</h4>
              <div className="flex items-center gap-2 flex-shrink-0">
                <span className={`px-2 py-0.5 rounded text-xs font-medium border ${getPriorityColor(item.priority)}`}>
                  {item.priority}
                </span>
                <span className={`px-2 py-0.5 rounded text-xs font-medium ${getStatusColor(item.status)}`}>
                  {item.status}
                </span>
              </div>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-400">{item.description}</p>
          </div>
        </div>

        {hasSubtasks && isExpanded && (
          <div className="mt-2">
            {item.subtasks!.map(subtask => renderTodoItem(subtask, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  const overallProgress = (() => {
    let total = 0;
    let completed = 0;
    categories.forEach(cat => {
      const progress = getCategoryProgress(cat.items);
      total += progress.total;
      completed += progress.completed;
    });
    return { total, completed, percentage: total > 0 ? Math.round((completed / total) * 100) : 0 };
  })();

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900 py-8 px-4">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="bg-gradient-to-r from-blue-600 to-emerald-600 rounded-2xl p-8 mb-8 text-white">
          <div className="flex items-start justify-between mb-6">
            <div>
              <h1 className="text-3xl font-bold mb-2">TaskCare Supabase Integration TODO</h1>
              <p className="text-blue-100">Complete deployment roadmap for production backend</p>
            </div>
            <div className="text-right">
              <div className="text-5xl font-bold">{overallProgress.percentage}%</div>
              <div className="text-sm text-blue-100">{overallProgress.completed} of {overallProgress.total} tasks</div>
            </div>
          </div>

          {/* Overall Progress Bar */}
          <div className="bg-white/20 rounded-full h-4 overflow-hidden">
            <div
              className="bg-white h-full rounded-full transition-all duration-500"
              style={{ width: `${overallProgress.percentage}%` }}
            />
          </div>
        </div>

        {/* Categories */}
        <div className="space-y-6">
          {categories.map(category => {
            const Icon = category.icon;
            const isExpanded = expandedCategories.has(category.id);
            const progress = getCategoryProgress(category.items);

            return (
              <div key={category.id} className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
                <button
                  onClick={() => toggleCategory(category.id)}
                  className="w-full p-6 flex items-center gap-4 hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors"
                >
                  <div className="flex-shrink-0 w-12 h-12 rounded-lg bg-gradient-to-br from-blue-500 to-emerald-500 flex items-center justify-center">
                    <Icon className="w-6 h-6 text-white" />
                  </div>

                  <div className="flex-1 text-left">
                    <div className="flex items-center gap-3 mb-1">
                      <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">{category.title}</h2>
                      <span className="text-sm font-medium text-slate-500">
                        {progress.completed}/{progress.total} completed
                      </span>
                    </div>
                    <p className="text-sm text-slate-600 dark:text-slate-400">{category.description}</p>

                    {/* Category Progress Bar */}
                    <div className="mt-3 bg-slate-200 dark:bg-slate-700 rounded-full h-2 overflow-hidden">
                      <div
                        className="bg-gradient-to-r from-blue-500 to-emerald-500 h-full rounded-full transition-all duration-500"
                        style={{ width: `${progress.percentage}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex-shrink-0">
                    {isExpanded ? (
                      <ChevronDown className="w-6 h-6 text-slate-400" />
                    ) : (
                      <ChevronRight className="w-6 h-6 text-slate-400" />
                    )}
                  </div>
                </button>

                {isExpanded && (
                  <div className="px-6 pb-6 border-t border-slate-200 dark:border-slate-700">
                    {category.items.map(item => renderTodoItem(item))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="mt-8 text-center text-sm text-slate-500 dark:text-slate-400">
          <p>Project ID: zrkulovinrubcegrnxwv</p>
          <p className="mt-1">Dashboard: <a href="https://supabase.com/dashboard/project/zrkulovinrubcegrnxwv" target="_blank" rel="noopener noreferrer" className="text-blue-600 dark:text-blue-400 hover:underline">supabase.com/dashboard/project/zrkulovinrubcegrnxwv</a></p>
        </div>
      </div>
    </div>
  );
}
