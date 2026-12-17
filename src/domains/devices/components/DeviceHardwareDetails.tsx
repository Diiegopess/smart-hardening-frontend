import type { ConnectivityCheckResult, DevicePartition } from '../device.types';

interface DeviceHardwareDetailsProps {
  device: Pick<ConnectivityCheckResult,
    'platform_type' | 'hardware_model' | 'has_disk' | 'max_vdoms' | 'interfaces' | 'vdoms'>;
  partitions?: DevicePartition[];
  pendingRegistration?: boolean;
}

export function DeviceHardwareDetails({
  device,
  partitions = [],
  pendingRegistration = false,
}: DeviceHardwareDetailsProps) {
  // Durante el registro vienen del sondeo; en un equipo guardado, de sus particiones VDOM.
  const vdoms = device.vdoms?.length
    ? device.vdoms
    : partitions
      .filter((partition) => partition.kind === 'vdom' && partition.is_active)
      .map((partition) => partition.name);
  const interfaces = device.interfaces ?? [];

  return (
    <section aria-label="Hardware e interfaces detectados" className="space-y-3 rounded-lg border border-ui bg-canvas p-3 text-xs">
      <h4 className="font-bold text-foreground">Hardware e interfaces detectados</h4>
      <p className="text-secondary">Información de solo lectura obtenida del dispositivo.</p>
      <dl className="grid grid-cols-2 gap-3">
        <div>
          <dt className="text-secondary">Plataforma</dt>
          <dd className="font-medium text-foreground">
            {device.platform_type === 'HARDWARE' ? 'Hardware' : device.platform_type === 'VIRTUAL' ? 'Virtual' : 'No detectada'}
          </dd>
        </div>
        <div>
          <dt className="text-secondary">Modelo</dt>
          <dd className="break-words font-mono text-foreground">{device.hardware_model || 'No detectado'}</dd>
        </div>
        <div>
          <dt className="text-secondary">Disco local</dt>
          <dd className="font-medium text-foreground">
            {device.has_disk === true ? 'Con disco' : device.has_disk === false ? 'Sin disco' : 'No detectado'}
          </dd>
        </div>
        <div>
          <dt className="text-secondary">Límite de VDOMs</dt>
          <dd className="font-medium text-foreground">{device.max_vdoms ?? 'No detectado'}</dd>
        </div>
      </dl>
      <div>
        <h5 className="mb-1 font-bold text-foreground">VDOMs detectadas ({vdoms.length})</h5>
        {vdoms.length === 0 ? (
          <p className="text-secondary">No se detectaron VDOMs.</p>
        ) : (
          <ul aria-label="VDOMs detectadas" className="flex flex-wrap gap-1.5">
            {vdoms.map((name) => (
              <li key={name} className="rounded bg-purple-50 px-2 py-0.5 font-mono text-purple-800 dark:bg-purple-950/50 dark:text-accent">{name}</li>
            ))}
          </ul>
        )}
      </div>
      <div>
        <h5 className="mb-2 font-bold text-foreground">Interfaces ({interfaces.length})</h5>
        {interfaces.length === 0 ? (
          <p className="text-secondary">
            {pendingRegistration
              ? 'No se detectaron interfaces físicas, switches hardware ni agregadas.'
              : 'No hay interfaces registradas. Sincroniza el inventario del dispositivo para actualizarlas.'}
          </p>
        ) : (
          <div className="max-h-56 overflow-auto">
            <table className="w-full text-left">
              <caption className="sr-only">Interfaces mapeadas del dispositivo</caption>
              <thead className="text-secondary">
                <tr>
                  <th scope="col" className="p-1">Nombre</th>
                  <th scope="col" className="p-1">Tipo</th>
                  <th scope="col" className="p-1">Rol</th>
                  <th scope="col" className="p-1">Gestión</th>
                  <th scope="col" className="p-1">Partición</th>
                </tr>
              </thead>
              <tbody>
                {interfaces.map((entry) => (
                  <tr key={entry.name} className="border-t border-ui">
                    <td className="p-1 font-mono">{entry.name}</td>
                    <td className="p-1">
                      {entry.type === 'PHYSICAL' ? 'Física' : entry.type === 'HARD_SWITCH' ? 'Switch hardware' : 'Agregada'}
                    </td>
                    <td className="p-1">
                      <span className="rounded bg-blue-50 px-1.5 py-0.5 text-blue-800">
                        {entry.role === 'UNDEFINED' ? 'Sin definir' : entry.role}
                      </span>
                    </td>
                    <td className="p-1">{entry.is_management ? 'MGMT' : 'No'}</td>
                    <td className="p-1">
                      {'partition_id' in entry && entry.partition_id
                        ? partitions.find((partition) => partition.id === entry.partition_id)?.name ?? entry.partition_id
                        : 'vdom' in entry && entry.vdom ? entry.vdom : 'Sin asignar'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
