import { useContext } from "react";
import NotificationContext from "../context/notificationStateContext";

export default function useNotifications() { return useContext(NotificationContext); }
