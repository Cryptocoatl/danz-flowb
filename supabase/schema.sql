-- DANZ Missions Platform Database Schema
-- Compatible with Supabase (PostgreSQL)

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================
-- USERS TABLE
-- ============================================
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    privy_user_id VARCHAR(255) UNIQUE NOT NULL,
    email VARCHAR(255),
    username VARCHAR(100),
    avatar_url TEXT,
    points INTEGER DEFAULT 0,
    level INTEGER DEFAULT 1,
    encrypted_data TEXT, -- For ZK-ready encrypted user data
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_users_privy_id ON users(privy_user_id);
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_points ON users(points DESC);

-- ============================================
-- WALLETS TABLE
-- ============================================
CREATE TABLE wallets (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    chain VARCHAR(20) NOT NULL CHECK (chain IN ('evm', 'solana', 'ton')),
    address VARCHAR(255) NOT NULL,
    provider VARCHAR(100) NOT NULL,
    is_primary BOOLEAN DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(user_id, chain, address)
);

CREATE INDEX idx_wallets_user ON wallets(user_id);
CREATE INDEX idx_wallets_address ON wallets(address);
CREATE INDEX idx_wallets_chain ON wallets(chain);

-- ============================================
-- MISSIONS TABLE
-- ============================================
CREATE TABLE missions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    title VARCHAR(255) NOT NULL,
    description TEXT,
    xp_reward INTEGER NOT NULL DEFAULT 0,
    mission_type VARCHAR(50) NOT NULL CHECK (mission_type IN ('checkin', 'social', 'wallet', 'triad')),
    requirements JSONB NOT NULL DEFAULT '{}',
    start_date TIMESTAMP WITH TIME ZONE,
    end_date TIMESTAMP WITH TIME ZONE,
    max_completions INTEGER,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_missions_active ON missions(is_active);
CREATE INDEX idx_missions_type ON missions(mission_type);
CREATE INDEX idx_missions_dates ON missions(start_date, end_date);

-- ============================================
-- USER MISSIONS TABLE
-- ============================================
CREATE TABLE user_missions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    mission_id UUID NOT NULL REFERENCES missions(id) ON DELETE CASCADE,
    status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed', 'failed')),
    progress INTEGER DEFAULT 0,
    completed_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(user_id, mission_id)
);

CREATE INDEX idx_user_missions_user ON user_missions(user_id);
CREATE INDEX idx_user_missions_mission ON user_missions(mission_id);
CREATE INDEX idx_user_missions_status ON user_missions(status);

-- ============================================
-- TRIADS TABLE
-- ============================================
CREATE TABLE triads (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(255) NOT NULL,
    mission_id UUID REFERENCES missions(id) ON DELETE SET NULL,
    total_xp INTEGER DEFAULT 0,
    status VARCHAR(20) NOT NULL DEFAULT 'forming' CHECK (status IN ('forming', 'active', 'completed')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_triads_status ON triads(status);
CREATE INDEX idx_triads_mission ON triads(mission_id);

-- ============================================
-- TRIAD MEMBERS TABLE
-- ============================================
CREATE TABLE triad_members (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    triad_id UUID NOT NULL REFERENCES triads(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role VARCHAR(20) NOT NULL DEFAULT 'member' CHECK (role IN ('leader', 'member')),
    joined_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(triad_id, user_id)
);

CREATE INDEX idx_triad_members_triad ON triad_members(triad_id);
CREATE INDEX idx_triad_members_user ON triad_members(user_id);

-- ============================================
-- REWARDS TABLE
-- ============================================
CREATE TABLE rewards (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    title VARCHAR(255) NOT NULL,
    description TEXT,
    xp_cost INTEGER NOT NULL,
    reward_type VARCHAR(50) NOT NULL CHECK (reward_type IN ('digital', 'physical', 'experience')),
    quantity_available INTEGER,
    image_url TEXT,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_rewards_active ON rewards(is_active);
CREATE INDEX idx_rewards_cost ON rewards(xp_cost);

-- ============================================
-- REDEMPTIONS TABLE
-- ============================================
CREATE TABLE redemptions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reward_id UUID NOT NULL REFERENCES rewards(id) ON DELETE CASCADE,
    xp_spent INTEGER NOT NULL,
    redemption_code VARCHAR(100) UNIQUE NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'claimed', 'expired')),
    redeemed_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_redemptions_user ON redemptions(user_id);
CREATE INDEX idx_redemptions_reward ON redemptions(reward_id);
CREATE INDEX idx_redemptions_code ON redemptions(redemption_code);
CREATE INDEX idx_redemptions_status ON redemptions(status);

-- ============================================
-- ATTESTATIONS TABLE (ZK-Ready)
-- ============================================
CREATE TABLE attestations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    mission_id UUID REFERENCES missions(id) ON DELETE SET NULL,
    user_hash VARCHAR(255) NOT NULL, -- Hashed user identifier for privacy
    attestation_type VARCHAR(50) NOT NULL CHECK (attestation_type IN ('mission_complete', 'triad_formed', 'reward_claimed')),
    data_hash VARCHAR(255) NOT NULL, -- Hash of the attestation data
    signature TEXT, -- Optional cryptographic signature
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_attestations_user ON attestations(user_id);
CREATE INDEX idx_attestations_user_hash ON attestations(user_hash);
CREATE INDEX idx_attestations_type ON attestations(attestation_type);

-- ============================================
-- SOCIAL EVENTS TABLE
-- ============================================
CREATE TABLE social_events (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    platform VARCHAR(50) NOT NULL CHECK (platform IN ('twitter', 'instagram', 'tiktok')),
    event_type VARCHAR(50) NOT NULL CHECK (event_type IN ('post', 'like', 'share', 'mention')),
    external_id VARCHAR(255) NOT NULL,
    content_hash VARCHAR(255) NOT NULL, -- Hashed content for privacy
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(platform, external_id)
);

CREATE INDEX idx_social_events_user ON social_events(user_id);
CREATE INDEX idx_social_events_platform ON social_events(platform);
CREATE INDEX idx_social_events_type ON social_events(event_type);

-- ============================================
-- WALLET EVENTS TABLE
-- ============================================
CREATE TABLE wallet_events (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    wallet_id UUID NOT NULL REFERENCES wallets(id) ON DELETE CASCADE,
    chain VARCHAR(20) NOT NULL CHECK (chain IN ('evm', 'solana', 'ton')),
    event_type VARCHAR(50) NOT NULL CHECK (event_type IN ('transfer', 'swap', 'mint', 'interaction')),
    tx_hash VARCHAR(255) NOT NULL,
    from_address VARCHAR(255) NOT NULL,
    to_address VARCHAR(255) NOT NULL,
    amount VARCHAR(100),
    token_address VARCHAR(255),
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(chain, tx_hash)
);

CREATE INDEX idx_wallet_events_user ON wallet_events(user_id);
CREATE INDEX idx_wallet_events_wallet ON wallet_events(wallet_id);
CREATE INDEX idx_wallet_events_chain ON wallet_events(chain);
CREATE INDEX idx_wallet_events_type ON wallet_events(event_type);

-- ============================================
-- FLOWB MESSAGES TABLE
-- ============================================
CREATE TABLE flowb_messages (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    message_type VARCHAR(50) NOT NULL CHECK (message_type IN ('onboarding', 'reminder', 'suggestion', 'notification')),
    content TEXT NOT NULL,
    action_type VARCHAR(50),
    action_data JSONB DEFAULT '{}',
    is_read BOOLEAN DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_flowb_messages_user ON flowb_messages(user_id);
CREATE INDEX idx_flowb_messages_type ON flowb_messages(message_type);
CREATE INDEX idx_flowb_messages_read ON flowb_messages(is_read);

-- ============================================
-- NOTIFICATIONS TABLE
-- ============================================
CREATE TABLE notifications (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    channel VARCHAR(20) NOT NULL CHECK (channel IN ('telegram', 'email', 'whatsapp', 'push')),
    title VARCHAR(255) NOT NULL,
    body TEXT NOT NULL,
    data JSONB DEFAULT '{}',
    status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed')),
    sent_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_notifications_user ON notifications(user_id);
CREATE INDEX idx_notifications_status ON notifications(status);
CREATE INDEX idx_notifications_channel ON notifications(channel);

-- ============================================
-- FUNCTIONS AND TRIGGERS
-- ============================================

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger for users table
CREATE TRIGGER users_updated_at
    BEFORE UPDATE ON users
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at();

-- Function to update user level based on points
CREATE OR REPLACE FUNCTION update_user_level()
RETURNS TRIGGER AS $$
BEGIN
    NEW.level = GREATEST(1, FLOOR(NEW.points / 1000) + 1);
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to auto-update level
CREATE TRIGGER users_level_update
    BEFORE UPDATE OF points ON users
    FOR EACH ROW
    EXECUTE FUNCTION update_user_level();

-- Function to activate triad when 3 members join
CREATE OR REPLACE FUNCTION check_triad_activation()
RETURNS TRIGGER AS $$
DECLARE
    member_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO member_count
    FROM triad_members
    WHERE triad_id = NEW.triad_id;

    IF member_count >= 3 THEN
        UPDATE triads
        SET status = 'active'
        WHERE id = NEW.triad_id AND status = 'forming';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger for triad activation
CREATE TRIGGER triad_member_added
    AFTER INSERT ON triad_members
    FOR EACH ROW
    EXECUTE FUNCTION check_triad_activation();

-- Function to decrement reward quantity on redemption
CREATE OR REPLACE FUNCTION decrement_reward_quantity()
RETURNS TRIGGER AS $$
BEGIN
    UPDATE rewards
    SET quantity_available = quantity_available - 1
    WHERE id = NEW.reward_id AND quantity_available IS NOT NULL AND quantity_available > 0;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger for reward quantity
CREATE TRIGGER redemption_created
    AFTER INSERT ON redemptions
    FOR EACH ROW
    EXECUTE FUNCTION decrement_reward_quantity();

-- ============================================
-- ROW LEVEL SECURITY POLICIES
-- ============================================

-- Enable RLS on all tables
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_missions ENABLE ROW LEVEL SECURITY;
ALTER TABLE triad_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE redemptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE social_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE wallet_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE flowb_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

-- Users can read and update their own data
CREATE POLICY "Users can view own profile"
    ON users FOR SELECT
    USING (true); -- Public profiles

CREATE POLICY "Users can update own profile"
    ON users FOR UPDATE
    USING (auth.uid()::text = privy_user_id);

-- Wallets policy
CREATE POLICY "Users can view own wallets"
    ON wallets FOR SELECT
    USING (user_id IN (SELECT id FROM users WHERE privy_user_id = auth.uid()::text));

CREATE POLICY "Users can manage own wallets"
    ON wallets FOR ALL
    USING (user_id IN (SELECT id FROM users WHERE privy_user_id = auth.uid()::text));

-- Missions are public
CREATE POLICY "Missions are viewable by all"
    ON missions FOR SELECT
    USING (true);

-- User missions policy
CREATE POLICY "Users can view own missions"
    ON user_missions FOR SELECT
    USING (user_id IN (SELECT id FROM users WHERE privy_user_id = auth.uid()::text));

-- Rewards are public
CREATE POLICY "Rewards are viewable by all"
    ON rewards FOR SELECT
    USING (true);

-- ============================================
-- SAMPLE DATA (Optional - for development)
-- ============================================

-- Insert sample missions
INSERT INTO missions (title, description, xp_reward, mission_type, requirements, is_active) VALUES
('Welcome Check-in', 'Complete your first check-in at any DANZ location', 100, 'checkin', '{"type": "first_checkin"}', true),
('Social Butterfly', 'Post about DANZ on X with #DANZmission', 50, 'social', '{"type": "twitter_post", "hashtags": ["DANZmission"]}', true),
('Wallet Warrior', 'Connect all three wallet types (EVM, Solana, TON)', 200, 'wallet', '{"type": "wallet_connect", "min_wallets": 3}', true),
('Triad Formation', 'Form a triad with 2 other users', 150, 'triad', '{"type": "triad_form"}', true),
('Weekly Challenge', 'Complete 5 check-ins this week', 300, 'checkin', '{"type": "weekly_checkins", "min_amount": 5}', true);

-- Insert sample rewards
INSERT INTO rewards (title, description, xp_cost, reward_type, quantity_available, is_active) VALUES
('DANZ Sticker Pack', 'Exclusive DANZ sticker collection', 100, 'digital', NULL, true),
('Priority Access Pass', 'Skip the line at the next DANZ event', 500, 'experience', 50, true),
('DANZ T-Shirt', 'Limited edition DANZ merchandise', 1000, 'physical', 100, true),
('VIP Event Access', 'Access to exclusive DANZ VIP events', 2500, 'experience', 20, true);
