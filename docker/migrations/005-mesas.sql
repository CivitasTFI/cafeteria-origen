-- Añade la relación tipada con mesas sin borrar la mesa textual histórica.
CREATE TABLE IF NOT EXISTS mesas (
    numero INTEGER PRIMARY KEY CHECK (numero > 0)
);

ALTER TABLE pedidos
    ADD COLUMN IF NOT EXISTS mesa_id INTEGER;

WITH valores_convertibles AS (
    SELECT CASE
             WHEN mesa ~ '^[1-9][0-9]{0,9}$' THEN mesa::BIGINT
             ELSE NULL
           END AS numero
      FROM pedidos
     WHERE mesa_id IS NULL
)
INSERT INTO mesas (numero)
SELECT DISTINCT numero::INTEGER
  FROM valores_convertibles
 WHERE numero BETWEEN 1 AND 2147483647
ON CONFLICT (numero) DO NOTHING;

WITH valores_convertibles AS (
    SELECT id,
           CASE
             WHEN mesa ~ '^[1-9][0-9]{0,9}$' THEN mesa::BIGINT
             ELSE NULL
           END AS numero
      FROM pedidos
     WHERE mesa_id IS NULL
)
UPDATE pedidos AS pedido
   SET mesa_id = valores_convertibles.numero::INTEGER
  FROM valores_convertibles
 WHERE pedido.id = valores_convertibles.id
   AND valores_convertibles.numero BETWEEN 1 AND 2147483647;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
          FROM pg_constraint
         WHERE conrelid = 'pedidos'::regclass
           AND conname = 'pedidos_mesa_id_fkey'
    ) THEN
        ALTER TABLE pedidos
            ADD CONSTRAINT pedidos_mesa_id_fkey
            FOREIGN KEY (mesa_id) REFERENCES mesas(numero) ON DELETE RESTRICT
            NOT VALID;
    END IF;
END
$$;

ALTER TABLE pedidos VALIDATE CONSTRAINT pedidos_mesa_id_fkey;

-- Los registros no convertibles siguen disponibles por su valor textual.
-- Revisar `mesa IS NOT NULL AND mesa_id IS NULL` antes de retirar `mesa`.
