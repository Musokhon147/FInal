-- "Sign in with Google": Google sends the person's name as full_name/name and their photo as
-- avatar_url/picture. New profiles take those, so a Google account starts with a real name.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare pending app_role;
begin
  select role into pending from public.pending_roles where lower(email) = lower(new.email);
  insert into public.profiles (id, email, full_name, affiliation, preferred_locale, role, is_reviewer, avatar_url)
  values (
    new.id,
    new.email,
    coalesce(nullif(new.raw_user_meta_data->>'full_name', ''), nullif(new.raw_user_meta_data->>'name', ''), ''),
    new.raw_user_meta_data->>'affiliation',
    coalesce(nullif(new.raw_user_meta_data->>'locale', ''), 'uz'),
    coalesce(pending, 'user'),
    pending is not null,
    coalesce(nullif(new.raw_user_meta_data->>'avatar_url', ''), nullif(new.raw_user_meta_data->>'picture', ''))
  );
  if pending is not null then
    delete from public.pending_roles where lower(email) = lower(new.email);
  end if;
  return new;
end $function$;
