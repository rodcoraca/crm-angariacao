import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';
import LandingPage from './pages/LandingPage';
import IntegrationCallback from './pages/IntegrationCallback';
import LegalPage, { getLegalRoute } from './pages/LegalPage';
import { ThemeProvider } from './theme/ThemeContext';

const root = ReactDOM.createRoot(document.getElementById('root'));

const hostname = window.location.hostname;

const isLocal =
  hostname === "localhost" ||
  hostname === "127.0.0.1";

const isAppDomain =
  hostname === "app.osflow.pt";

const forceLanding =
  window.location.search.includes("landing");

const isIntegrationCallbackRoute =
  window.location.pathname === "/integrations/callback";

const legalRoute = getLegalRoute(window.location.pathname);

root.render(
  legalRoute ? (
    <LegalPage
      document={legalRoute.document}
      language={legalRoute.language}
    />
  ) : isIntegrationCallbackRoute ? (
    <ThemeProvider>
      <IntegrationCallback />
    </ThemeProvider>
  ) : isAppDomain || (isLocal && !forceLanding) ? (
    <ThemeProvider>
      <App />
    </ThemeProvider>
  ) : (
    <LandingPage />
  )
);

/*const isLandingRoute =
  window.location.pathname === '/landing';

  root.render(
  isIntegrationCallbackRoute ? (
    <ThemeProvider>
      <IntegrationCallback />
    </ThemeProvider>
  ) : isLandingRoute ? (
    <LandingPage />
  ) : (
    <ThemeProvider>
      <App />
    </ThemeProvider>
  )
);*/