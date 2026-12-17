import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CreateDeviceModal } from '../CreateDeviceModal';

describe('CreateDeviceModal', () => {
  it('allows device creation without permission for the separate connectivity test', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const onTestConnection = vi.fn();

    render(
      <CreateDeviceModal
        isOpen
        onClose={vi.fn()}
        onSubmit={onSubmit}
        onTestConnection={onTestConnection}
        clients={[]}
        canTestConnection={false}
      />
    );

    fireEvent.change(screen.getByPlaceholderText('Nombre descriptivo del firewall'), {
      target: { value: 'FW-Test' },
    });
    fireEvent.change(screen.getByPlaceholderText('IP o FQDN del firewall'), {
      target: { value: 'firewall.example.test' },
    });
    fireEvent.change(screen.getByPlaceholderText('Pegar token global generado en FortiOS Admin'), {
      target: { value: 'fortigate-api-token' },
    });

    const submitButton = screen.getByRole('button', { name: 'Guardar Dispositivo' });
    expect(submitButton).toBeEnabled();
    fireEvent.click(submitButton);

    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
    expect(onTestConnection).not.toHaveBeenCalled();
  });
});
