import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import ProtectedRoute from "./components/ProtectedRoute";
import Navbar from "./components/Navbar";
import Index from "./pages/Index";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import PendingApproval from "./pages/PendingApproval";
import NotFound from "./pages/NotFound";
import ServiceOrder from "./pages/ServiceOrder";
import AircraftAdmin from "./pages/AircraftAdmin";
import ArchiveRecords from "./pages/ArchiveRecords";
import InternalNotices from "./pages/InternalNotices";
import UserProfile from "./pages/UserProfile";
import UserManagement from "./pages/UserManagement";
import FilterButtonAdmin from "./pages/FilterButtonAdmin";
import AdminSetup from "./pages/AdminSetup";
import TestPage from "./pages/TestPage";
import ErrorBoundary from "./components/ErrorBoundary";

const queryClient = new QueryClient();

const App = () => {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <AuthProvider>
            {/* Moved TooltipProvider inside the AuthProvider and BrowserRouter */}
            <TooltipProvider>
              <Toaster />
              <Sonner />
              <div className="app-shell flex h-dvh flex-col overflow-hidden">
                <Navbar />
                <main className="app-shell-main min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
                  <Routes>
                    <Route path="/test" element={<TestPage />} />
                    <Route path="/login" element={<Login />} />
                    <Route path="/signup" element={<Signup />} />
                    <Route path="/forgot-password" element={<ForgotPassword />} />
                    <Route path="/reset-password" element={<ResetPassword />} />
                    <Route path="/auth/action" element={<ResetPassword />} />
                    <Route path="/pending-approval" element={<PendingApproval />} />
                    <Route path="/admin-setup" element={<AdminSetup />} />
                    <Route
                      path="/"
                      element={
                        <ProtectedRoute>
                          <Index />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/archive-records"
                      element={
                        <ProtectedRoute>
                          <ArchiveRecords />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/internal-notices"
                      element={
                        <ProtectedRoute>
                          <InternalNotices />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/service-order"
                      element={
                        <ProtectedRoute>
                          <ServiceOrder />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/aircraft-admin"
                      element={
                        <ProtectedRoute>
                          <AircraftAdmin />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/user-management"
                      element={
                        <ProtectedRoute>
                          <UserManagement />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/filter-buttons"
                      element={
                        <ProtectedRoute>
                          <FilterButtonAdmin />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/profile"
                      element={
                        <ProtectedRoute>
                          <UserProfile />
                        </ProtectedRoute>
                      }
                    />
                    {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
                    <Route path="*" element={<NotFound />} />
                  </Routes>
                </main>
              </div>
            </TooltipProvider>
          </AuthProvider>
        </BrowserRouter>
      </QueryClientProvider>
    </ErrorBoundary>
  );
};

export default App;
