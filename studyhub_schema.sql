-- =====================================================================
--  STUDENTX STUDYHUB — PHASE 1 DATABASE SCHEMA
--  Tables: studyhub_resources, studyhub_bookmarks, studyhub_downloads,
--          studyhub_course_progress, studyhub_views
--  Storage bucket: studyhub-pdfs
--  Run this in the Supabase SQL editor for project
--  acragelglvdnqhvbjcgx (StudentX).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 0. EXTENSIONS
-- ---------------------------------------------------------------------
create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------
-- 1. STUDYHUB LEARNING RESOURCES
--    One row per uploaded PDF / textbook / lecture note / handout /
--    research material / past question paper.
-- ---------------------------------------------------------------------
create table if not exists public.studyhub_resources (
    id              uuid primary key default gen_random_uuid(),
    title           text not null,
    description     text,
    cover_url       text,
    file_url        text not null,
    file_size_bytes bigint,
    page_count      int,
    resource_type   text not null default 'lecture_note'
                    check (resource_type in
                        ('textbook','lecture_note','handout','research','past_question','other')),
    subject         text,
    course_code     text,
    institution     text,
    faculty         text,
    department      text,
    academic_level  text check (academic_level in
                        ('100','200','300','400','500','postgraduate','general')),
    exam_type       text check (exam_type in
                        ('jamb','waec','neco','university','departmental', null)),
    tags            text[] default '{}',
    uploaded_by     uuid references auth.users (id) on delete set null,
    uploader_name   text,
    download_count  int not null default 0,
    view_count      int not null default 0,
    is_featured     boolean not null default false,
    is_published    boolean not null default true,
    created_at      timestamptz not null default now(),
    updated_at      timestamptz not null default now()
);

create index if not exists idx_studyhub_resources_subject
    on public.studyhub_resources (subject);
create index if not exists idx_studyhub_resources_course_code
    on public.studyhub_resources (course_code);
create index if not exists idx_studyhub_resources_institution
    on public.studyhub_resources (institution);
create index if not exists idx_studyhub_resources_faculty
    on public.studyhub_resources (faculty);
create index if not exists idx_studyhub_resources_academic_level
    on public.studyhub_resources (academic_level);
create index if not exists idx_studyhub_resources_resource_type
    on public.studyhub_resources (resource_type);
create index if not exists idx_studyhub_resources_created_at
    on public.studyhub_resources (created_at desc);
create index if not exists idx_studyhub_resources_downloads
    on public.studyhub_resources (download_count desc);

-- ---------------------------------------------------------------------
-- 2. BOOKMARKS (Save to favourites)
-- ---------------------------------------------------------------------
create table if not exists public.studyhub_bookmarks (
    id           uuid primary key default gen_random_uuid(),
    user_id      uuid not null references auth.users (id) on delete cascade,
    resource_id  uuid not null references public.studyhub_resources (id) on delete cascade,
    created_at   timestamptz not null default now(),
    unique (user_id, resource_id)
);
create index if not exists idx_studyhub_bookmarks_user
    on public.studyhub_bookmarks (user_id);

-- ---------------------------------------------------------------------
-- 3. DOWNLOAD HISTORY
-- ---------------------------------------------------------------------
create table if not exists public.studyhub_downloads (
    id           uuid primary key default gen_random_uuid(),
    user_id      uuid not null references auth.users (id) on delete cascade,
    resource_id  uuid not null references public.studyhub_resources (id) on delete cascade,
    created_at   timestamptz not null default now()
);
create index if not exists idx_studyhub_downloads_user
    on public.studyhub_downloads (user_id, created_at desc);

-- ---------------------------------------------------------------------
-- 4. RECENTLY VIEWED MATERIALS
-- ---------------------------------------------------------------------
create table if not exists public.studyhub_views (
    id           uuid primary key default gen_random_uuid(),
    user_id      uuid references auth.users (id) on delete cascade,
    resource_id  uuid not null references public.studyhub_resources (id) on delete cascade,
    viewed_at    timestamptz not null default now()
);
create index if not exists idx_studyhub_views_user
    on public.studyhub_views (user_id, viewed_at desc);

-- ---------------------------------------------------------------------
-- 5. COURSE PROGRESS (Continue Learning)
--    A lightweight progress tracker that Phase 3 (Courses) will extend.
-- ---------------------------------------------------------------------
create table if not exists public.studyhub_course_progress (
    id              uuid primary key default gen_random_uuid(),
    user_id         uuid not null references auth.users (id) on delete cascade,
    course_id       uuid not null,
    course_title    text not null,
    course_cover    text,
    instructor_name text,
    total_lessons   int not null default 0,
    completed_lessons int not null default 0,
    progress_pct    numeric(5,2) not null default 0
                        check (progress_pct >= 0 and progress_pct <= 100),
    last_opened_at  timestamptz not null default now(),
    unique (user_id, course_id)
);
create index if not exists idx_studyhub_progress_user
    on public.studyhub_course_progress (user_id, last_opened_at desc);

-- ---------------------------------------------------------------------
-- 6. UPDATED_AT TRIGGER
-- ---------------------------------------------------------------------
create or replace function public.studyhub_set_updated_at()
returns trigger language plpgsql as $$
begin
    new.updated_at = now();
    return new;
end;
$$;

drop trigger if exists trg_studyhub_resources_updated_at
    on public.studyhub_resources;
create trigger trg_studyhub_resources_updated_at
    before update on public.studyhub_resources
    for each row execute function public.studyhub_set_updated_at();

-- ---------------------------------------------------------------------
-- 7. DOWNLOAD COUNTER TRIGGER
-- ---------------------------------------------------------------------
create or replace function public.studyhub_inc_download_count()
returns trigger language plpgsql as $$
begin
    update public.studyhub_resources
        set download_count = download_count + 1
        where id = new.resource_id;
    return new;
end;
$$;

drop trigger if exists trg_studyhub_downloads_inc
    on public.studyhub_downloads;
create trigger trg_studyhub_downloads_inc
    after insert on public.studyhub_downloads
    for each row execute function public.studyhub_inc_download_count();

-- ---------------------------------------------------------------------
-- 8. ROW LEVEL SECURITY
-- ---------------------------------------------------------------------
alter table public.studyhub_resources          enable row level security;
alter table public.studyhub_bookmarks          enable row level security;
alter table public.studyhub_downloads          enable row level security;
alter table public.studyhub_views              enable row level security;
alter table public.studyhub_course_progress    enable row level security;

-- Resources: anyone (even anon) can read published resources;
-- only the uploader can update / delete their own resources.
drop policy if exists "studyhub_resources_select_published"
    on public.studyhub_resources;
create policy "studyhub_resources_select_published"
    on public.studyhub_resources for select
    to anon, authenticated
    using (is_published = true);

drop policy if exists "studyhub_resources_insert_owner"
    on public.studyhub_resources;
create policy "studyhub_resources_insert_owner"
    on public.studyhub_resources for insert
    to authenticated
    with check (uploaded_by = auth.uid());

drop policy if exists "studyhub_resources_update_owner"
    on public.studyhub_resources;
create policy "studyhub_resources_update_owner"
    on public.studyhub_resources for update
    to authenticated
    using (uploaded_by = auth.uid())
    with check (uploaded_by = auth.uid());

drop policy if exists "studyhub_resources_delete_owner"
    on public.studyhub_resources;
create policy "studyhub_resources_delete_owner"
    on public.studyhub_resources for delete
    to authenticated
    using (uploaded_by = auth.uid());

-- Bookmarks / downloads / views: a user can only touch their own rows.
drop policy if exists "studyhub_bookmarks_select_own"
    on public.studyhub_bookmarks;
create policy "studyhub_bookmarks_select_own"
    on public.studyhub_bookmarks for select
    to authenticated using (user_id = auth.uid());

drop policy if exists "studyhub_bookmarks_insert_own"
    on public.studyhub_bookmarks;
create policy "studyhub_bookmarks_insert_own"
    on public.studyhub_bookmarks for insert
    to authenticated with check (user_id = auth.uid());

drop policy if exists "studyhub_bookmarks_delete_own"
    on public.studyhub_bookmarks;
create policy "studyhub_bookmarks_delete_own"
    on public.studyhub_bookmarks for delete
    to authenticated using (user_id = auth.uid());

drop policy if exists "studyhub_downloads_select_own"
    on public.studyhub_downloads;
create policy "studyhub_downloads_select_own"
    on public.studyhub_downloads for select
    to authenticated using (user_id = auth.uid());

drop policy if exists "studyhub_downloads_insert_own"
    on public.studyhub_downloads;
create policy "studyhub_downloads_insert_own"
    on public.studyhub_downloads for insert
    to authenticated with check (user_id = auth.uid());

drop policy if exists "studyhub_views_select_own"
    on public.studyhub_views;
create policy "studyhub_views_select_own"
    on public.studyhub_views for select
    to authenticated using (user_id = auth.uid());

drop policy if exists "studyhub_views_insert_own"
    on public.studyhub_views;
create policy "studyhub_views_insert_own"
    on public.studyhub_views for insert
    to authenticated with check (user_id = auth.uid() or user_id is null);

-- Course progress: owner only.
drop policy if exists "studyhub_progress_all_own"
    on public.studyhub_course_progress;
create policy "studyhub_progress_all_own"
    on public.studyhub_course_progress for all
    to authenticated
    using (user_id = auth.uid())
    with check (user_id = auth.uid());

-- ---------------------------------------------------------------------
-- 9. STORAGE BUCKET  (studyhub-pdfs)
--    Public-read so PDFs can be opened in the inline viewer without a
--    signed URL round-trip; uploads and deletes are owner-only.
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('studyhub-pdfs', 'studyhub-pdfs', true)
on conflict (id) do nothing;

drop policy if exists "studyhub_pdfs_select_public"
    on storage.objects;
create policy "studyhub_pdfs_select_public"
    on storage.objects for select
    to anon, authenticated
    using (bucket_id = 'studyhub-pdfs');

drop policy if exists "studyhub_pdfs_insert_auth"
    on storage.objects;
create policy "studyhub_pdfs_insert_auth"
    on storage.objects for insert
    to authenticated
    with check (bucket_id = 'studyhub-pdfs');

drop policy if exists "studyhub_pdfs_update_owner"
    on storage.objects;
create policy "studyhub_pdfs_update_owner"
    on storage.objects for update
    to authenticated
    using (bucket_id = 'studyhub-pdfs' and owner = auth.uid())
    with check (bucket_id = 'studyhub-pdfs');

drop policy if exists "studyhub_pdfs_delete_owner"
    on storage.objects;
create policy "studyhub_pdfs_delete_owner"
    on storage.objects for delete
    to authenticated
    using (bucket_id = 'studyhub-pdfs' and owner = auth.uid());

-- ---------------------------------------------------------------------
-- 10. DONE
-- ---------------------------------------------------------------------
