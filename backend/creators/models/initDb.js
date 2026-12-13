'use strict';

const { query } = require('../../config/db');

async function initCreatorsDatabase() {
  const statements = [
    `CREATE TABLE IF NOT EXISTS creators (
       id                  SERIAL PRIMARY KEY,
       google_id           VARCHAR(255) UNIQUE NOT NULL,
       email               VARCHAR(255) UNIQUE NOT NULL,
       full_name           VARCHAR(255),
       avatar              TEXT,
       username            VARCHAR(50) UNIQUE,
       what_they_do        VARCHAR(100),
       created_at          TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
       updated_at          TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
     )`,
    `ALTER TABLE creators ALTER COLUMN username DROP NOT NULL`,
    `ALTER TABLE creators ALTER COLUMN what_they_do DROP NOT NULL`,
    `ALTER TABLE creators ADD COLUMN IF NOT EXISTS username VARCHAR(50) UNIQUE`,
    `ALTER TABLE creators ADD COLUMN IF NOT EXISTS public_page_bio VARCHAR(160)`,
    `ALTER TABLE creators ADD COLUMN IF NOT EXISTS what_they_do VARCHAR(100)`,
    `ALTER TABLE creators ADD COLUMN IF NOT EXISTS public_page_settings JSONB NOT NULL DEFAULT '{}'`,
    `ALTER TABLE creators
       ADD COLUMN IF NOT EXISTS public_profile_enabled BOOLEAN NOT NULL DEFAULT FALSE,
       ADD COLUMN IF NOT EXISTS profile_invite_required BOOLEAN NOT NULL DEFAULT FALSE,
       ADD COLUMN IF NOT EXISTS profile_invite_accepted_at TIMESTAMPTZ`,
    `ALTER TABLE creators
       ADD COLUMN IF NOT EXISTS whatsapp_phone_number VARCHAR(20),
       ADD COLUMN IF NOT EXISTS whatsapp_reports_enabled BOOLEAN NOT NULL DEFAULT FALSE,
       ADD COLUMN IF NOT EXISTS whatsapp_reports_consent_at TIMESTAMPTZ`,
    `ALTER TABLE creators ADD COLUMN IF NOT EXISTS website_name VARCHAR(255)`,
    `ALTER TABLE creators ADD COLUMN IF NOT EXISTS website_url TEXT`,
    `ALTER TABLE creators ADD COLUMN IF NOT EXISTS website_domain VARCHAR(255)`,
    `ALTER TABLE creators ADD COLUMN IF NOT EXISTS website_status VARCHAR(50) DEFAULT 'not_connected'`,
    `ALTER TABLE creators ADD COLUMN IF NOT EXISTS website_icon TEXT`,
    `ALTER TABLE creators ADD COLUMN IF NOT EXISTS website_verification_token VARCHAR(255)`,
    `ALTER TABLE creators ADD COLUMN IF NOT EXISTS website_verification_method VARCHAR(20)`,
    `ALTER TABLE creators ADD COLUMN IF NOT EXISTS website_verification_host VARCHAR(255)`,
    `ALTER TABLE creators ADD COLUMN IF NOT EXISTS website_verification_value TEXT`,
    `ALTER TABLE creators ADD COLUMN IF NOT EXISTS website_traffic JSONB DEFAULT '{}'`,
    `ALTER TABLE creators ADD COLUMN IF NOT EXISTS website_tracking_token VARCHAR(255)`,
    `ALTER TABLE creators ADD COLUMN IF NOT EXISTS website_tracking_started_at TIMESTAMP WITH TIME ZONE`,
    `ALTER TABLE creators ADD COLUMN IF NOT EXISTS website_actual_stats_available_at TIMESTAMP WITH TIME ZONE`,
    `ALTER TABLE creators ADD COLUMN IF NOT EXISTS website_verified_at TIMESTAMP WITH TIME ZONE`,
    `ALTER TABLE creators ADD COLUMN IF NOT EXISTS ad_type_preference VARCHAR(20) NOT NULL DEFAULT 'squeezeback'`,
    `ALTER TABLE creators ALTER COLUMN ad_type_preference SET DEFAULT 'squeezeback'`,
    `UPDATE creators SET ad_type_preference = 'squeezeback' WHERE ad_type_preference <> 'squeezeback'`,
    `ALTER TABLE creators ADD COLUMN IF NOT EXISTS active_ad_slots JSONB NOT NULL DEFAULT '["8pct","25pct","45pct","65pct","85pct"]'`,
    `ALTER TABLE creators ADD COLUMN IF NOT EXISTS posting_pace_days NUMERIC(4,1)`,
    `ALTER TABLE social_connections ADD COLUMN IF NOT EXISTS posting_pace VARCHAR(20)`,
    `ALTER TABLE social_connections ADD CONSTRAINT social_connections_posting_pace_check CHECK (posting_pace IN ('daily', 'every_few_days', 'weekly', 'irregular'))`,
    `CREATE UNIQUE INDEX IF NOT EXISTS creators_website_domain_unique ON creators (LOWER(website_domain)) WHERE website_domain IS NOT NULL`,
    `CREATE TABLE IF NOT EXISTS website_traffic_events (
       id               BIGSERIAL PRIMARY KEY,
       creator_id       INTEGER REFERENCES creators(id) ON DELETE CASCADE,
       website_domain   VARCHAR(255) NOT NULL,
       tracking_token   VARCHAR(255) NOT NULL,
       session_id       VARCHAR(255) NOT NULL,
       visitor_hash     VARCHAR(255),
       event_type       VARCHAR(50) NOT NULL DEFAULT 'pageview',
       path             TEXT,
       referrer         TEXT,
       title            TEXT,
       user_agent       TEXT,
       country          VARCHAR(100),
       duration_seconds INTEGER DEFAULT 0,
       created_at       TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
     )`,
    `CREATE TABLE IF NOT EXISTS adsense_handoffs (
       id               BIGSERIAL PRIMARY KEY,
       creator_id       INTEGER REFERENCES creators(id) ON DELETE CASCADE,
       website_domain   VARCHAR(255),
       handoff_token    VARCHAR(255) UNIQUE NOT NULL,
       status           VARCHAR(30) DEFAULT 'active',
       created_at       TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
       used_at          TIMESTAMP WITH TIME ZONE
     )`,
    `CREATE INDEX IF NOT EXISTS website_traffic_events_creator_created_idx ON website_traffic_events (creator_id, created_at DESC)`,
    `CREATE INDEX IF NOT EXISTS website_traffic_events_token_idx ON website_traffic_events (tracking_token)`,
    `CREATE INDEX IF NOT EXISTS adsense_handoffs_token_idx ON adsense_handoffs (handoff_token)`,
    `CREATE TABLE IF NOT EXISTS social_connections (
       id               SERIAL PRIMARY KEY,
       creator_id       INTEGER REFERENCES creators(id) ON DELETE CASCADE,
       provider         VARCHAR(50) NOT NULL,
       username         VARCHAR(255),
       followers_count  INTEGER DEFAULT 0,
       profile_url      TEXT,
       access_token     TEXT,
       refresh_token    TEXT,
       connected_at     TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
       UNIQUE (creator_id, provider)
     )`,
    `ALTER TABLE social_connections ADD COLUMN IF NOT EXISTS total_views BIGINT DEFAULT 0`,
    `ALTER TABLE social_connections ADD COLUMN IF NOT EXISTS total_posts INTEGER DEFAULT 0`,
    `ALTER TABLE social_connections ADD COLUMN IF NOT EXISTS tiktok_profile JSONB NOT NULL DEFAULT '{}'::jsonb`,
    `ALTER TABLE social_connections ADD COLUMN IF NOT EXISTS is_admin_profile BOOLEAN NOT NULL DEFAULT FALSE`,
    `ALTER TABLE social_connections ADD COLUMN IF NOT EXISTS access_token_expires_at TIMESTAMP WITH TIME ZONE`,
    `ALTER TABLE social_connections ADD COLUMN IF NOT EXISTS last_public_video_refresh_at TIMESTAMP WITH TIME ZONE`,
    `CREATE TABLE IF NOT EXISTS creator_profile_invites (
       creator_id INTEGER PRIMARY KEY REFERENCES creators(id) ON DELETE CASCADE,
       invite_nonce UUID NOT NULL UNIQUE,
       token_hash TEXT NOT NULL UNIQUE,
       claimed_by_creator_id INTEGER REFERENCES creators(id) ON DELETE SET NULL,
       claimed_at TIMESTAMPTZ,
       created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
     )`,
    `CREATE TABLE IF NOT EXISTS social_video_stats (
       id           SERIAL PRIMARY KEY,
       creator_id   INTEGER REFERENCES creators(id) ON DELETE CASCADE,
       provider     VARCHAR(50) NOT NULL,
       title        TEXT,
       views        INTEGER DEFAULT 0,
       likes        INTEGER DEFAULT 0,
       published_at TIMESTAMP WITH TIME ZONE,
       thumbnail_url TEXT,
       video_url    TEXT,
       embed_url    TEXT,
       fetched_at   TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
     )`,
    `ALTER TABLE social_video_stats ADD COLUMN IF NOT EXISTS embed_url TEXT`,
    `DELETE FROM social_video_stats WHERE id NOT IN (SELECT MAX(id) FROM social_video_stats GROUP BY creator_id, provider, COALESCE(video_url, title))`,
    `CREATE UNIQUE INDEX IF NOT EXISTS svs_unique_video ON social_video_stats (creator_id, provider, video_url) WHERE video_url IS NOT NULL`,
    `CREATE TABLE IF NOT EXISTS ad_tracking_sequences (
       provider  VARCHAR(50) PRIMARY KEY,
       last_id   INTEGER DEFAULT 0
     )`,
    `INSERT INTO ad_tracking_sequences (provider, last_id) VALUES ('youtube',0),('instagram',0),('facebook',0),('tiktok',0) ON CONFLICT DO NOTHING`,
    `CREATE TABLE IF NOT EXISTS ad_video_posts (
       id                 SERIAL PRIMARY KEY,
       creator_id         INTEGER REFERENCES creators(id) ON DELETE CASCADE,
       provider           VARCHAR(50) NOT NULL,
       tracking_code      VARCHAR(50) UNIQUE NOT NULL,
       tracking_num       INTEGER NOT NULL,
       platform_video_id  VARCHAR(255),
       video_url          TEXT,
       title              TEXT,
       description        TEXT,
       thumbnail_url      TEXT,
       status             VARCHAR(50) DEFAULT 'live',
       views              BIGINT DEFAULT 0,
       likes              BIGINT DEFAULT 0,
       comments           INTEGER DEFAULT 0,
       posted_at          TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
       last_stats_at      TIMESTAMP WITH TIME ZONE,
       created_at         TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
     )`,
    `ALTER TABLE ad_video_posts ADD COLUMN IF NOT EXISTS tracking_code_verified BOOLEAN`,
    `CREATE INDEX IF NOT EXISTS ad_video_posts_creator_idx ON ad_video_posts (creator_id, provider)`,
    `CREATE TABLE IF NOT EXISTS youtube_creator_subscriptions (
       creator_id INTEGER PRIMARY KEY REFERENCES creators(id) ON DELETE CASCADE,
       status VARCHAR(20) NOT NULL DEFAULT 'inactive',
       current_period_end TIMESTAMP WITH TIME ZONE,
       flutterwave_plan_id VARCHAR(100),
       flutterwave_subscription_id VARCHAR(100),
       updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
     )`,
    `CREATE TABLE IF NOT EXISTS youtube_creator_subscription_payments (
       flutterwave_transaction_id VARCHAR(100) PRIMARY KEY,
       creator_id INTEGER NOT NULL REFERENCES creators(id) ON DELETE CASCADE,
       tx_ref VARCHAR(255),
       amount NUMERIC(12,2) NOT NULL,
       status VARCHAR(20) NOT NULL,
       paid_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
     )`,
    `CREATE INDEX IF NOT EXISTS youtube_creator_subscription_payments_creator_idx
       ON youtube_creator_subscription_payments (creator_id, paid_at DESC)`,
     `CREATE TABLE IF NOT EXISTS youtube_creator_subscription_plans (
       plan_key VARCHAR(80) PRIMARY KEY,
       flutterwave_plan_id VARCHAR(100) NOT NULL,
       created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      )`,
    // An advertiser "claims" one of a creator's three placement slots by
    // uploading their creative to it. Only one pending claim per (creator,
    // slot) at a time — first claim wins until it's used or cancelled.
    `CREATE TABLE IF NOT EXISTS youtube_ad_claims (
       id            SERIAL PRIMARY KEY,
       creator_id    INTEGER REFERENCES creators(id) ON DELETE CASCADE,
       advertiser_id VARCHAR(255) NOT NULL,
       slot_type     VARCHAR(20) NOT NULL,
       image_url     TEXT NOT NULL,
       status        VARCHAR(20) NOT NULL DEFAULT 'pending',
       created_at    TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
       used_at       TIMESTAMP WITH TIME ZONE
     )`,
    `ALTER TABLE youtube_ad_claims ALTER COLUMN image_url DROP NOT NULL`,
    `ALTER TABLE import_ads
       ALTER COLUMN business_link DROP NOT NULL,
       ALTER COLUMN business_location DROP NOT NULL,
       ALTER COLUMN ad_description DROP NOT NULL`,
    `ALTER TABLE youtube_ad_claims ADD COLUMN IF NOT EXISTS ad_type VARCHAR(20) NOT NULL DEFAULT 'squeezeback'`,
    `ALTER TABLE youtube_ad_claims ALTER COLUMN ad_type SET DEFAULT 'squeezeback'`,
    `UPDATE youtube_ad_claims SET ad_type = 'squeezeback' WHERE ad_type <> 'squeezeback'`,
    `ALTER TABLE youtube_ad_claims ADD COLUMN IF NOT EXISTS ad_size VARCHAR(20) NOT NULL DEFAULT 'medium'`,
    // Pricing commitment, tier, and RWF split, separate from the ad format
    // and size that describe the overlay creative.
    `ALTER TABLE youtube_ad_claims ADD COLUMN IF NOT EXISTS duration_band VARCHAR(10)`,
    `ALTER TABLE youtube_ad_claims ADD COLUMN IF NOT EXISTS tier VARCHAR(20)`,
    `ALTER TABLE youtube_ad_claims ADD COLUMN IF NOT EXISTS amount NUMERIC(12,2)`,
    `ALTER TABLE youtube_ad_claims ADD COLUMN IF NOT EXISTS creator_earnings NUMERIC(12,2)`,
    `ALTER TABLE youtube_ad_claims ADD COLUMN IF NOT EXISTS yepper_cut NUMERIC(12,2)`,
    `ALTER TABLE youtube_ad_claims ADD COLUMN IF NOT EXISTS currency VARCHAR(8) DEFAULT 'RWF'`,
    // payment_status tracks the money side (pending/paid/cancelled) — distinct
    // from `status`, which tracks slot occupancy (pending/used/cancelled).
    `ALTER TABLE youtube_ad_claims ADD COLUMN IF NOT EXISTS payment_status VARCHAR(20) NOT NULL DEFAULT 'pending'`,
    `ALTER TABLE youtube_ad_claims ADD COLUMN IF NOT EXISTS tx_ref VARCHAR(255)`,
    // Same business-category requirement as the website-ad flow's
    // business_categories/business_category_other on import_ads.
    `ALTER TABLE youtube_ad_claims ADD COLUMN IF NOT EXISTS business_categories JSONB DEFAULT '[]'`,
    `ALTER TABLE youtube_ad_claims ADD COLUMN IF NOT EXISTS business_category_other TEXT`,
    `ALTER TABLE youtube_ad_claims ADD COLUMN IF NOT EXISTS campaign_id INTEGER REFERENCES ad_campaigns(id)`,
    `ALTER TABLE payments ADD COLUMN IF NOT EXISTS flutterwave_fee NUMERIC(12,2) NOT NULL DEFAULT 0`,
    `CREATE UNIQUE INDEX IF NOT EXISTS youtube_ad_claims_open_slot ON youtube_ad_claims (creator_id, slot_type) WHERE status = 'pending'`,
    `CREATE INDEX IF NOT EXISTS youtube_ad_claims_creator_idx ON youtube_ad_claims (creator_id, status)`,
     `CREATE TABLE IF NOT EXISTS youtube_ad_video_claims (
       ad_video_post_id INTEGER NOT NULL REFERENCES ad_video_posts(id) ON DELETE CASCADE,
       claim_id INTEGER NOT NULL REFERENCES youtube_ad_claims(id) ON DELETE CASCADE,
       advertiser_id VARCHAR(255) NOT NULL,
       PRIMARY KEY (ad_video_post_id, claim_id)
      )`,
     `CREATE INDEX IF NOT EXISTS youtube_ad_video_claims_advertiser_idx
       ON youtube_ad_video_claims (advertiser_id, ad_video_post_id)`,
    `CREATE TABLE IF NOT EXISTS ad_campaigns (
       id                    SERIAL PRIMARY KEY,
       creator_id            INTEGER REFERENCES creators(id) ON DELETE CASCADE,
       advertiser_id          VARCHAR(255) NOT NULL,
       slot_type             VARCHAR(20) NOT NULL,
       total_insertions      INTEGER NOT NULL,
       fulfilled_insertions   INTEGER NOT NULL DEFAULT 0,
       amount_total          NUMERIC(12,2),
       amount_per_insertion  NUMERIC(12,2),
       currency              VARCHAR(8) DEFAULT 'RWF',
       status                VARCHAR(20) NOT NULL DEFAULT 'active',
       expires_at            TIMESTAMP WITH TIME ZONE NOT NULL,
       refunded_amount       NUMERIC(12,2) DEFAULT 0,
       tx_ref               VARCHAR(255),
       payment_status       VARCHAR(20) NOT NULL DEFAULT 'pending',
       business_categories   JSONB DEFAULT '[]',
       business_category_other TEXT,
       created_at            TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
       updated_at            TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
     )`,
    // Tracks the burn-in + platform-upload pipeline in the background so the
    // HTTP request that kicks it off can return immediately — see postAdVideo
    // in creatorController.js. Without this, the whole pipeline ran inside one
    // held-open request and Render's reverse-proxy timeout 502'd it on any
    // video big/slow enough that upload+encode+re-upload exceeded ~100s.
    `CREATE TABLE IF NOT EXISTS ad_video_jobs (
       id            SERIAL PRIMARY KEY,
       creator_id    INTEGER REFERENCES creators(id) ON DELETE CASCADE,
       provider      VARCHAR(50) NOT NULL,
       status        VARCHAR(20) NOT NULL DEFAULT 'queued',
       stage_message TEXT,
       result        JSONB,
       error_message TEXT,
       error_code    VARCHAR(50),
       created_at    TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
       updated_at    TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
     )`,
    `CREATE INDEX IF NOT EXISTS ad_video_jobs_creator_idx ON ad_video_jobs (creator_id)`,
    `ALTER TABLE ad_video_jobs ADD COLUMN IF NOT EXISTS progress INTEGER DEFAULT 0`,
    `ALTER TABLE ad_video_jobs ADD COLUMN IF NOT EXISTS output_path TEXT`,
    `ALTER TABLE ad_video_jobs ADD COLUMN IF NOT EXISTS processing_started_at TIMESTAMPTZ`,
    `ALTER TABLE ad_video_jobs ADD COLUMN IF NOT EXISTS processing_completed_at TIMESTAMPTZ`,
    `ALTER TABLE ad_video_jobs ADD COLUMN IF NOT EXISTS ready_email_sent_at TIMESTAMPTZ`,
    `ALTER TABLE ad_video_jobs ADD COLUMN IF NOT EXISTS ready_email_claimed_at TIMESTAMPTZ`,
    `ALTER TABLE ad_video_jobs ADD COLUMN IF NOT EXISTS failure_email_sent_at TIMESTAMPTZ`,
    `ALTER TABLE ad_video_jobs ADD COLUMN IF NOT EXISTS failure_email_claimed_at TIMESTAMPTZ`,
    `CREATE TABLE IF NOT EXISTS ad_video_processing_costs (
       id                  BIGSERIAL PRIMARY KEY,
       job_id              INTEGER NOT NULL REFERENCES ad_video_jobs(id) ON DELETE CASCADE,
       campaign_id         INTEGER NOT NULL REFERENCES ad_campaigns(id) ON DELETE CASCADE,
       estimated_cost_rwf  NUMERIC(14,2) NOT NULL,
       actual_cost_rwf     NUMERIC(14,2),
       status              VARCHAR(20) NOT NULL DEFAULT 'reserved'
                             CHECK (status IN ('reserved', 'completed', 'released')),
       created_at          TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
       updated_at          TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
       UNIQUE (job_id, campaign_id)
     )`,
    `CREATE INDEX IF NOT EXISTS ad_video_processing_costs_campaign_idx
       ON ad_video_processing_costs (campaign_id, status)`,
    `CREATE TABLE IF NOT EXISTS tiktok_sponsorships (
       id SERIAL PRIMARY KEY,
       creator_id INTEGER NOT NULL REFERENCES creators(id) ON DELETE CASCADE,
       advertiser_id VARCHAR(255) NOT NULL,
       brand_name VARCHAR(160) NOT NULL,
       campaign_brief TEXT,
      creative_image_url TEXT,
       destination_url TEXT,
       tracking_token VARCHAR(48) UNIQUE NOT NULL,
       amount NUMERIC(12,2) NOT NULL,
       creator_earnings NUMERIC(12,2) NOT NULL,
       yepper_cut NUMERIC(12,2) NOT NULL,
       package_code VARCHAR(64) NOT NULL DEFAULT 'creator_location_video',
       pricing_breakdown JSONB NOT NULL DEFAULT '{}',
       currency VARCHAR(8) NOT NULL DEFAULT 'RWF',
       payment_status VARCHAR(20) NOT NULL DEFAULT 'pending',
       status VARCHAR(24) NOT NULL DEFAULT 'pending_payment',
       tx_ref VARCHAR(255) UNIQUE,
       tiktok_video_id VARCHAR(255),
       video_url TEXT,
       views BIGINT NOT NULL DEFAULT 0,
       likes BIGINT NOT NULL DEFAULT 0,
       comments BIGINT NOT NULL DEFAULT 0,
       shares BIGINT NOT NULL DEFAULT 0,
       clicks BIGINT NOT NULL DEFAULT 0,
       link_added BOOLEAN NOT NULL DEFAULT FALSE,
       posted_at TIMESTAMP WITH TIME ZONE,
       last_stats_at TIMESTAMP WITH TIME ZONE,
       created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
       updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
     )`,
     `ALTER TABLE tiktok_sponsorships ADD COLUMN IF NOT EXISTS shares BIGINT NOT NULL DEFAULT 0`,
     `ALTER TABLE tiktok_sponsorships ADD COLUMN IF NOT EXISTS package_code VARCHAR(64) NOT NULL DEFAULT 'creator_location_video'`,
     `ALTER TABLE tiktok_sponsorships ALTER COLUMN package_code SET DEFAULT 'creator_location_video'`,
     `ALTER TABLE tiktok_sponsorships ADD COLUMN IF NOT EXISTS pricing_breakdown JSONB NOT NULL DEFAULT '{}'`,
     `ALTER TABLE tiktok_sponsorships
        ALTER COLUMN campaign_brief DROP NOT NULL,
        ALTER COLUMN destination_url DROP NOT NULL`,
     `CREATE TABLE IF NOT EXISTS whatsapp_report_deliveries (
        advertiser_id INTEGER NOT NULL REFERENCES creators(id) ON DELETE CASCADE,
        report_week DATE NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'sending',
        attempted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        sent_at TIMESTAMPTZ,
        payload JSONB,
        sent_parts INTEGER NOT NULL DEFAULT 0,
        error_message TEXT,
        PRIMARY KEY (advertiser_id, report_week)
      )`,
     `ALTER TABLE whatsapp_report_deliveries
        ADD COLUMN IF NOT EXISTS payload JSONB,
        ADD COLUMN IF NOT EXISTS sent_parts INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE tiktok_sponsorships ADD COLUMN IF NOT EXISTS creative_image_url TEXT`,
    `ALTER TABLE tiktok_sponsorships ALTER COLUMN creative_image_url DROP NOT NULL`,
    `CREATE INDEX IF NOT EXISTS tiktok_sponsorships_creator_idx ON tiktok_sponsorships (creator_id, status, created_at DESC)`,
    `CREATE INDEX IF NOT EXISTS tiktok_sponsorships_advertiser_idx ON tiktok_sponsorships (advertiser_id, created_at DESC)`,
     `CREATE UNIQUE INDEX IF NOT EXISTS tiktok_sponsorships_active_creator_unique
       ON tiktok_sponsorships (creator_id)
       WHERE status IN ('pending_payment', 'pending_post', 'submitted')`,
    `ALTER TABLE social_connections ADD COLUMN IF NOT EXISTS avatar_url TEXT`,
    `CREATE TABLE IF NOT EXISTS notifications (
       id          BIGSERIAL PRIMARY KEY,
       creator_id  INTEGER REFERENCES creators(id) ON DELETE CASCADE,
       type        VARCHAR(50),
       title       TEXT,
       body        TEXT,
       read        BOOLEAN DEFAULT false,
       created_at  TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
     )`,
  ];

  for (const sql of statements) {
    try {
      await query(sql);
    } catch (err) {
      if (!err.message?.includes('already exists') && !err.message?.includes('does not exist')) {
        console.warn('[creators] Schema statement skipped:', err.message);
      }
    }
  }
  await require('../../migrations/20261030_video_studio').up();
  await require('../../migrations/20261206_creator_custom_quotes').up();
  await require('../../migrations/20261212_creator_quote_contact_phone').up();
  await require('../../migrations/20261207_creator_public_pages').up();
  await require('../../migrations/20261208_creator_visitor_analytics').up();
  console.log('[creators] Database schema initialised.');
}

module.exports = { initCreatorsDatabase };


// 'use strict';

// const { query } = require('../../config/db');

// async function initCreatorsDatabase() {
//   const statements = [
//     `CREATE TABLE IF NOT EXISTS creators (
//        id                  SERIAL PRIMARY KEY,
//        google_id           VARCHAR(255) UNIQUE NOT NULL,
//        email               VARCHAR(255) UNIQUE NOT NULL,
//        full_name           VARCHAR(255),
//        avatar              TEXT,
//        username            VARCHAR(50) UNIQUE,
//        what_they_do        VARCHAR(100),
//        created_at          TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
//        updated_at          TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
//      )`,
//     `ALTER TABLE creators ALTER COLUMN username DROP NOT NULL`,
//     `ALTER TABLE creators ALTER COLUMN what_they_do DROP NOT NULL`,
//     `ALTER TABLE creators ADD COLUMN IF NOT EXISTS username VARCHAR(50) UNIQUE`,
//     `ALTER TABLE creators ADD COLUMN IF NOT EXISTS what_they_do VARCHAR(100)`,
//     `ALTER TABLE creators ADD COLUMN IF NOT EXISTS website_name VARCHAR(255)`,
//     `ALTER TABLE creators ADD COLUMN IF NOT EXISTS website_url TEXT`,
//     `ALTER TABLE creators ADD COLUMN IF NOT EXISTS website_domain VARCHAR(255)`,
//     `ALTER TABLE creators ADD COLUMN IF NOT EXISTS website_status VARCHAR(50) DEFAULT 'not_connected'`,
//     `ALTER TABLE creators ADD COLUMN IF NOT EXISTS website_icon TEXT`,
//     `ALTER TABLE creators ADD COLUMN IF NOT EXISTS website_verification_token VARCHAR(255)`,
//     `ALTER TABLE creators ADD COLUMN IF NOT EXISTS website_verification_method VARCHAR(20)`,
//     `ALTER TABLE creators ADD COLUMN IF NOT EXISTS website_verification_host VARCHAR(255)`,
//     `ALTER TABLE creators ADD COLUMN IF NOT EXISTS website_verification_value TEXT`,
//     `ALTER TABLE creators ADD COLUMN IF NOT EXISTS website_traffic JSONB DEFAULT '{}'`,
//     `ALTER TABLE creators ADD COLUMN IF NOT EXISTS website_tracking_token VARCHAR(255)`,
//     `ALTER TABLE creators ADD COLUMN IF NOT EXISTS website_tracking_started_at TIMESTAMP WITH TIME ZONE`,
//     `ALTER TABLE creators ADD COLUMN IF NOT EXISTS website_actual_stats_available_at TIMESTAMP WITH TIME ZONE`,
//     `ALTER TABLE creators ADD COLUMN IF NOT EXISTS website_verified_at TIMESTAMP WITH TIME ZONE`,
//     `ALTER TABLE creators ADD COLUMN IF NOT EXISTS ad_type_preference VARCHAR(20) NOT NULL DEFAULT 'squeezeback'`,
//     `CREATE UNIQUE INDEX IF NOT EXISTS creators_website_domain_unique ON creators (LOWER(website_domain)) WHERE website_domain IS NOT NULL`,
//     `CREATE TABLE IF NOT EXISTS website_traffic_events (
//        id               BIGSERIAL PRIMARY KEY,
//        creator_id       INTEGER REFERENCES creators(id) ON DELETE CASCADE,
//        website_domain   VARCHAR(255) NOT NULL,
//        tracking_token   VARCHAR(255) NOT NULL,
//        session_id       VARCHAR(255) NOT NULL,
//        visitor_hash     VARCHAR(255),
//        event_type       VARCHAR(50) NOT NULL DEFAULT 'pageview',
//        path             TEXT,
//        referrer         TEXT,
//        title            TEXT,
//        user_agent       TEXT,
//        country          VARCHAR(100),
//        duration_seconds INTEGER DEFAULT 0,
//        created_at       TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
//      )`,
//     `CREATE TABLE IF NOT EXISTS adsense_handoffs (
//        id               BIGSERIAL PRIMARY KEY,
//        creator_id       INTEGER REFERENCES creators(id) ON DELETE CASCADE,
//        website_domain   VARCHAR(255),
//        handoff_token    VARCHAR(255) UNIQUE NOT NULL,
//        status           VARCHAR(30) DEFAULT 'active',
//        created_at       TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
//        used_at          TIMESTAMP WITH TIME ZONE
//      )`,
//     `CREATE INDEX IF NOT EXISTS website_traffic_events_creator_created_idx ON website_traffic_events (creator_id, created_at DESC)`,
//     `CREATE INDEX IF NOT EXISTS website_traffic_events_token_idx ON website_traffic_events (tracking_token)`,
//     `CREATE INDEX IF NOT EXISTS adsense_handoffs_token_idx ON adsense_handoffs (handoff_token)`,
//     `CREATE TABLE IF NOT EXISTS social_connections (
//        id               SERIAL PRIMARY KEY,
//        creator_id       INTEGER REFERENCES creators(id) ON DELETE CASCADE,
//        provider         VARCHAR(50) NOT NULL,
//        username         VARCHAR(255),
//        followers_count  INTEGER DEFAULT 0,
//        profile_url      TEXT,
//        access_token     TEXT,
//        refresh_token    TEXT,
//        connected_at     TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
//        UNIQUE (creator_id, provider)
//      )`,
//     `ALTER TABLE social_connections ADD COLUMN IF NOT EXISTS total_views BIGINT DEFAULT 0`,
//     `ALTER TABLE social_connections ADD COLUMN IF NOT EXISTS total_posts INTEGER DEFAULT 0`,
//     `CREATE TABLE IF NOT EXISTS social_video_stats (
//        id           SERIAL PRIMARY KEY,
//        creator_id   INTEGER REFERENCES creators(id) ON DELETE CASCADE,
//        provider     VARCHAR(50) NOT NULL,
//        title        TEXT,
//        views        INTEGER DEFAULT 0,
//        likes        INTEGER DEFAULT 0,
//        published_at TIMESTAMP WITH TIME ZONE,
//        thumbnail_url TEXT,
//        video_url    TEXT,
//        fetched_at   TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
//      )`,
//     `DELETE FROM social_video_stats WHERE id NOT IN (SELECT MAX(id) FROM social_video_stats GROUP BY creator_id, provider, COALESCE(video_url, title))`,
//     `CREATE UNIQUE INDEX IF NOT EXISTS svs_unique_video ON social_video_stats (creator_id, provider, video_url) WHERE video_url IS NOT NULL`,
//     `CREATE TABLE IF NOT EXISTS ad_tracking_sequences (
//        provider  VARCHAR(50) PRIMARY KEY,
//        last_id   INTEGER DEFAULT 0
//      )`,
//     `INSERT INTO ad_tracking_sequences (provider, last_id) VALUES ('youtube',0),('instagram',0),('facebook',0) ON CONFLICT DO NOTHING`,
//     `CREATE TABLE IF NOT EXISTS ad_video_posts (
//        id                 SERIAL PRIMARY KEY,
//        creator_id         INTEGER REFERENCES creators(id) ON DELETE CASCADE,
//        provider           VARCHAR(50) NOT NULL,
//        tracking_code      VARCHAR(50) UNIQUE NOT NULL,
//        tracking_num       INTEGER NOT NULL,
//        platform_video_id  VARCHAR(255),
//        video_url          TEXT,
//        title              TEXT,
//        description        TEXT,
//        thumbnail_url      TEXT,
//        status             VARCHAR(50) DEFAULT 'live',
//        views              BIGINT DEFAULT 0,
//        likes              BIGINT DEFAULT 0,
//        comments           INTEGER DEFAULT 0,
//        posted_at          TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
//        last_stats_at      TIMESTAMP WITH TIME ZONE,
//        created_at         TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
//      )`,
//     `CREATE INDEX IF NOT EXISTS ad_video_posts_creator_idx ON ad_video_posts (creator_id, provider)`,
//     // An advertiser "claims" one of a creator's three placement slots by
//     // uploading their creative to it. Only one pending claim per (creator,
//     // slot) at a time — first claim wins until it's used or cancelled.
//     `CREATE TABLE IF NOT EXISTS youtube_ad_claims (
//        id            SERIAL PRIMARY KEY,
//        creator_id    INTEGER REFERENCES creators(id) ON DELETE CASCADE,
//        advertiser_id VARCHAR(255) NOT NULL,
//        slot_type     VARCHAR(20) NOT NULL,
//        image_url     TEXT NOT NULL,
//        status        VARCHAR(20) NOT NULL DEFAULT 'pending',
//        created_at    TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
//        used_at       TIMESTAMP WITH TIME ZONE
//      )`,
//     `ALTER TABLE youtube_ad_claims ADD COLUMN IF NOT EXISTS ad_type VARCHAR(20) NOT NULL DEFAULT 'squeezeback'`,
//     `ALTER TABLE youtube_ad_claims ADD COLUMN IF NOT EXISTS ad_size VARCHAR(20) NOT NULL DEFAULT 'medium'`,
//     // Pricing commitment, tier, and RWF split, separate from the ad format
//     // and size that describe the overlay creative.
//     `ALTER TABLE youtube_ad_claims ADD COLUMN IF NOT EXISTS duration_band VARCHAR(10)`,
//     `ALTER TABLE youtube_ad_claims ADD COLUMN IF NOT EXISTS tier VARCHAR(20)`,
//     `ALTER TABLE youtube_ad_claims ADD COLUMN IF NOT EXISTS amount NUMERIC(12,2)`,
//     `ALTER TABLE youtube_ad_claims ADD COLUMN IF NOT EXISTS creator_earnings NUMERIC(12,2)`,
//     `ALTER TABLE youtube_ad_claims ADD COLUMN IF NOT EXISTS yepper_cut NUMERIC(12,2)`,
//     `ALTER TABLE youtube_ad_claims ADD COLUMN IF NOT EXISTS currency VARCHAR(8) DEFAULT 'RWF'`,
//     // payment_status tracks the money side (pending/paid/cancelled) — distinct
//     // from `status`, which tracks slot occupancy (pending/used/cancelled).
//     `ALTER TABLE youtube_ad_claims ADD COLUMN IF NOT EXISTS payment_status VARCHAR(20) NOT NULL DEFAULT 'pending'`,
//     `ALTER TABLE youtube_ad_claims ADD COLUMN IF NOT EXISTS tx_ref VARCHAR(255)`,
//     // Same business-category requirement as the website-ad flow's
//     // business_categories/business_category_other on import_ads.
//     `ALTER TABLE youtube_ad_claims ADD COLUMN IF NOT EXISTS business_categories JSONB DEFAULT '[]'`,
//     `ALTER TABLE youtube_ad_claims ADD COLUMN IF NOT EXISTS business_category_other TEXT`,
//     `CREATE UNIQUE INDEX IF NOT EXISTS youtube_ad_claims_open_slot ON youtube_ad_claims (creator_id, slot_type) WHERE status = 'pending'`,
//     `CREATE INDEX IF NOT EXISTS youtube_ad_claims_creator_idx ON youtube_ad_claims (creator_id, status)`,
//     // Tracks the burn-in + platform-upload pipeline in the background so the
//     // HTTP request that kicks it off can return immediately — see postAdVideo
//     // in creatorController.js. Without this, the whole pipeline ran inside one
//     // held-open request and Render's reverse-proxy timeout 502'd it on any
//     // video big/slow enough that upload+encode+re-upload exceeded ~100s.
//     `CREATE TABLE IF NOT EXISTS ad_video_jobs (
//        id            SERIAL PRIMARY KEY,
//        creator_id    INTEGER REFERENCES creators(id) ON DELETE CASCADE,
//        provider      VARCHAR(50) NOT NULL,
//        status        VARCHAR(20) NOT NULL DEFAULT 'queued',
//        stage_message TEXT,
//        result        JSONB,
//        error_message TEXT,
//        error_code    VARCHAR(50),
//        created_at    TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
//        updated_at    TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
//      )`,
//     `CREATE INDEX IF NOT EXISTS ad_video_jobs_creator_idx ON ad_video_jobs (creator_id)`,
//     `ALTER TABLE ad_video_jobs ADD COLUMN IF NOT EXISTS progress INTEGER DEFAULT 0`,
//     `CREATE TABLE IF NOT EXISTS notifications (
//        id          BIGSERIAL PRIMARY KEY,
//        creator_id  INTEGER REFERENCES creators(id) ON DELETE CASCADE,
//        type        VARCHAR(50),
//        title       TEXT,
//        body        TEXT,
//        read        BOOLEAN DEFAULT false,
//        created_at  TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
//      )`,
//   ];

//   for (const sql of statements) {
//     try {
//       await query(sql);
//     } catch (err) {
//       if (!err.message?.includes('already exists') && !err.message?.includes('does not exist')) {
//         console.warn('[creators] Schema statement skipped:', err.message);
//       }
//     }
//   }
//   console.log('[creators] Database schema initialised.');
// }

// module.exports = { initCreatorsDatabase };
