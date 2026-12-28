begin;
create table profiles(id uuid primary key references auth.users on delete cascade,name text not null,role text not null check(role in ('Super Admin','Admin','Staff')),permissions text[] default '{}',active boolean default true);
create function permitted(area text) returns boolean language sql stable security definer set search_path='' as $$
select exists(select from public.profiles where id=auth.uid() and active and (role='Super Admin' or (area <> 'profiles' and (role='Admin' or area=any(permissions) and area in ('products','repairs','content','media','logs'))))) $$;
create table media(id uuid default gen_random_uuid() primary key,name text not null,path text unique not null,bytes integer not null,mime text not null,created_at timestamptz default now());
create table content(id uuid primary key default gen_random_uuid(),kind text not null,slug text not null,name text not null,body text,link text,phone text,alternate text,whatsapp text,hours text,address text,coordinates text,confirmation boolean default false,product_type text,image uuid references media,position int default 0,active boolean default false,seo_title text,seo_description text,unique(kind,slug));
create index content_order on content(kind,active,position);
create table brands(id uuid primary key default gen_random_uuid(),name text unique not null,active boolean default true);
create table products(id uuid primary key default gen_random_uuid(),name text not null,slug text unique not null,sku text unique,model text,product_type text not null check(product_type in ('phones','accessories')),brand_id uuid references brands,category_id uuid references content,description text,specifications jsonb default '{}',storage text,ram text,colour text,compatibility text,condition text check(condition in ('Brand New','Used','Refurbished')),price numeric(14,2) check(price>=0),previous_price numeric(14,2) check(previous_price>=0),price_visibility boolean default false,availability_status text default 'Enquire for Availability' check(availability_status in ('In Stock','Limited Stock','Out of Stock','Enquire for Availability')),stock_quantity integer check(stock_quantity>=0),featured boolean default false,active boolean default false,warranty_information text,main_image uuid references media,seo_title text,seo_description text,created_at timestamptz default now(),updated_at timestamptz default now());
create index catalog on products(active,product_type,featured,updated_at desc);
create index by_price on products(price);
create index by_brand on products(brand_id);
create index by_category on products(category_id);
create index by_name on products using gin(to_tsvector('simple',name));
create table product_images(id uuid primary key default gen_random_uuid(),product_id uuid references products on delete cascade not null,image uuid references media not null,position integer default 0,unique(product_id,image));
create table repairs(id uuid primary key default gen_random_uuid(),created_at timestamptz default now(),name text not null,phone text not null,email text,brand text not null,model text not null,issue uuid not null references content,description text not null,branch uuid not null references content,contact text not null,consent boolean not null check(consent),attachments text[] default '{}',notes text,assigned uuid references profiles on delete set null,diagnostic_fee numeric(12,2) check(diagnostic_fee>=0),quotation numeric(12,2) check(quotation>=0),completion text,status text not null default 'New',notification text default 'Not configured');
create index inbox on repairs(status,branch,created_at desc);
create table logs(id uuid primary key default gen_random_uuid(),actor uuid,area text,record_id uuid,action text,before_value text,after_value text,created_at timestamptz default now());
create index history on logs(record_id,created_at desc);
create function audit_change() returns trigger language plpgsql security definer set search_path='' as $$
declare field text:=case tg_table_name when 'products' then 'stock_quantity' when 'repairs' then 'status' else 'active' end;
begin
if tg_table_name='products' and tg_op!='DELETE' then new.updated_at=clock_timestamp(); end if;
insert into public.logs(actor,area,record_id,action,before_value,after_value) values(auth.uid(),tg_table_name,coalesce(new.id,old.id),tg_op,to_jsonb(old)->>field,to_jsonb(new)->>field);
return coalesce(new,old);
end $$;
create table limits(key text primary key,started timestamptz default now(),hits int default 1);
create function admission(token text) returns boolean language sql as $$
insert into limits as l(key) values(token) on conflict(key) do update set
hits=case when l.started<now()-interval '1 hour' then 1 else l.hits+1 end,
started=case when l.started<now()-interval '1 hour' then now() else l.started end returning hits<=5 $$;
revoke execute on function admission(text) from public,anon,authenticated;
grant execute on function admission(text) to service_role;
do $$
declare t text; area text;
begin
foreach t in array array['profiles','media','content','brands','products','product_images','repairs','logs','limits'] loop
area:=case when t in ('brands','product_images') then 'products' else t end;
execute format('alter table %I enable row level security',t);
execute format('revoke all on %I from public,anon,authenticated',t);
execute format('grant all on %I to service_role',t);
if t='limits' then continue; end if;
execute format('grant select on %I to authenticated',t);
execute format('create policy staff on %I for all to authenticated using (permitted(%L)) with check (permitted(%L))',t,area,area);
if t='logs' then continue; end if;
if t='repairs' then
grant update(status,assigned,notes,diagnostic_fee,quotation,completion) on repairs to authenticated;
elsif t='media' then
grant update(name),delete on media to authenticated;
else
execute format('grant insert,update,delete on %I to authenticated',t);
end if;
execute format('create trigger audit before insert or update or delete on %I for each row execute function audit_change()',t);
end loop;
end $$;
create policy self on profiles for select to authenticated using(id=auth.uid());
create policy references_content on content for select to authenticated using(permitted('products') or permitted('repairs'));
create policy references_media on media for select to authenticated using(permitted('products') or permitted('content'));
-- Anonymous traffic goes through Next. Only published catalogue rows are readable.
grant select on content,brands,media,products,product_images to anon;
create policy published on content for select to anon using(active);
create policy published on brands for select to anon using(active);
create policy published on products for select to anon using(active);
create policy gallery on product_images for select to anon using(exists(select from products where products.id=product_id));
create policy published on media for select to anon using(exists(select from products where main_image=media.id) or exists(select from content where image=media.id) or exists(select from product_images where image=media.id));
-- Hide internal and unpublished pricing fields even for direct REST requests.
revoke select on products from anon;
grant select(id,name,slug,sku,model,product_type,brand_id,category_id,description,specifications,storage,ram,colour,compatibility,condition,availability_status,featured,active,warranty_information,main_image,seo_title,seo_description,updated_at) on products to anon;
create view catalogue with (security_barrier=true) as
select p.id,p.name,p.slug,p.sku,p.model,p.product_type,p.description,p.specifications,p.storage,p.ram,p.colour,p.compatibility,p.condition,p.availability_status,p.featured,p.warranty_information,p.seo_title,p.seo_description,p.updated_at,
case when price_visibility then price end price,case when price_visibility and price is not null then previous_price end previous_price,
b.name brand,c.slug category,m.path photo,
array(select a.path from product_images g join media a on a.id=g.image where g.product_id=p.id order by g.position) gallery,
concat_ws(' ',p.name,p.model,p.sku,b.name) search
from products p left join brands b on b.id=p.brand_id and b.active left join content c on c.id=p.category_id and c.active left join media m on m.id=p.main_image where p.active;
revoke all on catalogue from public,anon,authenticated;
grant select on catalogue to anon,authenticated,service_role;
create view filters as select distinct product_type,brand,storage from catalogue;
grant select on filters to anon;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values ('media','media',true,4194304,array['image/webp']),('repairs','repairs',false,4194304,array['image/webp']);
-- Only server uploads. Private objects require repair permissions.
create policy repair_read on storage.objects for select to authenticated using(bucket_id='repairs' and public.permitted('repairs'));
create view repair_staff with (security_barrier=true) as
select id,name from profiles where active and permitted('repairs') and (role in ('Admin','Super Admin') or 'repairs'=any(permissions));
revoke all on repair_staff from public,anon,authenticated;
grant select on repair_staff to authenticated;
alter table repairs add constraint known_status check(status in ('New','Contacted','Diagnosing','Quotation Sent','Approved','In Progress','Ready for Collection','Completed','Cancelled'));
alter table content add constraint safe_slug check(slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
add constraint safe_url check(link is null or ((link like 'https://%' or (left(link,1)='/' and left(link,2)<>'//')) and position(chr(92) in link)=0 and link !~ '[[:space:][:cntrl:]]')),
add constraint safe_type check(product_type is null or product_type in ('phones','accessories'));
alter table products add constraint valid_specs check(jsonb_typeof(specifications)='object'),
add constraint safe_slug check(slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
commit;
