-- Access-request approve/deny now requires an authenticated owner session.
-- Invalidate any legacy email magic tokens that could grant access without sign-in.

update access_requests
set approve_token_hash = null,
    approve_expires_at = null
where approve_token_hash is not null;
