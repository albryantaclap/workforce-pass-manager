import { Toaster } from "@/components/ui/toaster"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import { BrowserRouter as Router, Route, Routes } from 'react-router-dom';
import PageNotFound from './lib/PageNotFound';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import UserNotRegisteredError from '@/components/UserNotRegisteredError';
import PendingApprovalScreen from '@/components/PendingApprovalScreen';
import AppLayout from './components/layout/AppLayout';
import Dashboard from './pages/Dashboard';
import MasterList from './pages/MasterList';
import BulkPersonnelRegister from './pages/BulkPersonnelRegister';
import EmployeeForm from './pages/EmployeeForm';
import EmployeeDetail from './pages/EmployeeDetail';
import MedicalTracker from './pages/MedicalTracker';
import GatepassTracker from './pages/GatepassTracker';
import ProjectIDTracker from './pages/ProjectIDTracker';
import TrainingTracker from './pages/TrainingTracker';
import ComoCamp from './pages/ComoCamp';
import DailyAttendance from './pages/DailyAttendance';
import AdminPanel from './pages/AdminPanel';
import MedicalImport from './pages/MedicalImport';
import MasterImport from './pages/MasterImport';
import GatepassImport from './pages/GatepassImport';
import ProjectionReport from './pages/ProjectionReport';
import DeletedPersonnel from './pages/DeletedPersonnel';
import ActivityLog from './pages/ActivityLog';
import DatabaseBackup from './pages/DatabaseBackup';
import Chat from './pages/Chat';
import TransmittalForm from './pages/TransmittalForm';
import Forms from './pages/Forms';
import UserManagement from './pages/UserManagement';
import InventoryDashboard from './pages/inventory/InventoryDashboard';
import InventoryItems from './pages/inventory/InventoryItems';
import StockIn from './pages/inventory/StockIn';
import StockOut from './pages/inventory/StockOut';
import AvailableStock from './pages/inventory/AvailableStock';
import EmployeeIssuance from './pages/inventory/EmployeeIssuance';
import TransactionHistory from './pages/inventory/TransactionHistory';
import InventoryReports from './pages/inventory/InventoryReports';
import InventorySettings from './pages/inventory/InventorySettings';
import StockTransfer from './pages/inventory/StockTransfer';
import ReturnItems from './pages/inventory/ReturnItems';
import OrganizationDashboard from './pages/organization/OrganizationDashboard';
import OrganizationProjects from './pages/organization/OrganizationProjects';
import OrganizationUnits from './pages/organization/OrganizationUnits';
import OrganizationPositions from './pages/organization/OrganizationPositions';
import DivisionalOrgChart from './pages/organization/DivisionalOrgChart';
import OrgCharts from './pages/organization/OrgCharts';
import OrgChartBuilder from './pages/organization/OrgChartBuilder';


const AuthenticatedApp = () => {
  const { isLoadingAuth, isLoadingPublicSettings, authError, navigateToLogin, isAuthenticated } = useAuth();

  // Show loading spinner while checking app public settings or auth
  if (isLoadingPublicSettings || isLoadingAuth) {
    return (
      <div className="fixed inset-0 flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin"></div>
      </div>
    );
  }

  // Handle authentication errors
  if (authError) {
    if (authError.type === 'user_not_registered') {
      return <UserNotRegisteredError />;
    } else if (authError.type === 'approval_required') {
      return <PendingApprovalScreen status={authError.status} />;
    } else if (authError.type === 'auth_required') {
      navigateToLogin();
      return null;
    }
  }

  // Require login for all users
  if (!isLoadingAuth && !isAuthenticated) {
    navigateToLogin();
    return null;
  }

  // Render the main app
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/master-list" element={<MasterList />} />
        <Route path="/master-list/bulk-register" element={<BulkPersonnelRegister />} />
        <Route path="/employees/new" element={<EmployeeForm />} />
        <Route path="/employees/:id" element={<EmployeeDetail />} />
        <Route path="/employees/:id/edit" element={<EmployeeForm />} />
        <Route path="/medical" element={<MedicalTracker />} />
        <Route path="/gatepass" element={<GatepassTracker />} />
        <Route path="/project-id" element={<ProjectIDTracker />} />
        <Route path="/training" element={<TrainingTracker />} />
        <Route path="/como-camp" element={<ComoCamp />} />
        <Route path="/daily-attendance" element={<DailyAttendance />} />

        <Route path="/admin" element={<AdminPanel />} />
        <Route path="/medical/import" element={<MedicalImport />} />
        <Route path="/master-list/import" element={<MasterImport />} />
        <Route path="/gatepass/import" element={<GatepassImport />} />
        <Route path="/projection" element={<ProjectionReport />} />
        <Route path="/deleted-personnel" element={<DeletedPersonnel />} />
        <Route path="/activity-log" element={<ActivityLog />} />
        <Route path="/database-backup" element={<DatabaseBackup />} />
        <Route path="/chat" element={<Chat />} />
        <Route path="/transmittal" element={<TransmittalForm />} />
        <Route path="/forms" element={<Forms />} />
        <Route path="/user-management" element={<UserManagement />} />
        <Route path="/inventory" element={<InventoryDashboard />} />
        <Route path="/inventory/items" element={<InventoryItems />} />
        <Route path="/inventory/stock-in" element={<StockIn />} />
        <Route path="/inventory/stock-out" element={<StockOut />} />
        <Route path="/inventory/available" element={<AvailableStock />} />
        <Route path="/inventory/employee-issuance" element={<EmployeeIssuance />} />
        <Route path="/inventory/transactions" element={<TransactionHistory />} />
        <Route path="/inventory/reports" element={<InventoryReports />} />
        <Route path="/inventory/settings" element={<InventorySettings />} />
        <Route path="/inventory/stock-transfer" element={<StockTransfer />} />
        <Route path="/inventory/returns" element={<ReturnItems />} />

        <Route path="/organization" element={<OrganizationDashboard />} />
        <Route path="/organization/projects" element={<OrganizationProjects />} />
        <Route path="/organization/units" element={<OrganizationUnits />} />
        <Route path="/organization/positions" element={<OrganizationPositions />} />
        <Route path="/organization/divisional-chart" element={<DivisionalOrgChart />} />
        <Route path="/organization/charts" element={<OrgCharts />} />
      </Route>
      <Route path="/organization/chart-builder" element={<OrgChartBuilder />} />
      <Route path="*" element={<PageNotFound />} />
    </Routes>
  );
};


function App() {

  return (
    <AuthProvider>
      <QueryClientProvider client={queryClientInstance}>
        <Router>
          <AuthenticatedApp />
        </Router>
        <Toaster />
      </QueryClientProvider>
    </AuthProvider>
  )
}

export default App