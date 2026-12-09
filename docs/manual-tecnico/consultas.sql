-- Consultas ejecutadas (solo lectura) contra la base Supabase del proyecto
-- nmgogfvfkqgjtlavdwmb (PostgreSQL 17.12). Resultados en REPORTE_DBA.md.

SELECT version();

SELECT extname, extversion FROM pg_extension ORDER BY extname;

SELECT schemaname, tablename, rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY tablename;

SELECT id, name, public, file_size_limit, allowed_mime_types
FROM storage.buckets;

-- Verificación adicional
SELECT schemaname, tablename, policyname, permissive, roles, cmd
FROM pg_policies
WHERE schemaname IN ('public', 'storage')
ORDER BY schemaname, tablename, policyname;

SELECT nspname
FROM pg_namespace
WHERE nspname NOT LIKE 'pg_%' AND nspname <> 'information_schema'
ORDER BY nspname;

SELECT to_regclass('public._prisma_migrations')::text AS migrations_table;
