import io from "socket.io-client";

// Opens one chat connection. The login cookie is sent with it, so the server knows who you are.
// In development "/" means the same address as the page, and vite.config.js forwards
// /socket.io to the backend. When deployed, set VITE_SOCKET_URL to the backend address.
export const createSocketConnection = () => {
    return io(import.meta.env.VITE_SOCKET_URL || "/", { withCredentials: true });
};
