'use strict';

async function transferMockCreatorProfile(client, mockCreator, targetCreatorId) {
  if (mockCreator.username) {
    await client.query(`UPDATE creators SET username = NULL WHERE id = $1`, [mockCreator.id]);
  }
  await client.query(
    `UPDATE creators SET
       full_name = COALESCE($2, full_name),
       username = COALESCE($3, username),
       avatar = COALESCE(avatar, $4),
       public_page_bio = COALESCE($5, public_page_bio),
       what_they_do = COALESCE($6, what_they_do),
       public_page_settings = COALESCE(public_page_settings, '{}'::jsonb) || $7::jsonb,
       public_profile_enabled = TRUE,
       profile_invite_required = TRUE,
       profile_invite_accepted_at = COALESCE(profile_invite_accepted_at, NOW()),
       accepts_payments = TRUE,
       updated_at = NOW()
     WHERE id = $1`,
    [
      targetCreatorId,
      mockCreator.full_name,
      mockCreator.username,
      mockCreator.avatar,
      mockCreator.public_page_bio,
      mockCreator.what_they_do,
      JSON.stringify(mockCreator.public_page_settings || {}),
    ],
  );
  await client.query(
    `INSERT INTO social_connections
       (creator_id, provider, username, followers_count, profile_url, avatar_url,
        access_token, refresh_token, total_views, total_posts, tiktok_profile, is_admin_profile)
     SELECT $2, provider, username, followers_count, profile_url, avatar_url,
            NULL, NULL, total_views, total_posts, tiktok_profile, TRUE
     FROM social_connections
     WHERE creator_id = $1
     ON CONFLICT (creator_id, provider) DO UPDATE SET
       username = CASE WHEN social_connections.is_admin_profile THEN EXCLUDED.username ELSE social_connections.username END,
       followers_count = CASE WHEN social_connections.is_admin_profile THEN EXCLUDED.followers_count ELSE social_connections.followers_count END,
       profile_url = CASE WHEN social_connections.is_admin_profile THEN EXCLUDED.profile_url ELSE social_connections.profile_url END,
       avatar_url = CASE WHEN social_connections.is_admin_profile THEN EXCLUDED.avatar_url ELSE social_connections.avatar_url END,
       total_views = CASE WHEN social_connections.is_admin_profile THEN EXCLUDED.total_views ELSE social_connections.total_views END,
       total_posts = CASE WHEN social_connections.is_admin_profile THEN EXCLUDED.total_posts ELSE social_connections.total_posts END,
       tiktok_profile = COALESCE(social_connections.tiktok_profile, '{}'::jsonb) || EXCLUDED.tiktok_profile`,
    [mockCreator.id, targetCreatorId],
  );
  await client.query(`DELETE FROM social_connections WHERE creator_id = $1`, [mockCreator.id]);
  await client.query(
    `UPDATE creators SET public_profile_enabled = FALSE WHERE id = $1`,
    [mockCreator.id],
  );
  await client.query(
    `UPDATE creator_custom_quotes
     SET creator_id = $2, updated_at = NOW()
     WHERE creator_id = $1 AND status = 'requested'`,
    [mockCreator.id, targetCreatorId],
  );
}

module.exports = { transferMockCreatorProfile };
