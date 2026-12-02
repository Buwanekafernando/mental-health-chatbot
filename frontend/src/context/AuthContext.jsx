import { createContext, useState, useEffect } from "react";
import { jwtDecode } from "jwt-decode";
import api from "../services/api";

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(() => {
        const token = localStorage.getItem("token");
        if (!token) return null;
        try {
            const decoded = jwtDecode(token);
            if (!decoded.sub || decoded.exp * 1000 < Date.now()) {
                localStorage.removeItem("token");
                return null;
            }
            return decoded.sub;
        } catch {
            localStorage.removeItem("token");
            return null;
        }
    });
    const [loading] = useState(false);

    useEffect(() => {
        const handleExpired = () => setUser(null);
        window.addEventListener("auth:expired", handleExpired);
        return () => window.removeEventListener("auth:expired", handleExpired);
    }, []);

    const login = async (email, password) => {
        try {
            const response = await api.post("/api/auth/login", {
                email,
                password
            });

            const { access_token } = response.data;
            localStorage.setItem("token", access_token);

            const decoded = jwtDecode(access_token);
            setUser(decoded.sub);

            return { success: true };
        } catch (error) {
            return {
                success: false,
                message: error.response?.data?.detail || "Could not connect. Check your connection and try again."
            };
        }
    };

    const register = async (email, password) => {
        try {
            await api.post("/api/auth/register", {
                email,
                password
            });
            return { success: true };
        } catch (error) {
            return {
                success: false,
                message: error.response?.data?.detail || "Could not connect. Check your connection and try again."
            };
        }
    };

    const logout = () => {
        window.dispatchEvent(new Event("auth:logout"));
        localStorage.removeItem("token");
        setUser(null);
    };

    return (
        <AuthContext.Provider value={{ user, login, register, logout, loading }}>
            {children}
        </AuthContext.Provider>
    );
};

export default AuthContext;
