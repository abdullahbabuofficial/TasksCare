import { Toaster } from "sonner";
import { Loader2 } from "lucide-react";
import { AuthProvider, useAuth } from "@/auth/AuthProvider";
import { LoginPage } from "@/auth/LoginPage";
import { NotConsultant } from "@/components/NotConsultant";
import { DeskShell } from "@/components/DeskShell";
import { InboxPage } from "@/pages/InboxPage";
import { TicketPage } from "@/pages/TicketPage";
import { EmptyTicketState } from "@/components/EmptyTicketState";
import { useDeskTicketUrlSync } from "@/hooks/useDeskTicketUrlSync";

function Gate() {
  const { session, profile, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-400">
        <Loader2 className="w-5 h-5 animate-spin mr-2" /> Loading…
      </div>
    );
  }

  if (!session) return <LoginPage />;
  if (!profile) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-400">
        <Loader2 className="w-5 h-5 animate-spin mr-2" /> Loading profile…
      </div>
    );
  }
  if (profile.role !== "consultant" && profile.role !== "admin") {
    return <NotConsultant />;
  }

  return <Desk />;
}

function Desk() {
  const [ticketId, setTicketId] = useDeskTicketUrlSync();
  return (
    <DeskShell>
      <InboxPage selectedId={ticketId} onSelect={setTicketId} />
      {ticketId ? <TicketPage ticketId={ticketId} /> : <EmptyTicketState />}
    </DeskShell>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Gate />
      <Toaster
        theme="dark"
        position="top-right"
        toastOptions={{
          style: { background: "#0f172a", color: "#e2e8f0", border: "1px solid #1e293b" },
        }}
      />
    </AuthProvider>
  );
}
