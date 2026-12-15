-- ═══════════════════════════════════════════════════════════════════════════
-- PYMECONNECT · Endurecimiento de seguridad (diciembre 2026)
-- Se puede volver a ejecutar sin problema (idempotente). No borra datos.
--
--  1) Quita permisos de ejecución innecesarios a funciones internas (triggers)
--  2) Fija el search_path de set_updated_at
--  3) Límites de longitud y formato en la base (no solo en la página)
--  4) Imágenes solo desde el almacenamiento del proyecto (o Unsplash, para los datos de muestra)
--  5) Máximo 100 productos por comercio
--  6) Máximo 60 fotos y 15 documentos por usuario en el almacenamiento
-- ═══════════════════════════════════════════════════════════════════════════

-- 1) Funciones de trigger: nadie debe llamarlas desde la API (/rest/v1/rpc/...).
--    Los triggers siguen funcionando igual: Postgres no revisa este permiso al dispararlos.
do $$
declare f text;
begin
  foreach f in array array[
    'public.pc_registrar_usuario()', 'public.pc_sincronizar_correo()',
    'public.proteger_campos_comercio()', 'public.proteger_campos_perfil()',
    'public.sincronizar_verificacion()', 'public.pc_proteger_comercio()',
    'public.pc_proteger_perfil()', 'public.set_updated_at()'
  ] loop
    if to_regprocedure(f) is not null then
      execute format('revoke execute on function %s from public, anon, authenticated', f);
    end if;
  end loop;
end $$;

-- 2) search_path fijo (evita que alguien "suplante" funciones del sistema)
alter function public.set_updated_at() set search_path = '';

-- 3) y 4) Límites de longitud, formato e imágenes permitidas
do $$
declare
  img text := '^https://(zyfhrcitvwprepzturxh\.supabase\.co/storage/v1/object/public/fotos-comercios/|images\.unsplash\.com/)';
  tel text := '^[0-9 +()-]{0,20}$';
begin
  -- comercios
  alter table public.comercios drop constraint if exists pc_comercios_direccion_len;
  alter table public.comercios add constraint pc_comercios_direccion_len check (char_length(direccion) <= 200);
  alter table public.comercios drop constraint if exists pc_comercios_telefono_fmt;
  execute format('alter table public.comercios add constraint pc_comercios_telefono_fmt check (telefono is null or telefono ~ %L)', tel);
  alter table public.comercios drop constraint if exists pc_comercios_whatsapp_fmt;
  execute format('alter table public.comercios add constraint pc_comercios_whatsapp_fmt check (whatsapp is null or whatsapp ~ %L)', tel);
  alter table public.comercios drop constraint if exists pc_comercios_redes_len;
  alter table public.comercios add constraint pc_comercios_redes_len check (redes_sociales is null or char_length(redes_sociales) <= 150);
  alter table public.comercios drop constraint if exists pc_comercios_foto_url;
  execute format('alter table public.comercios add constraint pc_comercios_foto_url check (foto_url is null or (char_length(foto_url) <= 500 and foto_url ~ %L))', img);
  alter table public.comercios drop constraint if exists pc_comercios_logo_url;
  execute format('alter table public.comercios add constraint pc_comercios_logo_url check (logo_url is null or (char_length(logo_url) <= 500 and logo_url ~ %L))', img);

  -- productos
  alter table public.productos drop constraint if exists pc_productos_imagen_url;
  execute format('alter table public.productos add constraint pc_productos_imagen_url check (imagen_url is null or (char_length(imagen_url) <= 500 and imagen_url ~ %L))', img);

  -- perfiles
  alter table public.perfiles drop constraint if exists pc_perfiles_nombre_len;
  alter table public.perfiles add constraint pc_perfiles_nombre_len check (char_length(nombre) <= 80);
  alter table public.perfiles drop constraint if exists pc_perfiles_apellidos_len;
  alter table public.perfiles add constraint pc_perfiles_apellidos_len check (char_length(apellidos) <= 100);
  alter table public.perfiles drop constraint if exists pc_perfiles_telefono_fmt;
  execute format('alter table public.perfiles add constraint pc_perfiles_telefono_fmt check (telefono is null or telefono ~ %L)', tel);

  -- verificaciones
  alter table public.verificaciones drop constraint if exists pc_verif_rfc_len;
  alter table public.verificaciones add constraint pc_verif_rfc_len check (rfc is null or char_length(rfc) <= 13);
  alter table public.verificaciones drop constraint if exists pc_verif_nota_len;
  alter table public.verificaciones add constraint pc_verif_nota_len check (nota_admin is null or char_length(nota_admin) <= 1000);
end $$;

-- 5) Máximo 100 productos por comercio (evita llenar la base con registros basura)
create or replace function public.pc_limite_productos() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.productos where comercio_id = new.comercio_id) >= 100 then
    raise exception 'Llegaste al máximo de 100 productos por negocio' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function public.pc_limite_productos() from public, anon, authenticated;
drop trigger if exists pc_trg_limite_productos on public.productos;
create trigger pc_trg_limite_productos before insert on public.productos
  for each row execute function public.pc_limite_productos();

-- 6) Cuota de archivos por usuario en el almacenamiento.
--    Cuenta los archivos de la carpeta del propio usuario (las políticas de lectura no dejan contarlos directo).
create or replace function public.pc_total_archivos(p_bucket text) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::int from storage.objects
   where bucket_id = p_bucket and (storage.foldername(name))[1] = auth.uid()::text;
$$;
revoke execute on function public.pc_total_archivos(text) from public, anon;
grant execute on function public.pc_total_archivos(text) to authenticated;

alter policy fotos_insert on storage.objects
  with check (bucket_id = 'fotos-comercios' and public.es_comerciante()
              and (storage.foldername(name))[1] = auth.uid()::text
              and public.pc_total_archivos('fotos-comercios') < 60);

alter policy docs_insert on storage.objects
  with check (bucket_id = 'documentos-verificacion' and public.es_comerciante()
              and (storage.foldername(name))[1] = auth.uid()::text
              and public.pc_total_archivos('documentos-verificacion') < 15);

notify pgrst, 'reload schema';
