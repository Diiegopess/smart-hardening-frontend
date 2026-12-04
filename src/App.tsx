import React from 'react';
import './App.css';
import { GoogleOAuthProvider } from '@react-oauth/google';
import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from './domains/auth/AuthContext';
import { AppRoutes } from './routes/AppRoutes';
import Navbar from './shared/components/Navbar';
import { ThemeProvider } from './shared/theme/ThemeProvider';
import { GOOGLE_CLIENT_ID } from './core/config';

const App: React.FC = () => {
  return (
    <ThemeProvider>
      <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID} locale="es">
        <BrowserRouter>
          <AuthProvider>
            <Navbar />
            <AppRoutes />
          </AuthProvider>
        </BrowserRouter>
      </GoogleOAuthProvider>
    </ThemeProvider>
  );
};

export default App;
