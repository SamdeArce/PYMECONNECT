-- ═══════════════════════════════════════════════════════════════════════════
-- PYMECONNECT · Diagnóstico del guardado de "Mi negocio"
-- Solo LEE información (no cambia nada). Pégalo en Supabase → SQL Editor → Run.
-- Cada fila con ok = false es algo que falta para que guardar_mi_negocio() funcione.
-- ═══════════════════════════════════════════════════════════════════════════
with cols(tabla, columna) as (values
  ('comercios','id'), ('comercios','propietario_id'), ('comercios','nombre'), ('comercios','categoria_id'),
  ('comercios','descripcion'), ('comercios','direccion'), ('comercios','telefono'), ('comercios','whatsapp'),
  ('comercios','redes_sociales'), ('comercios','foto_url'), ('comercios','logo_url'), ('comercios','latitud'),
  ('comercios','longitud'), ('comercios','estado'), ('comercios','verificado'), ('comercios','es_ejemplo'),
  ('comercios','created_at'), ('comercios','updated_at'),
  ('horarios','comercio_id'), ('horarios','dia_semana'), ('horarios','abre'), ('horarios','cierra'), ('horarios','cerrado'),
  ('perfiles','id'), ('perfiles','rol'), ('perfiles','estado'), ('perfiles','nivel_acceso'), ('perfiles','correo'),
  ('categorias','id')
)
select 1 as orden, 'Función guardar_mi_negocio instalada' as revision,
       exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
               where n.nspname = 'public' and p.proname = 'guardar_mi_negocio') as ok,
       'Si es false: corre supabase/flujo_registro_automatico.sql completo' as detalle
union all
select 2, 'Vista directorio existe',
       exists (select 1 from information_schema.views where table_schema = 'public' and table_name = 'directorio'),
       'La función la usa al final para saber si el comercio ya aparece'
union all
select 3, 'comercios.id es de tipo uuid',
       coalesce((select data_type = 'uuid' from information_schema.columns
                 where table_schema = 'public' and table_name = 'comercios' and column_name = 'id'), false),
       'Tipo actual: ' || coalesce((select data_type from information_schema.columns
                 where table_schema = 'public' and table_name = 'comercios' and column_name = 'id'), 'no existe')
union all
select 4, 'Columna ' || c.tabla || '.' || c.columna,
       exists (select 1 from information_schema.columns i
               where i.table_schema = 'public' and i.table_name = c.tabla and i.column_name = c.columna),
       coalesce((select 'Tipo: ' || data_type from information_schema.columns i
                 where i.table_schema = 'public' and i.table_name = c.tabla and i.column_name = c.columna), 'FALTA')
from cols c
union all
select 5, 'Cuenta ' || coalesce(u.email, '?') || ' → rol ' || coalesce(to_jsonb(p) ->> 'rol', 'sin perfil') || ', estado ' || coalesce(to_jsonb(p) ->> 'estado', '—'),
       coalesce(to_jsonb(p) ->> 'rol' = 'comerciante' and to_jsonb(p) ->> 'estado' = 'activo', false),
       'Solo una cuenta con rol comerciante y estado activo puede guardar'
from auth.users u left join public.perfiles p on p.id = u.id
order by orden, ok, revision;
