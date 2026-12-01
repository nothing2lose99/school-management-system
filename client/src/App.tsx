import { Navigate, Route, Routes } from 'react-router-dom';
import { ROLES } from '@sm/shared';
import { useAuth } from './auth/AuthContext';
import { Guard, RequireAuth, ROLE_HOME } from './auth/guards';
import { NAVIGATION } from './routes';
import AppLayout from './layout/AppLayout';
import LoginPage from './pages/common/LoginPage';
import NotFoundPage from './pages/common/NotFoundPage';

function HomeRedirect() {
  const { user } = useAuth();
  return <Navigate to={user ? ROLE_HOME[user.role] : '/login'} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />

      {ROLES.map((role) => (
        <Route
          key={role}
          path={ROLE_HOME[role]}
          element={
            <RequireAuth>
              <Guard role={role}>
                <AppLayout />
              </Guard>
            </RequireAuth>
          }
        >
          {NAVIGATION[role].flatMap((g) =>
            g.items.flatMap((item) => [
              item.path === '' ? (
                <Route key="index" index element={<Guard perms={item.perms}>{item.element}</Guard>} />
              ) : (
                <Route key={item.path} path={item.path} element={<Guard perms={item.perms}>{item.element}</Guard>} />
              ),
              ...(item.subRoutes ?? []).map((sub) => (
                <Route
                  key={`${item.path}/${sub.path}`}
                  path={`${item.path}/${sub.path}`}
                  element={<Guard perms={item.perms}>{sub.element}</Guard>}
                />
              )),
            ]),
          )}
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      ))}

      <Route path="/" element={<RequireAuth><HomeRedirect /></RequireAuth>} />
      <Route path="*" element={<RequireAuth><HomeRedirect /></RequireAuth>} />
    </Routes>
  );
}
