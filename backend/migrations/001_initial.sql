CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE CHECK (email = lower(email)),
  display_name text NOT NULL,
  password_hash text NOT NULL,
  system_role text NOT NULL DEFAULT 'user' CHECK (system_role IN ('user','admin')),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL UNIQUE,
  description text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS group_members (
  group_id uuid REFERENCES groups(id) ON DELETE CASCADE,
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (group_id,user_id)
);
CREATE TABLE IF NOT EXISTS spaces (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), key text NOT NULL UNIQUE CHECK (key ~ '^[A-Z0-9_-]{2,20}$'),
  name text NOT NULL, description text NOT NULL DEFAULT '', homepage_id uuid,
  visibility text NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','company')),
  created_by uuid NOT NULL REFERENCES users(id), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS space_permissions (
  space_id uuid REFERENCES spaces(id) ON DELETE CASCADE,
  principal_type text NOT NULL CHECK (principal_type IN ('user','group','company')),
  principal_id uuid, role text NOT NULL CHECK (role IN ('viewer','editor','admin')),
  PRIMARY KEY (space_id,principal_type,principal_id)
);
CREATE TABLE IF NOT EXISTS pages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), space_id uuid NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
  parent_id uuid REFERENCES pages(id) ON DELETE SET NULL, title text NOT NULL,
  content_html text NOT NULL DEFAULT '<p></p>', plain_text text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','review','current','archived')),
  position integer NOT NULL DEFAULT 0, is_template boolean NOT NULL DEFAULT false,
  template_kind text, created_by uuid NOT NULL REFERENCES users(id), updated_by uuid NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), deleted_at timestamptz,
  search_vector tsvector GENERATED ALWAYS AS (to_tsvector('russian', coalesce(title,'') || ' ' || coalesce(plain_text,''))) STORED
);
ALTER TABLE spaces DROP CONSTRAINT IF EXISTS spaces_homepage_id_fkey;
ALTER TABLE spaces ADD CONSTRAINT spaces_homepage_id_fkey FOREIGN KEY (homepage_id) REFERENCES pages(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS pages_tree_idx ON pages(space_id,parent_id,position) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS pages_search_idx ON pages USING gin(search_vector);
CREATE TABLE IF NOT EXISTS page_permissions (
  page_id uuid REFERENCES pages(id) ON DELETE CASCADE,
  principal_type text NOT NULL CHECK (principal_type IN ('user','group')),
  principal_id uuid NOT NULL, role text NOT NULL CHECK (role IN ('viewer','editor','admin')),
  PRIMARY KEY(page_id,principal_type,principal_id)
);
CREATE TABLE IF NOT EXISTS page_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), page_id uuid NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  version_no integer NOT NULL, title text NOT NULL, content_html text NOT NULL, status text NOT NULL,
  author_id uuid NOT NULL REFERENCES users(id), created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(page_id,version_no)
);
CREATE TABLE IF NOT EXISTS tags (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL UNIQUE, color text NOT NULL DEFAULT '#64748b');
CREATE TABLE IF NOT EXISTS page_tags (page_id uuid REFERENCES pages(id) ON DELETE CASCADE, tag_id uuid REFERENCES tags(id) ON DELETE CASCADE, PRIMARY KEY(page_id,tag_id));
CREATE TABLE IF NOT EXISTS comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), page_id uuid NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  parent_id uuid REFERENCES comments(id) ON DELETE CASCADE, author_id uuid NOT NULL REFERENCES users(id),
  body text NOT NULL, selection_text text, selection_from integer, selection_to integer,
  resolved_at timestamptz, resolved_by uuid REFERENCES users(id), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), page_id uuid NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  uploaded_by uuid NOT NULL REFERENCES users(id), original_name text NOT NULL, stored_name text NOT NULL UNIQUE,
  mime_type text NOT NULL, size_bytes bigint NOT NULL CHECK(size_bytes >= 0), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type text NOT NULL, title text NOT NULL, body text NOT NULL DEFAULT '', page_id uuid REFERENCES pages(id) ON DELETE CASCADE,
  read_at timestamptz, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS audit_log (
  id bigserial PRIMARY KEY, actor_id uuid REFERENCES users(id) ON DELETE SET NULL, action text NOT NULL,
  entity_type text NOT NULL, entity_id uuid, metadata jsonb NOT NULL DEFAULT '{}', ip inet, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS audit_log_entity_idx ON audit_log(entity_type,entity_id,created_at DESC);
