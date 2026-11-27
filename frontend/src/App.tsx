import React from 'react';
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import { SigmaStoreProvider } from './store/SigmaStore';
import { MainLayout } from './layouts/MainLayout';
import { LoginPage } from './pages/LoginPage';
import { ProtectedRoute } from './components/ProtectedRoute';
import { Dashboard } from './pages/Dashboard';
import { CustomersListing } from './pages/customers/CustomersListing';
import { CustomersAdd } from './pages/customers/CustomersAdd';
import { RenewalAssistant } from './pages/customers/RenewalAssistant';
import { CustomersStatistics } from './pages/customers/CustomersStatistics';
import { LiveConnections } from './pages/customers/LiveConnections';
import { CustomersMigration } from './pages/customers/CustomersMigration';
import { CustomersDeleted } from './pages/customers/CustomersDeleted';
import { ResellersListing } from './pages/resellers/ResellersListing';
import { ResellersAdd } from './pages/resellers/ResellersAdd';
import { SourceResellersPage } from './pages/resellers/SourceResellersPage';
import { CreditTransactions } from './pages/resellers/CreditTransactions';
import { MonthlyBillingPage } from './pages/billing/MonthlyBillingPage';
import { PaymentsSettingsPage } from './pages/billing/PaymentsSettingsPage';
import { WhatsAppBotPage } from './pages/automation/WhatsAppBotPage';
import { AnnouncementsPage } from './pages/AnnouncementsPage';
import { BrandSettings } from './pages/settings/BrandSettings';
import { CustomDomainPage } from './pages/settings/CustomDomainPage';
import { AccountSettings } from './pages/AccountSettings';
import { AccountSecurity } from './pages/AccountSecurity';
import { ActiveSessions } from './pages/ActiveSessions';
import { SupportTickets } from './pages/SupportTickets';
import { ClientModalTemplateEditor } from './pages/settings/ClientModalTemplateEditor';
import { APP_CONFIG, applyBrandStyles } from './config/appConfig';
import { ErrorBoundary } from './components/ErrorBoundary';

export const App: React.FC = () => {
  React.useEffect(() => {
    applyBrandStyles(APP_CONFIG);
    if (typeof document !== 'undefined' && APP_CONFIG.appName) {
      document.title = APP_CONFIG.appName;
    }
  }, []);

  return (
    <ErrorBoundary>
      <SigmaStoreProvider>
        <HashRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />

            <Route element={<ProtectedRoute />}>
              <Route path="/" element={<MainLayout />}>
                <Route index element={<Navigate to="/dashboard" replace />} />
                <Route path="dashboard" element={<Dashboard />} />

                {/* Customers */}
                <Route path="customers" element={<CustomersListing />} />
                <Route path="customers/add" element={<CustomersAdd />} />
                <Route path="customers/renewal-assistant" element={<RenewalAssistant />} />
                <Route path="customers/statistics" element={<CustomersStatistics />} />
                <Route path="customers/live-connections" element={<LiveConnections />} />
                <Route path="customers/migration" element={<CustomersMigration />} />
                <Route path="customers/deleted" element={<CustomersDeleted />} />
                <Route path="renewals" element={<RenewalAssistant />} />

                {/* Resellers & Billing */}
                <Route path="resellers" element={<ResellersListing billingFilter="prepaid" />} />
                <Route path="resellers/postpaid" element={<ResellersListing billingFilter="postpaid" />} />
                <Route path="resellers/source" element={<SourceResellersPage />} />
                <Route path="resellers/add" element={<ResellersAdd />} />
                <Route path="resellers/credit-transactions" element={<CreditTransactions />} />
                <Route path="billing/monthly" element={<MonthlyBillingPage />} />
                <Route path="payments" element={<PaymentsSettingsPage />} />

                {/* Suite & Master Settings */}
                <Route path="automation/whatsapp" element={<WhatsAppBotPage />} />
                <Route path="support-tickets" element={<SupportTickets />} />
                <Route path="integrations" element={<Navigate to="/dashboard" replace />} />
                <Route path="notices" element={<AnnouncementsPage />} />
                <Route path="settings/brand" element={<Navigate to="/dashboard" replace />} />
                <Route path="settings/branding" element={<Navigate to="/dashboard" replace />} />
                <Route path="settings/modal" element={<BrandSettings defaultTab="modal" />} />
                <Route path="settings/client-modal" element={<BrandSettings defaultTab="modal" />} />
                <Route path="settings/client-modal-template" element={<ClientModalTemplateEditor />} />
                <Route path="settings/domain" element={<CustomDomainPage />} />

                {/* Account */}
                <Route path="account" element={<AccountSettings />} />
                <Route path="account-settings" element={<AccountSettings />} />
                <Route path="account/settings" element={<AccountSettings />} />
                <Route path="account-security" element={<AccountSecurity />} />
                <Route path="account/security" element={<ActiveSessions />} />
                <Route path="active-sessions" element={<ActiveSessions />} />
                <Route path="profile" element={<AccountSettings />} />
                <Route path="*" element={<Navigate to="/dashboard" replace />} />
              </Route>
            </Route>

            <Route path="*" element={<Navigate to="/login" replace />} />
          </Routes>
        </HashRouter>
      </SigmaStoreProvider>
    </ErrorBoundary>
  );
};

export default App;
