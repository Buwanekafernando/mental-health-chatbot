import { useContext } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import AuthContext from "../context/AuthContext";
import { APP_NAME, NAV_ITEMS } from "../config/appConfig";
import NotificationCenter, { NotificationToast } from "./NotificationCenter";
import useNotifications from "../hooks/useNotifications";

const AppShell = () => {
    const { user, logout } = useContext(AuthContext);
    const notifications = useNotifications();
    const navigate = useNavigate();

    const handleLogout = () => {
        notifications.reset();
        logout();
        navigate("/login", { replace: true });
    };

    return (
        <div className="app-shell">
            <aside className="app-sidebar">
                <NavLink className="brand" to="/dashboard">{APP_NAME}</NavLink>
                <nav className="app-navigation" aria-label="Main navigation">
                    {NAV_ITEMS.map((item) => (
                        <NavLink
                            key={item.to}
                            to={item.to}
                            className={({ isActive }) => `navigation-link${isActive ? " active" : ""}`}
                        >
                            {item.label}
                        </NavLink>
                    ))}
                </nav>
            </aside>
            <div className="app-main">
                <header className="app-topbar">
                    <NotificationCenter />
                    <span className="user-email">{user}</span>
                    <button className="secondary-button" onClick={handleLogout}>Log out</button>
                </header>
                <main className="page-content"><NotificationToast /><Outlet /></main>
            </div>
        </div>
    );
};

export default AppShell;
