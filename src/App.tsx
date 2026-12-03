import React, { useState, useEffect, lazy, Suspense } from 'react';
import { Layout } from './components/layout/Layout';
import { PublicLandingPage } from './pages/PublicLandingPage';
import { PublicCatalogPage } from './pages/PublicCatalogPage';
import { PropertyModal } from './components/properties/PropertyModal';
import { DealModal } from './components/pipeline/DealModal';
import { ContactModal } from './components/contacts/ContactModal';
import { AppointmentModal } from './components/calendar/AppointmentModal';
import { TaskModal } from './components/tasks/TaskModal';
import { ToastContainer } from './components/common/ToastContainer';
import { useCRM } from './context/CRMContext';
import { LoginPage } from './pages/LoginPage';
import { Page, Appointment } from './types';

// Code-Splitting: páginas pesadas del CRM se cargan bajo demanda para que el Portal Público vuele en móvil
const DashboardPage = lazy(() => import('./pages/Dashboard').then((m) => ({ default: m.DashboardPage })));
const PropertiesPage = lazy(() => import('./pages/Properties').then((m) => ({ default: m.PropertiesPage })));
const PipelinePage = lazy(() => import('./pages/Pipeline').then((m) => ({ default: m.PipelinePage })));
const TasksPage = lazy(() => import('./pages/TasksPage').then((m) => ({ default: m.TasksPage })));
const MessagesPage = lazy(() => import('./pages/Messages').then((m) => ({ default: m.MessagesPage })));
const ContactsPage = lazy(() => import('./pages/Contacts').then((m) => ({ default: m.ContactsPage })));
const ClientsPanel = lazy(() => import('./components/finances/ClientsPanel').then((m) => ({ default: m.ClientsPanel })));
const CalendarPage = lazy(() => import('./pages/CalendarPage').then((m) => ({ default: m.CalendarPage })));
const ContractsPage = lazy(() => import('./pages/ContractsPage').then((m) => ({ default: m.ContractsPage })));
const AICopilotPage = lazy(() => import('./pages/AICopilotPage').then((m) => ({ default: m.AICopilotPage })));
const AIAssistantsPage = lazy(() => import('./pages/AIAssistantsPage').then((m) => ({ default: m.AIAssistantsPage })));
const CampaignsPage = lazy(() => import('./pages/CampaignsPage').then((m) => ({ default: m.CampaignsPage })));
const FinancesPage = lazy(() => import('./pages/FinancesPage').then((m) => ({ default: m.FinancesPage })));
const AdministrationPage = lazy(() => import('./pages/AdministrationPage').then((m) => ({ default: m.AdministrationPage })));
const WhatsAppConfigPage = lazy(() => import('./pages/WhatsAppConfigPage').then((m) => ({ default: m.WhatsAppConfigPage })));
const MessengerConfigPage = lazy(() => import('./pages/MessengerConfigPage').then((m) => ({ default: m.MessengerConfigPage })));
const InstagramConfigPage = lazy(() => import('./pages/InstagramConfigPage').then((m) => ({ default: m.InstagramConfigPage })));
const HubspotConfigPage = lazy(() => import('./pages/HubspotConfigPage').then((m) => ({ default: m.HubspotConfigPage })));
const PrivacyPolicyPage = lazy(() => import('./pages/PrivacyPolicyPage').then((m) => ({ default: m.PrivacyPolicyPage })));
const TermsOfServicePage = lazy(() => import('./pages/TermsOfServicePage').then((m) => ({ default: m.TermsOfServicePage })));
const DataDeletionPage = lazy(() => import('./pages/DataDeletionPage').then((m) => ({ default: m.DataDeletionPage })));

const PageLoader = () => (
  <div className="min-h-[320px] flex items-center justify-center">
    <div className="w-8 h-8 border-3 border-blue-500/20 border-t-[#004aad] rounded-full animate-spin" />
  </div>
);

const PAGE_ALIASES: Record<string, Page> = {
  inicio: 'dashboard',
  units: 'properties',
  unidades: 'properties',
  inmuebles: 'properties',
  embudo: 'pipeline',
  ventas: 'pipeline',
  tareas: 'tasks',
  actividades: 'tasks',
  mensajes: 'messages',
  chats: 'messages',
  contactos: 'contacts',
  clientes: 'clients',
  compradores: 'clients',
  agenda: 'calendar',
  citas: 'calendar',
  contratos: 'contracts',
  documentos: 'contracts',
  finanzas: 'finances',
  ingresos: 'finances',
  egresos: 'finances',
  copilot: 'ai-copilot',
  ia: 'ai-copilot',
  asistentes: 'ai-assistants',
  bots: 'ai-assistants',
  campanas: 'campaigns',
  transmisiones: 'campaigns',
  config: 'settings',
  configuracion: 'settings',
  ajustes: 'settings',
  'whatsapp': 'whatsapp-config',
  'config-whatsapp': 'whatsapp-config',
  'messenger': 'messenger-config',
  'config-messenger': 'messenger-config',
  'instagram': 'instagram-config',
  'config-instagram': 'instagram-config',
  'hubspot': 'hubspot-config',
  'config-hubspot': 'hubspot-config',
  'leads': 'pipeline',
  'privacy': 'privacy',
  'privacidad': 'privacy',
  'politica-de-privacidad': 'privacy',
  'politicas-de-privacidad': 'privacy',
  'privacy-policy': 'privacy',
  'data-deletion': 'data-deletion',
  'eliminacion-de-datos': 'data-deletion',
  'exclusion-de-datos': 'data-deletion',
  'user-data-deletion': 'data-deletion',
  'opt-out': 'data-deletion',
  'terms': 'terms',
  'terminos': 'terms',
  'terminos-de-servicio': 'terms',
  'terminos-y-condiciones': 'terms',
  'terms-of-service': 'terms',
  'portal': 'portal',
  'landing': 'portal',
  'portal-web': 'portal',
  'web': 'portal',
  'catalogo': 'portal',
};

const VALID_PAGES: Page[] = [
  'dashboard',
  'properties',
  'pipeline',
  'tasks',
  'messages',
  'contacts',
  'clients',
  'calendar',
  'contracts',
  'ai-copilot',
  'ai-assistants',
  'campaigns',
  'whatsapp-config',
  'messenger-config',
  'instagram-config',
  'hubspot-config',
  'finances',
  'settings',
  'privacy',
  'terms',
  'data-deletion',
  'portal',
  'landing',
  'catalog',
  'catalogo',
];

// Detección automática para dominios independientes (Landing vs CRM)
const isCRMDomain = (): boolean => {
  const hostname = (window.location.hostname || '').toLowerCase();
  return (
    hostname.startsWith('crm.') ||
    hostname.startsWith('app.') ||
    hostname.startsWith('admin.') ||
    hostname.startsWith('panel.') ||
    hostname.includes('crm-')
  );
};

const readPageFromLocation = (): Page => {
  const hash = (window.location.hash || '').toLowerCase();
  const path = (window.location.pathname || '').toLowerCase();

  // 1. Detección directa de páginas públicas
  if (
    hash.includes('catalog') ||
    hash.includes('catalogo') ||
    path.includes('catalog') ||
    path.includes('catalogo')
  ) {
    return 'catalog';
  }

  if (
    hash.includes('landing') ||
    hash.includes('portal') ||
    hash.includes('inicio') ||
    path.includes('landing') ||
    path.includes('portal')
  ) {
    return 'portal';
  }

  if (hash.includes('privacy') || hash.includes('privacidad') || path.includes('privacy') || path.includes('privacidad')) {
    return 'privacy';
  }

  if (hash.includes('terms') || hash.includes('terminos') || path.includes('terms') || path.includes('terminos')) {
    return 'terms';
  }

  if (hash.includes('data-deletion') || hash.includes('eliminacion') || path.includes('data-deletion') || path.includes('eliminacion')) {
    return 'data-deletion';
  }

  // 2. Revisar hash explícito del CRM (#/dashboard, #/pipeline, #/properties, etc.)
  const hashRaw = hash.replace(/^#\/?/, '').split('/')[0]?.split('?')[0];
  if (hashRaw) {
    const normalizedHash = PAGE_ALIASES[hashRaw] ?? hashRaw;
    if (VALID_PAGES.includes(normalizedHash as Page)) {
      return normalizedHash as Page;
    }
  }

  // 3. Revisar pathname normal
  const pathRaw = path.replace(/^\//, '').split('/')[0]?.split('?')[0];
  if (pathRaw) {
    const normalizedPath = PAGE_ALIASES[pathRaw] ?? pathRaw;
    if (VALID_PAGES.includes(normalizedPath as Page)) {
      return normalizedPath as Page;
    }
  }

  // 4. Enrutamiento por Dominio Independiente:
  // - Si es dominio CRM (app.dominio.com / crm.dominio.com) -> Dashboard
  // - Si es dominio Web/Público (www.dominio.com / dominio.com) -> Landing Page
  return isCRMDomain() ? 'dashboard' : 'portal';
};

export const App: React.FC = () => {
  const { isAuthenticated, login, isLoading } = useCRM();
  const [currentPage, setCurrentPage] = useState<Page>(readPageFromLocation);

  // Modales globales
  const [isPropertyModalOpen, setIsPropertyModalOpen] = useState(false);
  const [isLeadModalOpen, setIsLeadModalOpen] = useState(false);
  const [isContactModalOpen, setIsContactModalOpen] = useState(false);
  const [isAppointmentModalOpen, setIsAppointmentModalOpen] = useState(false);
  const [appointmentToEdit, setAppointmentToEdit] = useState<Appointment | null>(null);
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);

  useEffect(() => {
    const onLocationChange = () => setCurrentPage(readPageFromLocation());
    window.addEventListener('hashchange', onLocationChange);
    window.addEventListener('popstate', onLocationChange);
    return () => {
      window.removeEventListener('hashchange', onLocationChange);
      window.removeEventListener('popstate', onLocationChange);
    };
  }, []);

  const navigate = (page: string) => {
    const normalized = PAGE_ALIASES[page] ?? page;
    if (!VALID_PAGES.includes(normalized as Page)) return;
    window.location.hash = `#/${normalized}`;
  };

  // Páginas públicas accesibles sin inicio de sesión (Landing Page, Catálogo Completo, Legal Meta)
  if (currentPage === 'portal' || currentPage === 'landing') {
    return <PublicLandingPage />;
  }

  if (currentPage === 'catalog' || currentPage === 'catalogo') {
    return <PublicCatalogPage />;
  }

  if (currentPage === 'privacy') {
    return (
      <Suspense fallback={<PageLoader />}>
        <PrivacyPolicyPage />
      </Suspense>
    );
  }

  if (currentPage === 'terms') {
    return (
      <Suspense fallback={<PageLoader />}>
        <TermsOfServicePage />
      </Suspense>
    );
  }

  if (currentPage === 'data-deletion') {
    return (
      <Suspense fallback={<PageLoader />}>
        <DataDeletionPage />
      </Suspense>
    );
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center">
        <div className="w-12 h-12 border-4 border-blue-500/20 border-t-blue-500 rounded-full animate-spin" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <LoginPage onLogin={login} />;
  }

  const renderPage = () => {
    switch (currentPage) {
      case 'dashboard':
        return (
          <DashboardPage
            onNavigate={navigate}
            onOpenNewAppointmentModal={() => setIsAppointmentModalOpen(true)}
          />
        );
      case 'properties':
        return (
          <PropertiesPage
            onOpenNewPropertyModal={() => setIsPropertyModalOpen(true)}
          />
        );
      case 'pipeline':
        return (
          <ContactsPage
            initialViewMode="kanban"
            onOpenNewContactModal={() => setIsContactModalOpen(true)}
            onNavigateToChat={() => navigate('messages')}
          />
        );
      case 'tasks':
        return (
          <TasksPage
            onOpenNewTaskModal={() => setIsTaskModalOpen(true)}
          />
        );
      case 'messages':
        return <MessagesPage />;
      case 'contacts':
        return (
          <ContactsPage
            initialViewMode="grid"
            onOpenNewContactModal={() => setIsContactModalOpen(true)}
            onNavigateToChat={() => navigate('messages')}
          />
        );
      case 'clients':
        return (
          <div className="space-y-4 animate-fade-in">
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-card">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                Clientes Compradores & Titulares
              </h2>
              <p className="text-[11px] text-slate-400">
                Expediente legal de titulares y cónyuges vinculados a contratos, separaciones y cobranzas (separados de Leads).
              </p>
            </div>
            <ClientsPanel />
          </div>
        );
      case 'calendar':
        return (
          <CalendarPage
            onOpenNewAppointmentModal={() => {
              setAppointmentToEdit(null);
              setIsAppointmentModalOpen(true);
            }}
            onEditAppointment={(app) => {
              setAppointmentToEdit(app);
              setIsAppointmentModalOpen(true);
            }}
          />
        );
      case 'contracts':
        return <ContractsPage />;
      case 'finances':
        return <FinancesPage />;
      case 'ai-copilot':
        return <AICopilotPage />;
      case 'ai-assistants':
        return <AIAssistantsPage />;
      case 'campaigns':
        return <CampaignsPage />;
      case 'whatsapp-config':
        return <WhatsAppConfigPage />;
      case 'messenger-config':
        return <MessengerConfigPage />;
      case 'instagram-config':
        return <InstagramConfigPage />;
      case 'hubspot-config':
        return <HubspotConfigPage />;
      case 'settings':
        return <AdministrationPage />;
      case 'portal':
      case 'landing':
        return <PublicLandingPage />;
      case 'catalog':
      case 'catalogo':
        return <PublicCatalogPage />;
      default:
        return (
          <DashboardPage
            onNavigate={navigate}
            onOpenNewAppointmentModal={() => {
              setAppointmentToEdit(null);
              setIsAppointmentModalOpen(true);
            }}
          />
        );
    }
  };

  return (
    <Layout
      currentPage={currentPage}
      onNavigate={navigate}
      onOpenNewPropertyModal={() => setIsPropertyModalOpen(true)}
      onOpenNewContactModal={() => setIsContactModalOpen(true)}
      onOpenNewAppointmentModal={() => {
        setAppointmentToEdit(null);
        setIsAppointmentModalOpen(true);
      }}
      onOpenNewTaskModal={() => setIsTaskModalOpen(true)}
    >
      <Suspense fallback={<PageLoader />}>
        {renderPage()}
      </Suspense>

      {/* Global Quick Action Modals */}
      <PropertyModal
        isOpen={isPropertyModalOpen}
        onClose={() => setIsPropertyModalOpen(false)}
      />

      <DealModal
        isOpen={isLeadModalOpen}
        onClose={() => setIsLeadModalOpen(false)}
      />

      <ContactModal
        isOpen={isContactModalOpen}
        onClose={() => setIsContactModalOpen(false)}
      />

      <AppointmentModal
        isOpen={isAppointmentModalOpen}
        onClose={() => {
          setIsAppointmentModalOpen(false);
          setAppointmentToEdit(null);
        }}
        appointmentToEdit={appointmentToEdit}
      />

      <TaskModal
        isOpen={isTaskModalOpen}
        onClose={() => setIsTaskModalOpen(false)}
      />

      {/* Notificaciones Toasts Flotantes */}
      <ToastContainer />
    </Layout>
  );
};
