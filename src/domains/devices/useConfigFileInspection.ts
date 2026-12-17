import { useCallback, useRef, useState } from 'react';
import type { ConfigFileInspection } from './device.types';

/**
 * Inspecciona un backup .conf al seleccionarlo (serial, versión, VDOMs) descartando
 * respuestas obsoletas si el usuario cambia de archivo antes de que termine.
 */
export function useConfigFileInspection(onInspect?: (file: File) => Promise<ConfigFileInspection>) {
  const [inspection, setInspection] = useState<ConfigFileInspection | null>(null);
  const [isInspecting, setIsInspecting] = useState(false);
  const [inspectError, setInspectError] = useState<string | null>(null);
  const requestId = useRef(0);

  const reset = useCallback(() => {
    requestId.current += 1;
    setInspection(null);
    setIsInspecting(false);
    setInspectError(null);
  }, []);

  const inspect = useCallback(
    async (file: File) => {
      reset();
      if (!onInspect) return;
      const current = requestId.current;
      setIsInspecting(true);
      try {
        const result = await onInspect(file);
        if (current === requestId.current) setInspection(result);
      } catch (err: unknown) {
        if (current === requestId.current) {
          setInspectError(err instanceof Error ? err.message : 'No se pudo analizar el archivo.');
        }
      } finally {
        if (current === requestId.current) setIsInspecting(false);
      }
    },
    [onInspect, reset]
  );

  return { inspection, isInspecting, inspectError, inspect, reset };
}
