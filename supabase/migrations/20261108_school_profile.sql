-- School profile: how families can reach the school, and its logo. The logo file itself lives in
-- the public "school-logos" storage bucket (created by the app on first upload); only its path is
-- kept here.
ALTER TABLE schools ADD COLUMN IF NOT EXISTS contact_email TEXT
  CHECK (contact_email IS NULL OR char_length(contact_email) <= 254);
ALTER TABLE schools ADD COLUMN IF NOT EXISTS phone TEXT
  CHECK (phone IS NULL OR char_length(phone) <= 40);
ALTER TABLE schools ADD COLUMN IF NOT EXISTS address TEXT
  CHECK (address IS NULL OR char_length(address) <= 300);
ALTER TABLE schools ADD COLUMN IF NOT EXISTS website TEXT
  CHECK (website IS NULL OR char_length(website) <= 200);
ALTER TABLE schools ADD COLUMN IF NOT EXISTS logo_path TEXT
  CHECK (logo_path IS NULL OR char_length(logo_path) <= 300);
