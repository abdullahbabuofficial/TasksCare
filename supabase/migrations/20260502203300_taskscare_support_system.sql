-- Create support_tickets table
CREATE TABLE support_tickets (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    subject text NOT NULL,
    category text,
    priority text DEFAULT 'normal' NOT NULL,
    status text DEFAULT 'open' NOT NULL,
    source text DEFAULT 'app' NOT NULL,
    assignee_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    last_message_at timestamptz DEFAULT now() NOT NULL
);

-- Add indexes for performance
CREATE INDEX idx_support_tickets_assignee_status ON support_tickets(assignee_id, status);
CREATE INDEX idx_support_tickets_user_updated ON support_tickets(user_id, updated_at DESC);

-- Enable Row Level Security for support_tickets
ALTER TABLE support_tickets ENABLE ROW LEVEL SECURITY;

-- Policy for users to view and create their own tickets
CREATE POLICY "Users can create support tickets." ON support_tickets FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can view their own support tickets." ON support_tickets FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can update their own support tickets (limited)." ON support_tickets FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id AND status IN ('pending_user', 'open'));

-- Create support_messages table
CREATE TABLE support_messages (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    ticket_id uuid REFERENCES support_tickets(id) ON DELETE CASCADE NOT NULL,
    author_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
    author_role text NOT NULL, -- 'user', 'consultant', 'system'
    body text NOT NULL,
    internal boolean DEFAULT FALSE NOT NULL, -- true for consultant-only notes
    created_at timestamptz DEFAULT now() NOT NULL
);

-- Add index for performance
CREATE INDEX idx_support_messages_ticket_created ON support_messages(ticket_id, created_at);

-- Enable Row Level Security for support_messages
ALTER TABLE support_messages ENABLE ROW LEVEL SECURITY;

-- Policy for users to view and insert their own messages
CREATE POLICY "Users can insert messages on their own tickets." ON support_messages FOR INSERT WITH CHECK (auth.uid() = (SELECT user_id FROM support_tickets WHERE id = ticket_id) AND author_id = auth.uid() AND internal IS FALSE);
CREATE POLICY "Users can view messages on their own tickets." ON support_messages FOR SELECT USING (auth.uid() = (SELECT user_id FROM support_tickets WHERE id = ticket_id));

-- Add policies for consultants
-- Consultants can view all tickets assigned to them or unassigned tickets
CREATE POLICY "Consultants can view assigned and unassigned tickets." ON support_tickets FOR SELECT USING (
    auth.role() = 'authenticated' AND (
        (SELECT role FROM profiles WHERE id = auth.uid()) = 'consultant' AND
        (assignee_id = auth.uid() OR assignee_id IS NULL)
    )
);

-- Consultants can update assigned and unassigned tickets (assign themselves, change status)
CREATE POLICY "Consultants can update assigned and unassigned tickets." ON support_tickets FOR UPDATE USING (
    auth.role() = 'authenticated' AND (
        (SELECT role FROM profiles WHERE id = auth.uid()) = 'consultant' AND
        (assignee_id = auth.uid() OR assignee_id IS NULL)
    )
) WITH CHECK (
    auth.role() = 'authenticated' AND (
        (SELECT role FROM profiles WHERE id = auth.uid()) = 'consultant'
    )
);

-- Consultants can insert messages on tickets they can view
CREATE POLICY "Consultants can insert messages on visible tickets." ON support_messages FOR INSERT WITH CHECK (
    auth.role() = 'authenticated' AND (
        (SELECT role FROM profiles WHERE id = auth.uid()) = 'consultant' AND
        (ticket_id IN (SELECT id FROM support_tickets WHERE assignee_id = auth.uid() OR assignee_id IS NULL)) AND
        (author_id = auth.uid() AND author_role = 'consultant')
    )
);

-- Consultants can view all messages on tickets they can view (including internal)
CREATE POLICY "Consultants can view all messages on visible tickets." ON support_messages FOR SELECT USING (
    auth.role() = 'authenticated' AND (
        (SELECT role FROM profiles WHERE id = auth.uid()) = 'consultant' AND
        (ticket_id IN (SELECT id FROM support_tickets WHERE assignee_id = auth.uid() OR assignee_id IS NULL))
    )
);


-- Policies for admins
CREATE POLICY "Admins can manage support tickets." ON support_tickets FOR ALL USING ((SELECT role FROM profiles WHERE id = auth.uid()) = 'admin');
CREATE POLICY "Admins can manage support messages." ON support_messages FOR ALL USING ((SELECT role FROM profiles WHERE id = auth.uid()) = 'admin');


-- Enable Realtime for tables (optional, but good for chat)
ALTER PUBLICATION supabase_realtime ADD TABLE support_tickets;
ALTER PUBLICATION supabase_realtime ADD TABLE support_messages;
