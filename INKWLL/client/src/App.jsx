import { Link, Navigate, Route, Routes } from 'react-router-dom';
import Navbar from './components/Navbar';
import ProtectedRoute from './components/ProtectedRoute';
import Login from './pages/Login';
import Signup from './pages/Signup';
import Dashboard from './pages/Dashboard';
import TopicEditor from './pages/TopicEditor';
import TopicView from './pages/TopicView';

export default function App() {
  return (
    <div className="app-shell">
      <Navbar />
      <main className="main-content container">
        <Routes>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />

          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <Dashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/topics/new"
            element={
              <ProtectedRoute>
                <TopicEditor />
              </ProtectedRoute>
            }
          />
          <Route
            path="/topics/:id"
            element={
              <ProtectedRoute>
                <TopicView />
              </ProtectedRoute>
            }
          />
          <Route
            path="/topics/:id/edit"
            element={
              <ProtectedRoute>
                <TopicEditor />
              </ProtectedRoute>
            }
          />

          <Route
            path="*"
            element={
              <div className="empty-state">
                <h1 className="empty-state__title">404 — Page not found</h1>
                <p className="empty-state__text">
                  The page you’re looking for doesn’t exist in InkWell.
                </p>
                <Link to="/dashboard" className="btn btn--primary">
                  Go to Dashboard
                </Link>
              </div>
            }
          />
        </Routes>
      </main>

      <footer className="app-footer">
        <div className="container app-footer__inner">
          <span>InkWell — Write clearly. Recall actively.</span>
        </div>
      </footer>
    </div>
  );
}
