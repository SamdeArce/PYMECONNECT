-- ═══════════════════════════════════════════════════════════════════════════
-- PYMECONNECT · Flujo automático de registro y guardado de datos
--
--   Comerciante / administrador se registra en la plataforma
--     → la base crea su perfil (nombre, apellidos, teléfono, correo) automáticamente
--     → si es comerciante y escribió su negocio, se crea el comercio y aparece en el directorio
--   Comerciante edita "Mi negocio" → revisa → "Subir"
--     → guardar_mi_negocio() valida y guarda todo (comercio + horario) en una sola operación
--     → el comercio se ve en el directorio
--
-- SEGURIDAD
--   · El rol NUNCA lo decide el navegador: todo registro es "comerciante", salvo que traiga un código
--     de invitación válido, de un solo uso y con caducidad, generado por un administrador.
--     Los códigos se guardan como hash SHA-256 (nunca en texto plano).
--   · Un usuario no puede cambiarse rol/estado/nivel de acceso, ni marcar su negocio como verificado,
--     cambiar su estado o asignárselo a otra persona (triggers de protección).
--   · Toda la información se valida y limpia en la base, no solo en el navegador.
--   · Las imágenes solo se aceptan si están en el bucket público de la plataforma y en la carpeta del propio usuario.
--   · El correo se copia a perfiles.correo (lectura protegida por las políticas de perfiles).
--
-- Ejecutar UNA vez en Supabase → SQL Editor → Run. Es idempotente (se puede volver a correr).
-- NOTA: reemplaza los triggers anteriores de registro sobre auth.users (se listan en los mensajes NOTICE).
-- ═══════════════════════════════════════════════════════════════════════════

begin;

-- 0) Extensiones y columna de correo -----------------------------------------------------------
create extension if not exists pgcrypto with schema extensions;
alter table public.perfiles add column if not exists correo text;
grant select (correo) on public.perfiles to authenticated;   -- las filas siguen limitadas por RLS

-- 1) ¿Quién llama es administrador activo? (se lee de perfiles, protegido por RLS y triggers) -----
create or replace function public.pc_es_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.perfiles p
                 where p.id = auth.uid() and p.rol::text = 'admin' and p.estado::text = 'activo');
$$;
revoke all on function public.pc_es_admin() from public, anon;
grant execute on function public.pc_es_admin() to authenticated;

-- Texto limpio: sin caracteres de control, espacios recortados, largo máximo
create or replace function public.pc_limpiar(t text, maximo int) returns text
language sql immutable set search_path = '' as $$
  select nullif(left(btrim(regexp_replace(coalesce(t, ''), '[[:cntrl:]]+', ' ', 'g')), maximo), '');
$$;

-- 2) Invitaciones de administrador ------------------------------------------------------------------
create table if not exists public.admin_invitaciones (
  id          uuid primary key default gen_random_uuid(),
  codigo_hash text not null unique,
  creada_por  uuid not null references auth.users(id) on delete cascade,
  expira_en   timestamptz not null,
  usada_por   uuid references auth.users(id) on delete set null,
  usada_en    timestamptz,
  created_at  timestamptz not null default now()
);
alter table public.admin_invitaciones enable row level security;   -- sin políticas: solo vía funciones
revoke all on public.admin_invitaciones from anon, authenticated;

-- Genera un código (se muestra una sola vez). Solo administradores. Máximo 10 vigentes por admin.
create or replace function public.crear_invitacion_admin(p_horas int default 48)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_codigo text; v_expira timestamptz;
begin
  if not public.pc_es_admin() then raise exception 'No autorizado' using errcode = '42501'; end if;
  if (select count(*) from public.admin_invitaciones
       where creada_por = auth.uid() and usada_por is null and expira_en > now()) >= 10 then
    raise exception 'Tienes demasiadas invitaciones vigentes';
  end if;
  v_codigo := upper(encode(extensions.gen_random_bytes(6), 'hex'));            -- 12 caracteres
  v_codigo := substr(v_codigo, 1, 4) || '-' || substr(v_codigo, 5, 4) || '-' || substr(v_codigo, 9, 4);
  v_expira := now() + make_interval(hours => least(greatest(coalesce(p_horas, 48), 1), 168));
  insert into public.admin_invitaciones (codigo_hash, creada_por, expira_en)
  values (encode(extensions.digest(v_codigo, 'sha256'), 'hex'), auth.uid(), v_expira);
  return jsonb_build_object('codigo', v_codigo, 'expira_en', v_expira);
end $$;
revoke all on function public.crear_invitacion_admin(int) from public, anon;
grant execute on function public.crear_invitacion_admin(int) to authenticated;

-- 3) Registro automático: auth.users → perfiles (+ comercios) ------------------------------------
do $$
declare t record;
begin
  for t in
    select tg.tgname, p.proname from pg_trigger tg join pg_proc p on p.oid = tg.tgfoid
    join pg_namespace n on n.oid = p.pronamespace
    where tg.tgrelid = 'auth.users'::regclass and not tg.tgisinternal and n.nspname = 'public'
      and tg.tgname not in ('pc_trg_registro', 'pc_trg_correo')
  loop
    raise notice 'Se reemplaza el trigger anterior % (función public.%)', t.tgname, t.proname;
    execute format('drop trigger %I on auth.users', t.tgname);
  end loop;
end $$;

create or replace function public.pc_registrar_usuario() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  m          jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_nombre   text  := public.pc_limpiar(m ->> 'nombre', 60);
  v_apell    text  := coalesce(public.pc_limpiar(m ->> 'apellidos', 80), '');
  v_tel      text  := nullif(left(regexp_replace(coalesce(m ->> 'telefono', ''), '\D', '', 'g'), 15), '');
  v_negocio  text  := public.pc_limpiar(m ->> 'negocio', 120);
  v_dir      text  := public.pc_limpiar(m ->> 'direccion', 160);
  v_codigo   text  := upper(btrim(coalesce(m ->> 'codigo_admin', '')));
  v_cat      int;
  v_inv      uuid;
begin
  if v_nombre is null then v_nombre := split_part(coalesce(new.email, 'usuario'), '@', 1); end if;

  if v_codigo <> '' then
    -- Registro de administrador: el código debe existir, no estar usado ni caducado
    select id into v_inv from public.admin_invitaciones
     where codigo_hash = encode(extensions.digest(v_codigo, 'sha256'), 'hex')
       and usada_por is null and expira_en > now()
     for update;
    if v_inv is null then
      raise exception 'Código de invitación inválido o caducado' using errcode = '28000';
    end if;
    update public.admin_invitaciones set usada_por = new.id, usada_en = now() where id = v_inv;

    insert into public.perfiles (id, nombre, apellidos, telefono, correo, rol, estado)
    values (new.id, v_nombre, v_apell, v_tel, lower(new.email), 'admin', 'activo')
    on conflict (id) do nothing;
    -- el código no se queda guardado en los metadatos del usuario
    update auth.users set raw_user_meta_data = raw_user_meta_data - 'codigo_admin' where id = new.id;
    return new;
  end if;

  -- Registro de comerciante (valor por defecto; el navegador no puede elegir otro rol)
  insert into public.perfiles (id, nombre, apellidos, telefono, correo, rol, estado)
  values (new.id, v_nombre, v_apell, v_tel, lower(new.email), 'comerciante', 'activo')
  on conflict (id) do nothing;

  if v_negocio is not null and length(v_negocio) >= 2 then
    if (m ->> 'categoria_id') ~ '^\d{1,9}$' then
      select id into v_cat from public.categorias where id = (m ->> 'categoria_id')::int;
    end if;
    if not exists (select 1 from public.comercios where propietario_id = new.id) then
      insert into public.comercios (propietario_id, nombre, categoria_id, direccion, telefono, estado, verificado, es_ejemplo)
      values (new.id, v_negocio, v_cat, coalesce(v_dir, ''), coalesce(v_tel, ''), 'activo', false, false);
    end if;
  end if;
  return new;
end $$;

drop trigger if exists pc_trg_registro on auth.users;
create trigger pc_trg_registro after insert on auth.users
  for each row execute function public.pc_registrar_usuario();

-- Si el usuario cambia su correo, se actualiza en su perfil
create or replace function public.pc_sincronizar_correo() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.perfiles set correo = lower(new.email) where id = new.id;
  return new;
end $$;
drop trigger if exists pc_trg_correo on auth.users;
create trigger pc_trg_correo after update of email on auth.users
  for each row when (old.email is distinct from new.email) execute function public.pc_sincronizar_correo();

-- Rellenar el correo de los perfiles que ya existían
update public.perfiles p set correo = lower(u.email) from auth.users u where u.id = p.id and p.correo is null;

-- 4) Protección de campos sensibles --------------------------------------------------------------
-- Perfiles: un usuario normal no puede cambiar su rol, estado, nivel de acceso ni correo
create or replace function public.pc_proteger_perfil() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- current_user = 'authenticated' solo en peticiones directas del navegador (no en funciones seguras)
  if current_user in ('authenticated', 'anon') and not public.pc_es_admin() then
    new.rol := old.rol; new.estado := old.estado; new.nivel_acceso := old.nivel_acceso; new.correo := old.correo;
  end if;
  return new;
end $$;
drop trigger if exists pc_trg_proteger_perfil on public.perfiles;
create trigger pc_trg_proteger_perfil before update on public.perfiles
  for each row execute function public.pc_proteger_perfil();

-- Comercios: el comerciante no puede verificarse, cambiar el estado ni el dueño
create or replace function public.pc_proteger_comercio() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') and not public.pc_es_admin() then
    if tg_op = 'INSERT' then
      new.propietario_id := auth.uid(); new.verificado := false; new.estado := 'activo'; new.es_ejemplo := false;
    else
      new.propietario_id := old.propietario_id; new.verificado := old.verificado;
      new.estado := old.estado; new.es_ejemplo := old.es_ejemplo;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists pc_trg_proteger_comercio on public.comercios;
create trigger pc_trg_proteger_comercio before insert or update on public.comercios
  for each row execute function public.pc_proteger_comercio();

-- 5) Guardar "Mi negocio" en una sola operación validada ---------------------------------------------
create or replace function public.guardar_mi_negocio(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid   uuid := auth.uid();
  v_id    uuid;
  v_nom   text := public.pc_limpiar(p ->> 'nombre', 120);
  v_desc  text := public.pc_limpiar(p ->> 'descripcion', 600);
  v_dir   text := public.pc_limpiar(p ->> 'direccion', 160);
  v_tel   text := regexp_replace(coalesce(p ->> 'telefono', ''), '\D', '', 'g');
  v_wa    text := regexp_replace(coalesce(p ->> 'whatsapp', ''), '\D', '', 'g');
  v_redes text := public.pc_limpiar(p ->> 'redes_sociales', 100);
  v_foto  text := nullif(btrim(coalesce(p ->> 'foto_url', '')), '');
  v_logo  text := nullif(btrim(coalesce(p ->> 'logo_url', '')), '');
  v_cat   int;
  v_lat   numeric; v_lng numeric;
  v_img   text;
  h       jsonb;
  v_dias  int[] := '{}';
begin
  if v_uid is null then raise exception 'Inicia sesión para guardar' using errcode = '42501'; end if;
  if not exists (select 1 from public.perfiles where id = v_uid and rol::text = 'comerciante' and estado::text = 'activo') then
    raise exception 'Solo una cuenta de comerciante activa puede guardar un negocio' using errcode = '42501';
  end if;

  -- Validaciones (las mismas que en el navegador, pero aquí no se pueden saltar)
  if v_nom is null or length(v_nom) < 2 then raise exception 'El nombre del negocio debe tener entre 2 y 120 caracteres'; end if;
  if (p ->> 'categoria_id') !~ '^\d{1,9}$' then raise exception 'Selecciona una categoría'; end if;
  select id into v_cat from public.categorias where id = (p ->> 'categoria_id')::int;
  if v_cat is null then raise exception 'La categoría no existe'; end if;
  if v_dir is null or length(v_dir) < 5 then raise exception 'Escribe la dirección (calle, número y colonia)'; end if;
  if v_tel !~ '^\d{10}$' then raise exception 'El teléfono debe tener 10 dígitos'; end if;
  if v_wa <> '' and v_wa !~ '^\d{10}$' then raise exception 'El WhatsApp debe tener 10 dígitos'; end if;

  -- Imágenes: solo del bucket de la plataforma y de la carpeta del propio usuario
  v_img := '^https://[a-z0-9]+\.supabase\.co/storage/v1/object/public/fotos-comercios/' || v_uid::text || '/[A-Za-z0-9-]+\.(jpg|png)$';
  if v_foto is not null and v_foto !~ v_img then raise exception 'La fotografía no es válida'; end if;
  if v_logo is not null and v_logo !~ v_img then raise exception 'El logotipo no es válido'; end if;

  if jsonb_typeof(p -> 'latitud') = 'number' and jsonb_typeof(p -> 'longitud') = 'number' then
    v_lat := (p ->> 'latitud')::numeric; v_lng := (p ->> 'longitud')::numeric;
    if v_lat not between -90 and 90 or v_lng not between -180 and 180 then raise exception 'La ubicación no es válida'; end if;
  end if;

  if jsonb_typeof(p -> 'horarios') <> 'array' or jsonb_array_length(p -> 'horarios') <> 7 then
    raise exception 'El horario debe incluir los 7 días';
  end if;
  for h in select * from jsonb_array_elements(p -> 'horarios') loop
    if (h ->> 'dia_semana') !~ '^[0-6]$' or ((h ->> 'dia_semana')::int) = any(v_dias) then raise exception 'Horario inválido'; end if;
    v_dias := v_dias || (h ->> 'dia_semana')::int;
    if not coalesce((h ->> 'cerrado')::boolean, false) then
      if (h ->> 'abre') !~ '^([01]\d|2[0-3]):[0-5]\d$' or (h ->> 'cierra') !~ '^([01]\d|2[0-3]):[0-5]\d$'
         or (h ->> 'abre') >= (h ->> 'cierra') then
        raise exception 'Revisa el horario: la hora de cierre debe ser después de la apertura';
      end if;
    end if;
  end loop;

  -- Guardar comercio (uno por comerciante)
  select id into v_id from public.comercios where propietario_id = v_uid order by created_at limit 1;
  if v_id is null then
    insert into public.comercios (propietario_id, nombre, categoria_id, descripcion, direccion, telefono, whatsapp,
                                  redes_sociales, foto_url, logo_url, latitud, longitud, estado, verificado, es_ejemplo)
    values (v_uid, v_nom, v_cat, v_desc, v_dir, v_tel, nullif(v_wa, ''), v_redes, v_foto, v_logo, v_lat, v_lng, 'activo', false, false)
    returning id into v_id;
  else
    update public.comercios set nombre = v_nom, categoria_id = v_cat, descripcion = v_desc, direccion = v_dir,
           telefono = v_tel, whatsapp = nullif(v_wa, ''), redes_sociales = v_redes, foto_url = v_foto, logo_url = v_logo,
           latitud = v_lat, longitud = v_lng, updated_at = now()
     where id = v_id;
  end if;

  -- Guardar horario (se reemplaza completo)
  delete from public.horarios where comercio_id = v_id;
  insert into public.horarios (comercio_id, dia_semana, abre, cierra, cerrado)
  select v_id, (x ->> 'dia_semana')::int,
         case when coalesce((x ->> 'cerrado')::boolean, false) then null else (x ->> 'abre')::time end,
         case when coalesce((x ->> 'cerrado')::boolean, false) then null else (x ->> 'cierra')::time end,
         coalesce((x ->> 'cerrado')::boolean, false)
    from jsonb_array_elements(p -> 'horarios') x;

  return jsonb_build_object(
    'id', v_id,
    'estado', (select estado::text from public.comercios where id = v_id),
    'en_directorio', exists (select 1 from public.directorio d where d.id = v_id));
end $$;
revoke all on function public.guardar_mi_negocio(jsonb) from public, anon;
grant execute on function public.guardar_mi_negocio(jsonb) to authenticated;

commit;

-- Avisar a la API (PostgREST) que hay funciones nuevas, para que la app las encuentre sin esperar
notify pgrst, 'reload schema';

-- Comprobación: triggers instalados
select tgname as trigger, tgrelid::regclass as tabla
from pg_trigger where tgname like 'pc_trg_%' order by 1;
