import React from 'react';
import { GoogleLogin } from '@react-oauth/google';
import { useNavigate } from 'react-router-dom';
import { loginWithGoogle } from '../authService';
import { useAuth } from '../AuthContext';
import {
  USER_APPROVAL_PENDING_MESSAGE,
  isUserApprovalPendingError,
} from '../approvalErrors';
import { clearAuthToken } from '../../../core/tokenHelper';
import { parseApiError } from '../../../shared/utils/errorHandler';

export const GoogleLoginButton: React.FC = () => {
  const { login } = useAuth();
  const navigate = useNavigate();

  return (
    <GoogleLogin
      type="standard"
      theme="outline"
      size="large"
      shape="rectangular"
      text="signin_with"
      logo_alignment="left"
      onSuccess={async (credentialResponse) => {
        const token = credentialResponse.credential;
        if (!token) return;
        try {
          const resp = await loginWithGoogle(token);
          await login(resp);
        } catch (error) {
          if (isUserApprovalPendingError(error)) {
            clearAuthToken();
            navigate('/login', {
              replace: true,
              state: { approvalMessage: USER_APPROVAL_PENDING_MESSAGE },
            });
            return;
          }
          clearAuthToken();
          navigate('/login', {
            replace: true,
            state: {
              accountMessage:
                parseApiError(error).message ||
                'No fue posible iniciar sesión con esta cuenta.',
            },
          });
          console.error('Error al autenticar en el backend:', error);
        }
      }}
      onError={() => console.error('Google Login failed')}
    />
  );
};

export default GoogleLoginButton;