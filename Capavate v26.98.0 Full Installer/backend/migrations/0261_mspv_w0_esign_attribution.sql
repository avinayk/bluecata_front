-- W0-14: keep historical attribution unknown and freeze new attribution on signing.
ALTER TABLE esign_recipient ADD COLUMN auth_method TEXT CHECK(auth_method IS NULL OR auth_method IN ('self','partner_attested_on_behalf'));
ALTER TABLE esign_recipient ADD COLUMN authenticated_user_id TEXT;

DROP TRIGGER IF EXISTS trg_w11_esign_signature_frozen;
CREATE TRIGGER trg_w11_esign_signature_frozen
  BEFORE UPDATE ON esign_recipient
  WHEN OLD.status = 'signed'
   AND (IFNULL(NEW.signature_hash,'') <> IFNULL(OLD.signature_hash,'')
     OR IFNULL(NEW.signed_name,'')    <> IFNULL(OLD.signed_name,'')
     OR IFNULL(NEW.signed_at,'')      <> IFNULL(OLD.signed_at,'')
     OR NEW.status <> 'signed'
     OR NEW.auth_method IS NOT OLD.auth_method
     OR NEW.authenticated_user_id IS NOT OLD.authenticated_user_id)
  BEGIN SELECT RAISE(ABORT, 'ESIGN_SIGNATURE_IMMUTABLE'); END;
