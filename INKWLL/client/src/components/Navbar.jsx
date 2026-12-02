import { Link, NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

export default function Navbar() {
  const { user, isAuthenticated, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();

  return (
    <header className="navbar">
      <div className="container navbar__inner">
        <Link to={isAuthenticated ? '/dashboard' : '/login'} className="navbar__brand">
          <span className="navbar__logo" aria-hidden="true">
            ✒
          </span>
          <span className="navbar__title">InkWell</span>
        </Link>

        <div className="navbar__actions">
          {isAuthenticated ? (
            <>
              <NavLink
                to="/dashboard"
                className={({ isActive }) =>
                  `navbar__link ${isActive ? 'navbar__link--active' : ''}`
                }
              >
                Topics
              </NavLink>
              <NavLink
                to="/topics/new"
                className={({ isActive }) =>
                  `btn btn--primary btn--sm ${isActive ? 'is-active' : ''}`
                }
              >
                + New Topic
              </NavLink>
            </>
          ) : (
            <>
              <NavLink
                to="/login"
                className={({ isActive }) =>
                  `navbar__link ${isActive ? 'navbar__link--active' : ''}`
                }
              >
                Log in
              </NavLink>
              <NavLink to="/signup" className="btn btn--primary btn--sm">
                Sign up
              </NavLink>
            </>
          )}

          <button
            type="button"
            className="icon-btn"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
            title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
          >
            {theme === 'light' ? '☾' : '☀'}
          </button>

          {isAuthenticated && (
            <div className="navbar__user">
              <span className="navbar__avatar" title={user?.email}>
                {(user?.name || 'U').charAt(0).toUpperCase()}
              </span>
              <span className="navbar__username">{user?.name}</span>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => logout(true)}
              >
                Log out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
