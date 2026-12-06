import { lazy, Suspense } from "react";
import { Navigate, Route, Routes, useLocation, useParams } from "react-router-dom";
import { FullPageSpinner } from "./components/ui/Spinner";
import { useAuth } from "./context/AuthContext";
import Dashboard from "./pages/Dashboard";
import Login from "./pages/Login";
import NotFound from "./pages/NotFound";
import Profile from "./pages/Profile";

// The room page contains Monaco and tldraw (large), so it is loaded only when needed.
const Room = lazy(() => import("./pages/Room"));

// Only signed-in users can see these pages. Others are sent to /login and come back afterwards.
const ProtectedRoute = ({ children }) => {
  const { user, isLoading } = useAuth();
  const location = useLocation();
  if (isLoading) return <FullPageSpinner />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return children;
};

const PublicOnlyRoute = ({ children }) => {
  const { user, isLoading } = useAuth();
  const location = useLocation();
  if (isLoading) return <FullPageSpinner />;
  if (user) return <Navigate to={location.state?.from || "/"} replace />;
  return children;
};

// Invite links look like /join/:roomId?code=... and simply open the room page.
const JoinRedirect = () => {
  const { roomId } = useParams();
  const location = useLocation();
  return <Navigate to={`/room/${roomId}${location.search}`} replace />;
};

const App = () => (
  <Routes>
    <Route path="/login" element={<PublicOnlyRoute><Login /></PublicOnlyRoute>} />
    <Route path="/" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
    <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
    <Route
      path="/room/:roomId"
      element={
        <ProtectedRoute>
          <Suspense fallback={<FullPageSpinner label="Loading editor..." />}>
            <Room />
          </Suspense>
        </ProtectedRoute>
      }
    />
    <Route path="/join/:roomId" element={<JoinRedirect />} />
    <Route path="*" element={<NotFound />} />
  </Routes>
);

export default App;
